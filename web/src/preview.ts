import { makeSample, loadFiles, buildRecord } from '../../engine/src/index';
import { cover, storyCard, cards, backCover, poster } from './draw';
import { stripCard, stripStory, seismoCard } from './concepts';
import { fontCSS } from './fonts';
(async () => {
  const st = document.createElement('style'); st.textContent = fontCSS() + 'body{margin:0;background:#888} .f{display:block;margin:0 0 20px}'; document.head.append(st);
  await document.fonts.load("800 20px Archivo"); await document.fonts.load("italic 400 20px Archivo"); await document.fonts.ready;
  const s = makeSample();
  const L = await loadFiles(s.files.map(f => ({ name: f.name, data: f.text })), s.tz, s.year);
  const rec = buildRecord({ name: s.name, year: s.year, tz: s.tz, sources: L.sources, places: s.places, milestones: s.milestones, typed: s.typed, sample: true, asOf: Date.UTC(2026, 11, 6, 23) });
  const cs = cards(rec);
  const want = (new URLSearchParams(location.search).get('k') || 'cover,track3,back').split(',');
  for (const k of want) {
    let svg = '';
    if (k === 'cover') svg = cover(rec);
    else if (k === 'backwide') svg = backCover(rec, false);
    else if (k === 'poster') svg = poster(rec);
    else if (k === 'stripcard') svg = stripCard(rec);
    else if (k === 'stripstory') svg = stripStory(rec, 2);
    else if (k === 'seismo') svg = seismoCard(rec);
    else { const i = cs.findIndex(c => c.key === k); svg = storyCard(rec, cs[i], i, cs.length); }
    const d = document.createElement('div'); d.className = 'f'; d.id = 'f-' + k; d.innerHTML = svg; document.body.append(d);
  }
  (window as any).__done = true;
})();
