import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB_DIR = resolve(__dirname, '..');
const OUT_DIR = resolve(WEB_DIR, 'src/assets/previews');
const PORT = 4179;
const CDP_PORT = 9333;
const EFFECTS = ['spectral', 'dotwave', 'prism', 'ember', 'mercury', 'dither', 'signal'];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForHttp(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await sleep(200);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.ready = new Promise((resolveReady, rejectReady) => {
      this.ws.addEventListener('open', resolveReady);
      this.ws.addEventListener('error', rejectReady);
    });
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: res, reject: rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolveRes, rejectRes) => {
      this.pending.set(id, { resolve: resolveRes, reject: rejectRes });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.ws.close();
  }
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });

  const vite = spawn(
    'pnpm',
    ['exec', 'vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
    { cwd: WEB_DIR, stdio: 'pipe' }
  );

  const chrome = spawn(
    '/usr/bin/google-chrome-stable',
    [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--hide-scrollbars',
      '--window-size=1280,1800',
      'about:blank',
    ],
    { stdio: 'pipe' }
  );

  try {
    await waitForHttp(`http://127.0.0.1:${PORT}/`);
    await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json/version`);

    const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
    const pageTarget = targets.find((t) => t.type === 'page');
    if (!pageTarget) throw new Error('No Chrome page target found');

    const cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 1800,
      deviceScaleFactor: 2,
      mobile: false,
    });

    await cdp.send('Page.navigate', {
      url: `http://127.0.0.1:${PORT}/?capture-previews=1`,
    });

    // Wait for page load, fonts, images, and WebGL2 renderAt frames
    await sleep(1800);
    await cdp.send('Runtime.evaluate', {
      awaitPromise: true,
      expression: `(async () => {
        await document.fonts.ready;
        const imgs = Array.from(document.querySelectorAll('img'));
        await Promise.all(imgs.map((img) => img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r; })));
        const sec = document.getElementById('effects');
        if (sec) sec.scrollIntoView({ behavior: 'instant', block: 'start' });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        await new Promise((r) => setTimeout(r, 900));
        return true;
      })()`,
    });

    for (const id of EFFECTS) {
      const { result } = await cdp.send('Runtime.evaluate', {
        returnByValue: true,
        expression: `(() => {
          const el = document.querySelector('[data-capture-effect="${id}"]');
          if (!el) return null;
          el.scrollIntoView({ behavior: 'instant', block: 'center' });
          const r = el.getBoundingClientRect();
          return {
            x: r.left + window.scrollX,
            y: r.top + window.scrollY,
            width: r.width,
            height: r.height,
          };
        })()`,
      });

      const rect = result.value;
      if (!rect) {
        throw new Error(`Could not locate stage for effect "${id}"`);
      }

      // Let IntersectionObserver / WebGL render settle after scroll
      await sleep(350);

      // Re-read rect cleanly in page coordinates
      const { result: fresh } = await cdp.send('Runtime.evaluate', {
        returnByValue: true,
        expression: `(() => {
          const el = document.querySelector('[data-capture-effect="${id}"]');
          const r = el.getBoundingClientRect();
          return {
            x: Math.round(r.left + window.scrollX),
            y: Math.round(r.top + window.scrollY),
            width: Math.round(r.width),
            height: Math.round(r.height),
          };
        })()`,
      });

      const clip = fresh.value;
      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
        clip: {
          x: clip.x,
          y: clip.y,
          width: clip.width,
          height: clip.height,
          scale: 1,
        },
      });

      const tmpPng = resolve(OUT_DIR, `${id}.tmp.png`);
      const outWebp = resolve(OUT_DIR, `${id}.webp`);
      writeFileSync(tmpPng, Buffer.from(shot.data, 'base64'));
      execFileSync(
        'ffmpeg',
        ['-y', '-loglevel', 'error', '-i', tmpPng, '-c:v', 'libwebp', '-quality', '90', outWebp],
        { stdio: 'inherit' }
      );
      unlinkSync(tmpPng);
      console.log(`[capture] ${id}.webp (${clip.width}x${clip.height} @2x)`);
    }

    cdp.close();
  } finally {
    chrome.kill('SIGTERM');
    vite.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
