// The page: read files, press the record, play it card by card, save what leaves.

import { loadFiles, buildRecord, makeSample, RECALL_PROMPT, parseRecall, localZone, type InFile, type Loaded, type Rec, type Place, type Milestone, type Typed, type Recall } from '../../engine/src/index';
import { cards, storyText, needle, disc, storyCard, backCover, cover, poster, rotFor, wedge, sleeve, DIAL_GEOM, type Card } from './draw';
import { save, png, capsule, recordFile, factsForAI, redact, fileBase } from './exports';

{
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
  const esc = (s: string) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
  const offline = ['offline', 'extension'].includes(document.documentElement.dataset.build ?? '');

  const st = {
    files: [] as InFile[],
    loaded: null as Loaded | null,
    me: undefined as string | undefined,
    meTouched: false,
    places: [] as Place[], milestones: [] as Milestone[], typed: [] as Typed[],
    recall: undefined as Recall | undefined,
    sample: false,
    rec: null as Rec | null,
    cards: [] as Card[],
    i: 0,
    angle: 0,
  };

  // ---------- hero: the sample record leaves its sleeve ----------
  let sampleRec: Rec | null = null;
  async function sampleRecord(): Promise<{ rec: Rec; s: ReturnType<typeof makeSample>; loaded: Loaded }> {
    const s = makeSample();
    const loaded = await loadFiles(s.files.map(f => ({ name: f.name, data: f.text })), s.tz, s.year);
    const rec = buildRecord({ name: s.name, year: s.year, tz: s.tz, sources: loaded.sources, places: s.places, milestones: s.milestones, typed: s.typed, sample: true, asOf: Date.UTC(2026, 11, 6, 23) });
    return { rec, s, loaded };
  }
  async function hero() {
    const { rec } = await sampleRecord();
    sampleRec = rec;
    const art = `<svg viewBox="0 0 1500 1000" xmlns="http://www.w3.org/2000/svg"><g class="slide">${disc(rec, { cx: 520, cy: 500, r: 450, months: true, marks: true, label: 'cover' })}</g>${sleeve(rec, 40, 40, 920)}</svg>`;
    $('#hero-art').innerHTML = art;
  }

  // ---------- reading files ----------
  async function addFiles(list: FileList | File[]) {
    const fs = [...list];
    if (!fs.length) return;
    $('#press-status').textContent = `Reading ${fs.length} ${fs.length === 1 ? 'file' : 'files'}…`;
    for (const f of fs) st.files.push({ name: f.name, data: await f.arrayBuffer() });
    st.sample = false;
    await reload();
  }

  async function reload() {
    try {
      st.loaded = await loadFiles(st.files, localZone(), +$<HTMLSelectElement>('#year').value);
    } catch (e: any) {
      $('#press-status').textContent = `Could not read those files: ${e?.message ?? e}`;
      return;
    }
    renderFound();
    $('#press-status').textContent = st.loaded.sources.length ? 'Ready to press.' : 'Nothing readable yet. Check the list above.';
    ($('#press-btn') as HTMLButtonElement).disabled = !canPress();
  }

  const canPress = () => !!(st.loaded?.sources.length || st.places.length || st.milestones.length || st.recall);

  function renderFound() {
    const L = st.loaded!;
    const ul = $('#found');
    ul.innerHTML = L.found.map(f => `<li><span>${esc(f.label)}</span><span>${esc(f.detail)}</span></li>`).join('')
      + L.skipped.map(f => `<li class="bad"><span>${esc(f.file)}: ${esc(f.label)}</span><span>${esc(f.detail)}</span></li>`).join('');
    const senders = new Map<string, number>();
    const chats = L.sources.filter(s => s.kind === 'whatsapp');
    for (const c of chats) for (const [n, k] of c.meta.senders as [string, number][]) senders.set(n, (senders.get(n) ?? 0) + k);
    const wrap = $('#me-wrap');
    wrap.hidden = !chats.length;
    if (!chats.length) return;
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
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer?.files) addFiles(e.dataTransfer.files); });
  $<HTMLInputElement>('#file').addEventListener('change', e => { const f = (e.target as HTMLInputElement).files; if (f) addFiles(f); (e.target as HTMLInputElement).value = ''; });
  $('#year').addEventListener('change', () => { if (st.files.length) reload(); });

  // ---------- places, milestones, typed numbers ----------
  type ListKey = 'places' | 'milestones' | 'typed';
  function renderRows(k: ListKey) {
    const box = $('#' + k);
    if (k === 'places') box.innerHTML = st.places.map((p, i) => `<div class="row"><input aria-label="Place" data-k="places" data-i="${i}" data-f="name" value="${esc(p.name)}" placeholder="Lisbon"><input aria-label="From" type="date" data-k="places" data-i="${i}" data-f="start" value="${esc(p.start)}"><input aria-label="To" type="date" data-k="places" data-i="${i}" data-f="end" value="${esc(p.end)}"><button class="x" type="button" aria-label="Remove place" data-del="places" data-i="${i}">×</button></div>`).join('');
    if (k === 'milestones') box.innerHTML = st.milestones.map((m, i) => `<div class="row two"><input aria-label="Date" type="date" data-k="milestones" data-i="${i}" data-f="date" value="${esc(m.date)}"><input aria-label="What happened" data-k="milestones" data-i="${i}" data-f="label" value="${esc(m.label)}" placeholder="First hire"><button class="x" type="button" aria-label="Remove milestone" data-del="milestones" data-i="${i}">×</button></div>`).join('');
    if (k === 'typed') box.innerHTML = st.typed.map((t, i) => `<div class="row three"><input aria-label="What" data-k="typed" data-i="${i}" data-f="label" value="${esc(t.label)}" placeholder="Minutes on Spotify"><input aria-label="Number" data-k="typed" data-i="${i}" data-f="value" value="${esc(t.value)}" placeholder="41,203"><input aria-label="From which recap" data-k="typed" data-i="${i}" data-f="from" value="${esc(t.from ?? '')}" placeholder="Spotify Wrapped"><button class="x" type="button" aria-label="Remove number" data-del="typed" data-i="${i}">×</button></div>`).join('');
  }
  document.addEventListener('input', e => {
    const el = e.target as HTMLInputElement;
    const k = el.dataset.k as ListKey | undefined;
    if (!k) return;
    (st[k] as any[])[+el.dataset.i!][el.dataset.f!] = el.value;
    ($('#press-btn') as HTMLButtonElement).disabled = !canPress();
  });
  document.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    const add = t.closest('[data-add]') as HTMLElement | null;
    if (add) {
      const k = add.dataset.add as ListKey;
      const y = $<HTMLSelectElement>('#year').value;
      if (k === 'places') st.places.push({ name: '', start: `${y}-01-01`, end: `${y}-01-07` });
      if (k === 'milestones') st.milestones.push({ date: `${y}-01-01`, label: '' });
      if (k === 'typed') st.typed.push({ label: '', value: '', from: '' });
      renderRows(k);
      const inputs = $('#' + k).querySelectorAll('input');
      (inputs[inputs.length - (k === 'typed' ? 3 : k === 'places' ? 3 : 1)] as HTMLInputElement)?.focus();
      return;
    }
    const del = t.closest('[data-del]') as HTMLElement | null;
    if (del) { const k = del.dataset.del as ListKey; (st[k] as any[]).splice(+del.dataset.i!, 1); renderRows(k); }
  });

  // ---------- the AI path ----------
  $('#copy-prompt').addEventListener('click', async () => {
    const text = RECALL_PROMPT(+$<HTMLSelectElement>('#year').value);
    try { await navigator.clipboard.writeText(text); $('#recall-status').textContent = 'Prompt copied. Paste it into your AI, then paste its answer here.'; }
    catch { const ta = $<HTMLTextAreaElement>('#recall'); ta.value = text; ta.select(); $('#recall-status').textContent = 'Copy did not work here, so the prompt is in the box: copy it from there, then replace it with the answer.'; }
  });
  $('#recall').addEventListener('input', () => {
    const v = $<HTMLTextAreaElement>('#recall').value.trim();
    if (!v) { st.recall = undefined; $('#recall-status').textContent = 'Recalled projects are drawn in outline and marked as recalled. They are never counted.'; return; }
    st.recall = parseRecall(v, +$<HTMLSelectElement>('#year').value) ?? undefined;
    $('#recall-status').textContent = st.recall ? `Found ${st.recall.projects.length} projects and ${st.recall.milestones.length} milestones. They will be outlined on the record.` : 'No usable JSON in that answer yet. It needs the projects and milestones lists from the prompt.';
    ($('#press-btn') as HTMLButtonElement).disabled = !canPress();
  });

  // ---------- pressing ----------
  $('#press-btn').addEventListener('click', () => press(false));
  function press(sample: boolean) {
    const year = +$<HTMLSelectElement>('#year').value;
    const nowLocal = Date.now() + (() => { try { return -new Date().getTimezoneOffset() * 60000; } catch { return 0; } })();
    const clean = <T extends object>(xs: T[], need: (keyof T)[]) => xs.filter(x => need.every(k => String(x[k] ?? '').trim()));
    st.rec = buildRecord({
      name: $<HTMLInputElement>('#name').value.trim() || 'You',
      year, tz: localZone(), me: st.me,
      sources: st.loaded?.sources ?? [],
      places: clean(st.places, ['name', 'start']).map(p => ({ ...p, end: p.end || p.start })),
      milestones: clean(st.milestones, ['date', 'label']),
      typed: clean(st.typed, ['label', 'value']),
      recall: st.recall, sample, asOf: sample ? Date.UTC(2026, 11, 6, 23) : nowLocal,
    });
    st.sample = sample;
    openPlayer();
  }

  $('#play-sample').addEventListener('click', async () => {
    const { s, loaded } = await sampleRecord();
    st.loaded = loaded; st.files = []; st.me = undefined; st.meTouched = false;
    st.places = s.places.map(p => ({ ...p })); st.milestones = s.milestones.map(m => ({ ...m })); st.typed = s.typed.map(t => ({ ...t }));
    $<HTMLInputElement>('#name').value = s.name;
    $<HTMLSelectElement>('#year').value = String(s.year);
    renderFound(); (['places', 'milestones', 'typed'] as ListKey[]).forEach(renderRows);
    ($('#press-btn') as HTMLButtonElement).disabled = false;
    $('#press-status').textContent = 'The sample files are loaded above. Change anything and press again.';
    press(true);
  });

  // ---------- the player ----------
  function openPlayer() {
    const rec = st.rec!;
    st.cards = cards(rec);
    st.i = 0;
    st.angle = 0;
    const sec = $('#record');
    sec.hidden = false;
    $('#rec-title').textContent = `${rec.arche.title}, ${rec.name}, ${rec.year}`;
    $('#rec-sub').textContent = rec.sample ? 'Sample record, pressed from generated files for a made-up person. Make your own above.' : `${rec.tracks.length} tracks from ${rec.lanes.length} ${rec.lanes.length === 1 ? 'app' : 'apps'}. Catalogue number ${rec.catalog}: the same files always press the same number.`;
    const p = rec.palette;
    $('#scene').innerHTML = `<rect width="1080" height="1920" fill="${p.sleeve}"/><g id="spin">${disc(rec, { ...DIAL_GEOM, rot: 0, months: true, label: 'plain' })}<g id="hi"></g></g>${needle(rec)}<g id="txt"></g>`;
    show(0);
    sec.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    $('#stage').focus({ preventScroll: true });
  }

  function show(i: number) {
    const rec = st.rec!;
    const n = st.cards.length;
    st.i = Math.max(0, Math.min(n - 1, i));
    const c = st.cards[st.i];
    const flat = $('#flat'), scene = $('#scene');
    if (c.kind === 'cover' || c.kind === 'back') {
      flat.innerHTML = storyCard(rec, c, st.i, n).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
      flat.toggleAttribute('hidden', false); scene.style.visibility = 'hidden';
    } else {
      flat.toggleAttribute('hidden', true); scene.style.visibility = 'visible';
      const mid = c.track ? (c.track.start + c.track.end) / 2 : (rec.D * st.i) / n;
      let target = rotFor(rec, mid);
      const delta = ((target - st.angle) % 360 + 540) % 360 - 180;
      st.angle += delta;
      ($('#spin') as unknown as SVGGElement).style.transform = `rotate(${st.angle}deg)`;
      $('#hi').innerHTML = c.track ? wedge(rec, DIAL_GEOM, c.track.start, c.track.end, rec.palette.sticker) : '';
      $('#txt').innerHTML = storyText(rec, c, st.i, n);
    }
    $('#count').textContent = `${st.i + 1} of ${n}`;
    $('#card-text').textContent = describe(c);
    ($('#prev') as HTMLButtonElement).disabled = st.i === 0;
    ($('#next') as HTMLButtonElement).disabled = st.i === n - 1;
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

  $('#prev').addEventListener('click', () => show(st.i - 1));
  $('#next').addEventListener('click', () => show(st.i + 1));
  $('#stage').addEventListener('click', e => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    show(e.clientX - r.left < r.width / 3 ? st.i - 1 : st.i + 1);
  });
  $('#stage').addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); show(st.i + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(st.i - 1); }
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
      if (x === 'cover') status.textContent = await save(`${base}-cover.png`, await png(cover(R), 1080, 1080));
      if (x === 'card') { const cs = cards(R); status.textContent = await save(`${base}-card-${st.i + 1}.png`, await png(storyCard(R, cs[st.i], st.i, cs.length), 1080, 1920)); }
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
    catch { $('#x-status').textContent = 'Copy did not work in this view; saving them as a text file instead.'; $('#x-status').textContent = await save(`${fileBase(st.rec)}-facts.txt`, text); }
  });

  // ---------- the offline file ----------
  const getOffline = $('#get-offline');
  if (offline) { getOffline.textContent = 'Already on this device'; (getOffline as HTMLButtonElement).disabled = true; }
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
  (async () => {
    try { await document.fonts.load('850 40px Archivo'); await document.fonts.ready; } catch { /* system font fallback */ }
    await hero();
    void sampleRec;
  })();
}
