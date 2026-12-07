// The Archivo variable font (SIL OFL) travels inside the page as base64, so pages and exported images work offline.
// The page carries it once, in <style id="font-css">; exported SVGs copy it from there.
declare const __FONT_CSS_INLINE__: string;
export const fontCSS = (): string =>
  (typeof document !== 'undefined' && document.getElementById('font-css')?.textContent) || __FONT_CSS_INLINE__;
