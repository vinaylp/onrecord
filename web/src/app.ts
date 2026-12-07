// The page: start from memory, add exports offline, press the record, play it, save what leaves.

import { loadFiles, buildRecord, makeSample, RECALL_PROMPT, parseRecall, localZone, type InFile, type Loaded, type Rec, type Place, type Milestone, type Typed, type Recall } from '../../engine/src/index';
import { cards, storyText, sinkFor, disc, storyCard, cover, backCover, poster, wedge, sleeve, needle, t, measure, type Card } from './draw';
import { save, png, capsule, recordFile, factsForAI, redact, fileBase } from './exports';
import { fontCSS } from './fonts';
import { MONTHS_LONG, fmtDay, fromIndex } from '../../engine/src/time';

{
  const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as unknown as T;
  const esc = (s: string) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
  const offlineBuild = ['offline', 'extension'].includes(document.documentElement.dataset.build ?? '');
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const N = (x: number) => Math.round(x).toLocaleString('en-US');

  const st = {
    files: [] as InFile[],
    loaded: null as Loaded | null,
    me: undefined as string | undefined,
    meTouched: false,
    places: [] as Place[], milestones: [] as Milestone[], typed: [] as Typed[],
    recall: undefined as Recall | undefined,
    unlocked: false,
    rec: null as Rec | null,
    cards: [] as Card[],
    i: -1,
  };

  // ---------- drawing helpers ----------
  // The record is drawn once as an image and turned with CSS, so the motion stays smooth on phones.
  let urls: string[] = [];
  function svgUrl(inner: string, w: number, h: number, keep = false): string {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs><style>${fontCSS()}</style></defs>${inner}</svg>`;
    const u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    if (!keep) urls.push(u);
    return u;
  }
  const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const easeSine = (x: number) => -(Math.cos(Math.PI * x) - 1) / 2;
  const wait = (ms: number) => new Promise(r => setTimeout(r, still() ? 0 : ms));
  const loaded = (img: HTMLImageElement) => (img.complete && img.naturalWidth ? Promise.resolve() : new Promise<void>(r => { img.onload = () => r(); img.onerror = () => r(); }));

  // ---------- the sample, and the hero record that leaves its sleeve and keeps turning ----------
  async function sampleRecord() {
    const s = makeSample();
    // The sample keeps to what the site asks for: no card statement.
    const files = s.files.filter(f => !/^visa/i.test(f.name)).map(f => ({ name: f.name, data: f.text }));
    const L = await loadFiles(files, s.tz, s.year);
    const rec = buildRecord({ name: s.name, year: s.year, tz: s.tz, sources: L.sources, places: s.places, milestones: s.milestones, typed: s.typed, sample: true, asOf: Date.UTC(2026, 11, 6, 23) });
    return { rec, s, loaded: L };
  }
  async function hero() {
    const { rec } = await sampleRecord();
    const img = $<HTMLImageElement>('#h-disc');
    img.src = svgUrl(disc(rec, { cx: 450, cy: 450, r: 450, months: true, marks: true, label: 'cover' }), 900, 900, true);
    $('#h-sleeve').innerHTML = sleeve(rec, 0, 0, 920);
    await loaded(img);
    requestAnimationFrame(() => $('#hero-art').classList.add('out'));
  }

  // ---------- step 2: the offline ritual ----------
  // Every request the page makes shows up in the counter, so "nothing leaves" can be checked, not just trusted.
  const seen = new Set<string>();
  function noteRequests(list: PerformanceEntryList) {
    for (const e of list) if (!/^(data|blob):/.test(e.name)) seen.add(e.name);
    $('#req-count').textContent = String(seen.size);
    $('#req-show').hidden = !seen.size;
    $('#req-list').innerHTML = [...seen].map(u => `<li>${esc(u)}</li>`).join('');
  }
  try {
    noteRequests(performance.getEntriesByType('resource'));
    new PerformanceObserver(l => noteRequests(l.getEntries())).observe({ type: 'resource', buffered: true });
  } catch { /* older browsers: the counter keeps what it saw at load */ }
  $('#req-show').addEventListener('click', () => { const l = $('#req-list'); l.hidden = !l.hidden; $('#req-show').textContent = l.hidden ? 'Show them' : 'Hide them'; });

  function netState() {
    const off = !navigator.onLine;
    $('#net').classList.toggle('off', off);
    if (off) {
      $('#net-title').textContent = 'You are offline. Drop your files.';
      $('#net-text').textContent = 'Nothing can leave this tab now. Go back online whenever you like; the files stay in this tab and are gone when you close it.';
    } else if (st.files.length) {
      $('#net-title').textContent = 'Back online';
      $('#net-text').textContent = 'The files you dropped are still only in this tab. The counter shows every request this page has made.';
    } else {
      $('#net-title').textContent = 'Go offline before you drop anything';
      $('#net-text').textContent = 'Turn off Wi-Fi, or turn on airplane mode on a phone. This page is already loaded and works without a connection, so once you are offline nothing you drop can leave this tab.';
    }
    setDrop(off || st.unlocked || st.files.length > 0);
  }
  function setDrop(open: boolean) {
    $('#drop').classList.toggle('locked', !open);
    $<HTMLInputElement>('#file').disabled = !open;
    $('#drop-title').textContent = open ? 'Drop your files here, or choose them' : 'Go offline to drop files here';
    $('#skip-offline').hidden = open;
  }
  addEventListener('online', netState);
  addEventListener('offline', netState);
  $('#skip-offline').addEventListener('click', () => { st.unlocked = true; netState(); });
  netState();

  // ---------- reading files ----------
  async function addFiles(list: FileList | File[]) {
    const fs = [...list];
    if (!fs.length) return;
    $('#press-status').textContent = `Reading ${fs.length} ${fs.length === 1 ? 'file' : 'files'}…`;
    for (const f of fs) st.files.push({ name: f.name, data: await f.arrayBuffer() });
    await reload();
    netState();
  }

  async function reload() {
    if (!st.files.length) { st.loaded = null; renderFound(); ready(); return; }
    try {
      const L = await loadFiles(st.files, localZone(), +$<HTMLSelectElement>('#year').value);
      // Bank and card files are no longer part of On Record: say so, and drop them before anything is drawn.
      const banks = L.sources.filter(s => s.kind === 'bank');
      for (const b of banks) L.skipped.push({ file: b.name, label: 'Card statements are left out', detail: 'On Record does not read bank or card files' } as any);
      L.found = L.found.filter(f => !banks.some(b => f.label === b.name || f.label.startsWith(b.name)));
      L.sources = L.sources.filter(s => s.kind !== 'bank');
      st.loaded = L;
    } catch (e: any) {
      $('#press-status').textContent = `Could not read those files: ${e?.message ?? e}`;
      return;
    }
    renderFound();
    ready();
  }

  const hasInput = () => !!(st.loaded?.sources.length || st.recall || st.places.some(p => p.name.trim()) || st.milestones.some(m => m.label.trim()) || st.typed.some(x => x.label.trim() && String(x.value).trim()));
  function ready() {
    const ok = hasInput();
    $<HTMLButtonElement>('#press-btn').disabled = !ok;
    const n = st.loaded?.sources.length ?? 0;
    $('#press-status').textContent = !ok ? 'Add one memory, place or file to press.'
      : n ? `${n} ${n === 1 ? 'ring' : 'rings'} counted from your files, plus what you remember.`
      : 'Ready. With no files, the record is pressed from memory and drawn in outline.';
  }

  function renderFound() {
    const L = st.loaded;
    $('#found').innerHTML = !L ? '' : L.found.map(f => `<li><span>${esc(f.label)}</span><span>${esc(f.detail)}</span></li>`).join('')
      + L.skipped.map(f => `<li class="bad"><span>${esc(f.file)}: ${esc(f.label)}</span><span>${esc(f.detail ?? '')}</span></li>`).join('');
    const chats = L?.sources.filter(s => s.kind === 'whatsapp') ?? [];
    $('#me-wrap').hidden = !chats.length;
    if (!chats.length) return;
    const senders = new Map<string, number>();
    for (const c of chats) for (const [n, k] of c.meta.senders as [string, number][]) senders.set(n, (senders.get(n) ?? 0) + k);
    if (!st.meTouched) {
      const sets = chats.map(c => new Set((c.meta.senders as [string, number][]).map(x => x[0])));
      const common = [...sets[0]].filter(n => sets.every(s => s.has(n)));
      st.me = common.length === 1 && chats.length > 1 ? common[0] : st.me;
    }
    const top = [...senders.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
    $('#me').innerHTML = top.map(([n]) => `<button type="button" aria-pressed="${n === st.me}" data-me="${esc(n)}">${esc(n)}</button>`).join('');
  }

  $('#me').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button[data-me]') as HTMLElement | null;
    if (!b) return;
    st.me = b.dataset.me; st.meTouched = true;
    for (const x of $('#me').querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b));
  });

  const drop = $('#drop');
  drop.addEventListener('dragover', e => { e.preventDefault(); if (!drop.classList.contains('locked')) drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => {
    e.preventDefault(); drop.classList.remove('over');
    if (drop.classList.contains('locked')) { $('#press-status').textContent = 'Go offline first, or choose Drop without going offline.'; return; }
    if (e.dataTransfer?.files) addFiles(e.dataTransfer.files);
  });
  drop.addEventListener('click', e => { if (drop.classList.contains('locked')) { e.preventDefault(); $('#press-status').textContent = 'Go offline first, or choose Drop without going offline.'; } });
  $<HTMLInputElement>('#file').addEventListener('change', e => { const f = (e.target as HTMLInputElement).files; if (f) addFiles(f); (e.target as HTMLInputElement).value = ''; });
  $('#year').addEventListener('change', () => { if (st.files.length) reload(); });

  // ---------- places, milestones, typed numbers ----------
  type ListKey = 'places' | 'milestones' | 'typed';
  function renderRows(k: ListKey) {
    const box = $('#' + k);
    if (k === 'places') box.innerHTML = st.places.map((p, i) => `<div class="row"><input aria-label="Place" data-k="places" data-i="${i}" data-f="name" value="${esc(p.name)}" placeholder="Lisbon"><input aria-label="From" type="date" data-k="places" data-i="${i}" data-f="start" value="${esc(p.start)}"><input aria-label="To" type="date" data-k="places" data-i="${i}" data-f="end" value="${esc(p.end)}"><button class="x" type="button" aria-label="Remove place" data-del="places" data-i="${i}">×</button></div>`).join('');
    if (k === 'milestones') box.innerHTML = st.milestones.map((m, i) => `<div class="row two-c"><input aria-label="Date" type="date" data-k="milestones" data-i="${i}" data-f="date" value="${esc(m.date)}"><input aria-label="What happened" data-k="milestones" data-i="${i}" data-f="label" value="${esc(m.label)}" placeholder="First hire"><button class="x" type="button" aria-label="Remove milestone" data-del="milestones" data-i="${i}">×</button></div>`).join('');
    if (k === 'typed') box.innerHTML = st.typed.map((x, i) => `<div class="row three"><input aria-label="What" data-k="typed" data-i="${i}" data-f="label" value="${esc(x.label)}" placeholder="Minutes on Spotify"><input aria-label="Number" data-k="typed" data-i="${i}" data-f="value" value="${esc(String(x.value))}" placeholder="41,203"><input aria-label="From which recap" data-k="typed" data-i="${i}" data-f="from" value="${esc(x.from ?? '')}" placeholder="Spotify Wrapped"><button class="x" type="button" aria-label="Remove number" data-del="typed" data-i="${i}">×</button></div>`).join('');
  }
  document.addEventListener('input', e => {
    const el = e.target as HTMLInputElement;
    const k = el.dataset.k as ListKey | undefined;
    if (!k) return;
    (st[k] as any[])[+el.dataset.i!][el.dataset.f!] = el.value;
    ready();
  });
  document.addEventListener('click', e => {
    const tg = e.target as HTMLElement;
    const add = tg.closest('[data-add]') as HTMLElement | null;
    if (add) {
      const k = add.dataset.add as ListKey;
      const y = $<HTMLSelectElement>('#year').value;
      if (k === 'places') st.places.push({ name: '', start: `${y}-01-01`, end: `${y}-01-07` });
      if (k === 'milestones') st.milestones.push({ date: `${y}-01-01`, label: '' });
      if (k === 'typed') st.typed.push({ label: '', value: '', from: '' } as Typed);
      renderRows(k);
      const rows = $('#' + k).children;
      (rows[rows.length - 1]?.querySelector(k === 'milestones' ? 'input[data-f="label"]' : 'input') as HTMLInputElement | null)?.focus();
      return;
    }
    const del = tg.closest('[data-del]') as HTMLElement | null;
    if (del) { const k = del.dataset.del as ListKey; (st[k] as any[]).splice(+del.dataset.i!, 1); renderRows(k); ready(); }
  });

  // ---------- your own AI ----------
  $('#copy-prompt').addEventListener('click', async () => {
    const text = RECALL_PROMPT(+$<HTMLSelectElement>('#year').value);
    try { await navigator.clipboard.writeText(text); $('#recall-status').textContent = 'Prompt copied. Paste it into your AI, then paste its answer here.'; }
    catch { const ta = $<HTMLTextAreaElement>('#recall'); ta.value = text; ta.select(); $('#recall-status').textContent = 'Copy is blocked here, so the prompt is in the box. Copy it from there, then replace it with the answer.'; }
  });
  $('#recall').addEventListener('input', () => {
    const v = $<HTMLTextAreaElement>('#recall').value.trim();
    st.recall = v ? parseRecall(v, +$<HTMLSelectElement>('#year').value) ?? undefined : undefined;
    const r = st.recall;
    $('#recall-status').textContent = !v ? 'What it recalls is drawn in outline and marked as recalled. It is never counted.'
      : r ? `Found ${r.projects.length} projects, ${r.places.length} places and ${r.milestones.length} milestones. They will be outlined on the record.`
      : 'No usable answer yet. It needs the JSON from the prompt, with projects, places or milestones.';
    ready();
  });

  // ---------- pressing ----------
  $('#press-btn').addEventListener('click', () => press());
  function press() {
    const year = +$<HTMLSelectElement>('#year').value;
    const nowLocal = Date.now() - new Date().getTimezoneOffset() * 60000;
    const clean = <T extends object>(xs: T[], need: (keyof T)[]) => xs.filter(x => need.every(k => String(x[k] ?? '').trim()));
    st.rec = buildRecord({
      name: $<HTMLInputElement>('#name').value.trim() || 'You',
      year, tz: localZone(), me: st.me,
      sources: st.loaded?.sources ?? [],
      places: clean(st.places, ['name', 'start']).map(p => ({ ...p, end: p.end || p.start })),
      milestones: clean(st.milestones, ['date', 'label']),
      typed: clean(st.typed, ['label', 'value']),
      recall: st.recall, sample: false, asOf: nowLocal,
    });
    openPlayer();
  }

  $('#play-sample').addEventListener('click', async () => {
    const { rec, s, loaded: L } = await sampleRecord();
    st.loaded = L; st.files = []; st.me = undefined; st.meTouched = false;
    st.places = s.places.map(p => ({ ...p })); st.milestones = s.milestones.map(m => ({ ...m })); st.typed = s.typed.map(x => ({ ...x }));
    $<HTMLInputElement>('#name').value = s.name;
    $<HTMLSelectElement>('#year').value = String(s.year);
    renderFound(); (['places', 'milestones', 'typed'] as ListKey[]).forEach(renderRows);
    ready();
    $('#press-status').textContent = 'The sample is loaded into the form. Change anything and press again.';
    st.rec = rec;
    openPlayer();
  });

  // ---------- the player ----------
  // In the 1080 x 1920 card the record's centre is at (540, 1560) with radius 690, so its top edge,
  // where the needle rests, is at y = 870. The dial element is that 1380 x 1380 square.
  const DIAL = { cx: 690, cy: 690, r: 690 };
  let ang = 0, token = 0;
  const setAng = (a: number) => { ang = a; $<HTMLElement>('#dial').style.transform = `rotate(${a.toFixed(3)}deg)`; };
  const atTop = (d: number) => -(360 * d) / st.rec!.D;                       // puts the start of day d under the needle
  const near = (target: number) => target + 360 * Math.round((ang - target) / 360);
  const dayUnder = () => { const D = st.rec!.D; return Math.min(D - 1, Math.floor(((((-ang) % 360) + 360) % 360) / 360 * D)); };

  function tween(to: number, ms: number, ease: (x: number) => number, my: number, step?: () => void): Promise<boolean> {
    const from = ang;
    if (still() || ms <= 0) { setAng(to); step?.(); return Promise.resolve(my === token); }
    return new Promise(res => {
      const t0 = performance.now();
      const f = (now: number) => {
        if (my !== token) return res(false);
        const x = Math.min(1, (now - t0) / ms);
        setAng(from + (to - from) * ease(x));
        step?.();
        if (x < 1) requestAnimationFrame(f); else res(true);
      };
      requestAnimationFrame(f);
    });
  }
  /** Between tracks the record keeps turning slowly, about a full turn every 40 seconds. */
  function idle(my: number) {
    if (still()) return;
    let last = performance.now();
    const f = (now: number) => {
      if (my !== token) return;
      setAng(ang - (now - last) * 0.009);
      last = now;
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }

  function overSvg(rec: Rec): string {
    return `<g id="sink"><g id="needle">${needle(rec)}</g>`
      + `<g id="readout" opacity="0"><rect id="ro-bg" x="580" y="806" height="46" rx="23" fill="#000" fill-opacity=".45"/><text id="ro" x="602" y="837" font-family="Archivo" font-weight="650" font-size="25" style="font-stretch:75%" fill="#fff"></text></g></g>`
      + `<g id="txt"></g>`;
  }
  function readout(text: string | null) {
    const g = $('#readout');
    if (!text) { g.setAttribute('opacity', '0'); return; }
    $('#ro').textContent = text;
    $('#ro-bg').setAttribute('width', String(Math.ceil(measure(text, { w: 'c', wt: 650, size: 25 }) + 44)));
    g.setAttribute('opacity', '1');
  }

  async function openPlayer() {
    const rec = st.rec!;
    token++;
    for (const u of urls) URL.revokeObjectURL(u);
    urls = [];
    st.cards = cards(rec);
    st.i = -1;
    const sec = $('#record');
    sec.hidden = false;
    $('#rec-title').textContent = `${rec.arche.title}, by ${rec.name}, ${rec.year}`;
    $('#rec-sub').textContent = rec.sample ? 'Sample record, pressed from generated files for a made-up person. Make your own above.'
      : rec.lanes.length ? `${rec.tracks.length} tracks from ${rec.lanes.length} ${rec.lanes.length === 1 ? 'app' : 'apps'}. Catalogue number ${rec.catalog}: the same files always press the same number.`
      : `${rec.tracks.length} tracks, pressed from memory. Add an export and its ring gets counted.`;
    $('#bg').style.background = rec.palette.sleeve;
    const blank = $<HTMLImageElement>('#d-blank'), full = $<HTMLImageElement>('#d-full');
    blank.src = svgUrl(disc(rec, { ...DIAL, rot: 0, months: true, label: 'plain', data: false }), 1380, 1380);
    full.src = svgUrl(disc(rec, { ...DIAL, rot: 0, months: true, label: 'plain' }), 1380, 1380);
    $('#wedge').innerHTML = '';
    $('#over').innerHTML = overSvg(rec);
    $('#flat').innerHTML = '';
    showScene(true);
    sec.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' });
    $('#stage').focus({ preventScroll: true });
    await Promise.all([loaded(blank), loaded(full)]);
    pressing();
  }

  /** The grooves are cut: the record turns once under the needle and each day's marks appear as it passes. */
  async function pressing() {
    const rec = st.rec!, my = ++token;
    const full = $<HTMLElement>('#d-full');
    showScene(true);
    sink(0);
    setAng(0);
    const cum: number[] = [];
    let run = 0;
    for (let d = 0; d < rec.D; d++) { run += rec.lanes.reduce((a, l) => a + l.days[d], 0); cum.push(run); }
    const counted = rec.lanes.length > 0;
    const total = counted ? run : rec.tracks.length;
    const p = rec.palette;
    const mask = (deg: number) => {
      const m = deg >= 360 ? '' : `conic-gradient(#000 0deg ${deg.toFixed(2)}deg, transparent ${deg.toFixed(2)}deg)`;
      full.style.maskImage = m; full.style.setProperty('-webkit-mask-image', m);
    };
    let lastMonth = -1;
    const draw = (deg: number) => {
      mask(deg);
      const d = Math.min(rec.D - 1, Math.floor((deg / 360) * rec.D));
      const done = counted ? cum[d] : rec.tracks.filter(x => x.start <= d).length;
      const month = new Date(fromIndex(d, rec.year)).getUTCMonth();
      const head = t(72, 236, 'Pressing your record', { w: 'c', wt: 650, size: 34 }, p.ink, 'start', 'opacity=".78"');
      const big = month !== lastMonth || !$('#p-month') ? t(68, 384, MONTHS_LONG[month], { w: 'x', wt: 850, size: 128 }, p.ink, 'start', 'id="p-month"') : '';
      if (big) {
        lastMonth = month;
        $('#txt').innerHTML = head + big
          + `<text id="p-count" x="72" y="470" font-family="Archivo" font-weight="650" font-size="40" style="font-stretch:75%" fill="${p.ink}"></text>`
          + t(72, 530, counted ? `${rec.lanes.length} ${rec.lanes.length === 1 ? 'app' : 'apps'}, one ring each, one mark per day` : 'From memory, one groove per track', { w: 'n', wt: 450, size: 30 }, p.ink, 'start', 'opacity=".8"');
      }
      $('#p-count').textContent = `${N(done)} of ${N(total)} ${counted ? 'things counted' : 'tracks'}`;
    };
    $('#needle').classList.remove('up', 'land');
    readout(null);
    $('#count').textContent = 'Pressing';
    $('#card-text').textContent = 'Pressing the record. Each day is cut as it passes the needle.';
    $<HTMLButtonElement>('#prev').disabled = true;
    $<HTMLButtonElement>('#next').disabled = false;
    const ok = await tween(-360, 3000, easeSine, my, () => draw(Math.min(360, -ang)));
    mask(360);
    if (!ok) return;
    setAng(0);
    await wait(420);
    if (my === token) show(0);
  }

  /** Text-heavy cards push the record down so words and grooves never overlap. */
  function sink(dy: number) {
    $<HTMLElement>('#dialpos').style.transform = dy ? `translateY(${((dy / 1380) * 100).toFixed(3)}%)` : '';
    $<HTMLElement>('#sink').style.transform = dy ? `translateY(${dy}px)` : '';
  }

  function showScene(scene: boolean) {
    $('#flat').toggleAttribute('hidden', scene);
    for (const id of ['#dial', '#over']) $<HTMLElement>(id).style.visibility = scene ? 'visible' : 'hidden';
  }

  async function show(i: number) {
    const rec = st.rec!, n = st.cards.length;
    const next = Math.max(0, Math.min(n - 1, i));
    if (next === st.i) return;
    st.i = next;
    const my = ++token;
    const c = st.cards[st.i];
    $('#count').textContent = `${st.i + 1} of ${n}`;
    $('#card-text').textContent = describe(c);
    $<HTMLButtonElement>('#prev').disabled = st.i === 0;
    $<HTMLButtonElement>('#next').disabled = st.i === n - 1;
    $<HTMLElement>('#d-full').style.maskImage = '';
    $<HTMLElement>('#d-full').style.setProperty('-webkit-mask-image', '');

    if (c.kind === 'cover' || c.kind === 'back') {
      // Covers are flat artwork: the sleeve turns to face you.
      const flat = $('#flat');
      flat.innerHTML = storyCard(rec, c, st.i, n).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
      showScene(false);
      flat.classList.remove('flip');
      void flat.getBoundingClientRect();
      if (!still()) flat.classList.add('flip');
      return;
    }
    showScene(true);
    const needle = $('#needle'), txt = $('#txt');
    // Lift the needle, swap the words, turn to the track, drop, then read through its days.
    needle.classList.remove('land'); needle.classList.add('up');
    txt.classList.add('out');
    readout(null);
    await wait(160);
    if (my !== token) return;
    txt.innerHTML = storyText(rec, c, st.i, n);
    sink(sinkFor(rec, c, st.i, n));
    txt.classList.remove('out');
    if (c.track) {
      const tr = c.track;
      $('#wedge').innerHTML = wedge(rec, DIAL, tr.start, tr.end, rec.palette.sticker);
      if (!(await tween(near(atTop(tr.start)), 720, easeInOut, my))) return;
      needle.classList.add('land'); needle.classList.remove('up');
      await wait(340);
      if (my !== token) return;
      // The readout counts up through the track's days as they pass under the needle.
      const lane = tr.lane ? rec.lanes.find(l => l.id === tr.lane) : undefined;
      const perDay = (d: number) => (lane ? lane.days[d] : rec.lanes.reduce((a, l) => a + l.days[d], 0));
      let sum = 0;
      for (let d = tr.start; d <= tr.end; d++) sum += perDay(d);
      const upTo: number[] = [];
      for (let d = tr.start, run = 0; d <= tr.end; d++) { run += perDay(d); upTo.push(run); }
      const unit = lane ? lane.unit : 'things on record';
      const say = () => {
        const d = Math.min(tr.end, Math.max(tr.start, dayUnder()));
        const day = fmtDay(fromIndex(d, rec.year));
        if (!rec.lanes.length || tr.outline || !sum) { readout(day); return; }
        readout(`${day}, ${N(upTo[d - tr.start])} of ${N(sum)} ${unit}`);
      };
      const span = tr.end - tr.start + 1;
      await tween(ang - (360 * (span - 0.02)) / rec.D, Math.min(4200, Math.max(900, 400 + span * 45)), easeSine, my, say);
    } else {
      $('#wedge').innerHTML = '';
      await wait(140);
      if (my !== token) return;
      needle.classList.add('land'); needle.classList.remove('up');
      idle(my);
    }
  }

  function describe(c: Card): string {
    const rec = st.rec!;
    if (c.track) return `Side ${c.track.side}, track ${c.track.n}: ${c.track.title}. ${c.track.detail}`;
    if (c.kind === 'cover') return `${rec.arche.title} by ${rec.name}, ${rec.year}. ${rec.sticker}.`;
    if (c.kind === 'insights') return rec.insights.slice(0, 3).map(x => x.text).join(' ');
    if (c.kind === 'type') return `${rec.arche.title}. ${rec.arche.line}`;
    if (c.kind === 'people') return `Featuring ${rec.people.slice(0, 5).map(p => p.name).join(', ')}.`;
    if (c.kind === 'recorded') return `Recorded on ${rec.lanes.map(l => `${l.name} (${l.n.toLocaleString('en-US')} ${l.unit})`).join(', ')}.`;
    if (c.kind === 'notes') return rec.liner.join(' ');
    return 'The back cover: every track, the apps and the people.';
  }

  const step = (d: number) => {
    if (!st.rec) return;
    if (st.i < 0) { show(0); return; }   // skips the pressing
    show(st.i + d);
  };
  $('#prev').addEventListener('click', () => step(-1));
  $('#next').addEventListener('click', () => step(1));
  $('#stage').addEventListener('click', e => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    step(e.clientX - r.left < r.width / 3 ? -1 : 1);
  });
  $('#stage').addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); step(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  });

  // ---------- saving ----------
  const names = () => $<HTMLInputElement>('#names').checked;
  const forOut = () => (names() ? st.rec! : redact(st.rec!));
  document.querySelector('.exports')!.addEventListener('click', async e => {
    const b = (e.target as HTMLElement).closest('button[data-x]') as HTMLButtonElement | null;
    if (!b || !st.rec) return;
    const R = forOut(), base = fileBase(st.rec);
    const status = $('#x-status');
    b.disabled = true;
    status.textContent = 'Making it…';
    try {
      const x = b.dataset.x;
      const i = Math.max(0, st.i);
      if (x === 'cover') status.textContent = await save(`${base}-cover.png`, await png(cover(R), 1080, 1080));
      if (x === 'card') { const cs = cards(R); status.textContent = await save(`${base}-card-${i + 1}.png`, await png(storyCard(R, cs[i], i, cs.length), 1080, 1920)); }
      if (x === 'back') status.textContent = await save(`${base}-back.png`, await png(backCover(R, true), 1080, 1920));
      if (x === 'poster') status.textContent = await save(`${base}-poster-a3.png`, await png(poster(R), 3508, 4961));
      if (x === 'ics') status.textContent = await save(`${base}-time-capsule.ics`, capsule(R));
      if (x === 'json') status.textContent = await save(`${base}.json`, recordFile(st.rec, names()));
    } catch (err: any) {
      status.textContent = `That did not work: ${err?.message ?? err}`;
    } finally { b.disabled = false; }
  });
  $('#copy-facts').addEventListener('click', async () => {
    if (!st.rec) return;
    const text = factsForAI(st.rec, names());
    try { await navigator.clipboard.writeText(text); $('#x-status').textContent = 'Facts copied. Paste them into ChatGPT or Claude.'; }
    catch { $('#x-status').textContent = await save(`${fileBase(st.rec)}-facts.txt`, text); }
  });

  // ---------- the offline file ----------
  const getOffline = $<HTMLButtonElement>('#get-offline');
  if (offlineBuild) { getOffline.textContent = document.documentElement.dataset.build === 'extension' ? 'Already on this device' : 'You are using the offline file'; getOffline.disabled = true; }
  getOffline.addEventListener('click', async () => {
    try {
      const base = location.origin + location.pathname.replace(/\/?(index\.html)?$/, '/');
      const res = await fetch(new URL('onrecord.html', base).href);
      if (!res.ok) throw new Error(String(res.status));
      $('#o-status').textContent = await save('on-record.html', await res.blob());
    } catch {
      $('#o-status').textContent = 'The offline file is not reachable from this view. Get it from the GitHub releases page.';
    }
  });

  // ---------- start ----------
  ready();
  (async () => {
    try { await document.fonts.load('850 40px Archivo'); await document.fonts.ready; } catch { /* system font */ }
    await hero();
  })();
}
