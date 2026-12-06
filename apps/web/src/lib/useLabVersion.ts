import { useEffect, useState } from 'react';
import { LAB_VERSION, NPM_PACKAGE } from '@/codeGen';

const CACHE_KEY = `npm-version:${NPM_PACKAGE}`;
const NPM_LATEST_URL = `https://registry.npmjs.org/${NPM_PACKAGE}/latest`;

let cachedVersion: string | null = null;
let inflight: Promise<string | null> | null = null;

function readInitialVersion(): string {
  if (cachedVersion) return cachedVersion;
  if (typeof window !== 'undefined') {
    try {
      const stored = sessionStorage.getItem(CACHE_KEY);
      if (stored) {
        cachedVersion = stored;
        return stored;
      }
    } catch {
      // Ignore storage restrictions
    }
  }
  return LAB_VERSION;
}

function fetchLatestVersion(): Promise<string | null> {
  if (inflight) return inflight;
  inflight = fetch(NPM_LATEST_URL, { headers: { Accept: 'application/json' } })
    .then((res) => (res.ok ? res.json() : null))
    .then((data: { version?: unknown } | null) => {
      if (data && typeof data.version === 'string' && data.version.trim()) {
        const version = data.version.trim();
        cachedVersion = version;
        try {
          sessionStorage.setItem(CACHE_KEY, version);
        } catch {
          // Ignore storage restrictions
        }
        return version;
      }
      return null;
    })
    .catch(() => null);
  return inflight;
}

export function useLabVersion(): string {
  const [version, setVersion] = useState<string>(readInitialVersion);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    void fetchLatestVersion().then((latest) => {
      if (active && latest) {
        setVersion(latest);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return version;
}
