// Writes the sample year's files (real export formats, made-up person) to fixtures/sample, to try the app with.
import { build } from 'esbuild';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
await build({ entryPoints: ['engine/src/index.ts'], bundle: true, format: 'esm', platform: 'neutral', outfile: 'scripts/.engine.mjs', logLevel: 'error' });
const { makeSample } = await import(pathToFileURL('scripts/.engine.mjs').href);
const s = makeSample();
fs.mkdirSync('fixtures/sample', { recursive: true });
for (const f of s.files) fs.writeFileSync('fixtures/sample/' + f.name, f.text);
fs.rmSync('scripts/.engine.mjs');
console.log(`Wrote ${s.files.length} files to fixtures/sample. Places, milestones and typed numbers for the sample are in engine/src/sample.ts.`);
