import type { HighlighterCore } from 'shiki/core';

export type SupportedLang = 'tsx' | 'typescript' | 'bash' | 'json';

let highlighterPromise: Promise<HighlighterCore> | null = null;

function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = Promise.all([
      import('shiki/core'),
      import('shiki/engine/javascript'),
      import('shiki/langs/tsx.mjs'),
      import('shiki/langs/typescript.mjs'),
      import('shiki/langs/bash.mjs'),
      import('shiki/langs/json.mjs'),
      import('shiki/themes/vitesse-dark.mjs'),
    ]).then(
      ([
        { createHighlighterCore },
        { createJavaScriptRegexEngine },
        langTsx,
        langTs,
        langBash,
        langJson,
        themeVitesseDark,
      ]) =>
        createHighlighterCore({
          themes: [themeVitesseDark.default],
          langs: [langTsx.default, langTs.default, langBash.default, langJson.default],
          engine: createJavaScriptRegexEngine(),
        })
    );
  }
  return highlighterPromise;
}

export async function highlightCode(code: string, lang: SupportedLang): Promise<string> {
  const highlighter = await getHighlighter();
  return highlighter.codeToHtml(code, {
    lang,
    theme: 'vitesse-dark',
  });
}
