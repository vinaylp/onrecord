// Builds the page twice from one source: dist/index.html for the hosted page, dist/onrecord.html for offline use.
// The offline file adds a content security policy that blocks every network request.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = path.dirname(new URL(import.meta.url).pathname);
const font = n => fs.readFileSync(path.join(root, 'assets', n)).toString('base64');
const fontCSS = `@font-face{font-family:'Archivo';src:url(data:font/woff2;base64,${font('archivo-normal.woff2')}) format('woff2');font-weight:100 900;font-stretch:62% 125%;font-style:normal;font-display:block}@font-face{font-family:'Archivo';src:url(data:font/woff2;base64,${font('archivo-italic.woff2')}) format('woff2');font-weight:100 900;font-stretch:62% 125%;font-style:italic;font-display:block}`;

const out = await build({
  entryPoints: [path.join(root, 'src', 'app.ts')], bundle: true, format: 'iife', minify: true, write: false,
  target: 'es2020', define: { __FONT_CSS_INLINE__: '""' }, legalComments: 'none',
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const tpl = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; connect-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'">`;
const page = (b, csp) => tpl.replace('__BUILD__', b).replace('__CSP__', csp).replace('__FONT_CSS__', () => fontCSS).replace('__APP_JS__', () => js);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'index.html'), page('web', ''));
fs.writeFileSync(path.join(root, 'dist', 'onrecord.html'), page('offline', CSP));
// For self-hosting next to onrecord.html: the same policy, except the page may fetch its own offline file.
fs.mkdirSync(path.join(root, 'dist', 'site'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'site', 'index.html'), page('web', CSP.replace("connect-src 'none'", "connect-src 'self'")));
// The site folder is what a host serves as is (Vercel's outputDirectory, or v40.in/onrecord): the page plus its offline file.
fs.writeFileSync(path.join(root, 'dist', 'site', 'onrecord.html'), page('offline', CSP));
for (const f of ['index.html', 'onrecord.html']) console.log(f, (fs.statSync(path.join(root, 'dist', f)).size / 1024).toFixed(0) + ' KB');

// The extension's pages may not run inline scripts, so its copy loads the same code from app.js.
const ext = path.join(root, '..', 'extension', 'app');
fs.mkdirSync(ext, { recursive: true });
fs.writeFileSync(path.join(ext, 'app.js'), out.outputFiles[0].text);
fs.writeFileSync(path.join(ext, 'index.html'), tpl.replace('__BUILD__', 'extension').replace('__CSP__', '').replace('__FONT_CSS__', () => fontCSS).replace(/<script>\s*__APP_JS__\s*<\/script>/, '<script src="app.js"></script>'));
console.log('extension/app written');
