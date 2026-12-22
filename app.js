'use strict';
const VERSION = '10';
const $ = s => document.querySelector(s), app = $('#app'), dock = $('#dock');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const I = { back: 'M15 5l-7 7 7 7', more: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', x: 'M6 6l12 12M18 6L6 18', next: 'M9 5l7 7-7 7', sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4', moon: 'M20 14.5A8.5 8.5 0 119.5 4a7 7 0 0010.5 10.5z', film: 'M4 6h16a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V7a1 1 0 011-1zM10 9.5v5l4.5-2.5z' };
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;

// ---------- storage: everything stays on this device
const DB = { songs: {}, sets: {}, prefs: { fs: 20, mode: 'chords', simple: false, cols: 1, theme: 'dark', video: true, follow: true, tab: 'songs', fast: true, awake: true } };
let idb = null;
const store = m => idb.transaction('kv', m).objectStore('kv');
function put(k, v) { if (!idb) return; const r = v === undefined ? store('readwrite').delete(k) : store('readwrite').put(v, k); r.onerror = () => toast('Could not save. Storage on this phone may be full.'); }
const saveSong = s => put('song:' + s.id, s), saveSet = s => put('set:' + s.id, s), savePrefs = () => put('prefs', DB.prefs);
async function load() {
  try {
    idb = await new Promise((ok, no) => { const r = indexedDB.open('selah', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    await new Promise((ok, no) => { const r = store('readonly').openCursor(); r.onerror = no; r.onsuccess = () => { const c = r.result; if (!c) return ok(); const [k, id] = c.key.split(':'); if (k === 'song') DB.songs[id] = c.value; else if (k === 'set') DB.sets[id] = c.value; else Object.assign(DB.prefs, c.value); c.continue(); }; });
    navigator.storage?.persist?.().catch(() => { });
  } catch { toast('This browser is not letting Selah save songs. Turn off Private Browsing.'); }
}
const P = DB.prefs;

let tT; function toast(m, act, fn) { const t = $('#toast'); t.innerHTML = `<span>${esc(m)}</span>` + (act ? `<button>${esc(act)}</button>` : ''); t.classList.add('on'); if (act) t.querySelector('button').onclick = () => { t.classList.remove('on'); fn(); }; clearTimeout(tT); tT = setTimeout(() => t.classList.remove('on'), act ? 7000 : 4200); }
let onClose = null, lastFocus = null, sheetY = 0, sheetRun = null;
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
// critically damped spring: starts from wherever things are, keeps the finger's speed
function spring(from, to, v, step, done) {
  if (calm()) { step(to); done?.(); return { stop() { } }; }
  const w = 2 * Math.PI / .36, d = from - to, t0 = performance.now(); let on = true;
  const f = n => { if (!on) return; const t = Math.max(0, n - t0) / 1000, x = to + (d + (v + w * d) * t) * Math.exp(-w * t); if (t > .1 && Math.abs(x - to) < .5) { step(to); on = false; done?.(); return; } step(x); requestAnimationFrame(f); };
  requestAnimationFrame(f); return { stop() { on = false; } };
}
const paintSheet = (box, y) => { const h = box.firstChild.offsetHeight || 1; box.firstChild.style.transform = y ? `translateY(${y}px)` : ''; box.style.setProperty('--scrim', Math.max(0, 1 - Math.max(0, y) / h)); };
function sheet(title, html, bind) {
  $('#toast').classList.remove('on'); const s = $('#sheet'), was = !s.hidden; if (!was) lastFocus = document.activeElement;
  s.innerHTML = `<div role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="hd"><i></i><h2>${esc(title)}</h2><button data-x class="rnd" aria-label="Close">${ic('x')}</button></div><div class="bd">${html}</div></div>`; s.hidden = false; s.querySelector('[data-x]').onclick = () => shut();
  const box = s.firstChild; sheetRun?.stop();
  const set = y => { sheetY = y; paintSheet(s, y); };
  if (was) set(0); else { set(box.offsetHeight); sheetRun = spring(box.offsetHeight, 0, 0, set); }
  const hd = s.querySelector('.hd'); let grab = null;
  hd.onpointerdown = e => { if (e.target.closest('button')) return; sheetRun?.stop(); hd.setPointerCapture(e.pointerId); grab = { y: e.clientY - sheetY, h: [[e.timeStamp, e.clientY]] }; };
  hd.onpointermove = e => { if (!grab) return; let y = e.clientY - grab.y; if (y < 0) y = y * 60 / (60 - y); grab.h.push([e.timeStamp, e.clientY]); if (grab.h.length > 6) grab.h.shift(); set(y); };
  hd.onpointerup = hd.onpointercancel = () => { if (!grab) return; const [a, b] = [grab.h[0], grab.h[grab.h.length - 1]], v = b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) * 1000 : 0; grab = null; if (sheetY + v * .25 > box.offsetHeight / 2) shut(v); else sheetRun = spring(sheetY, 0, v, set); };
  bind?.(box);
}
function shut(v = 0) {
  const s = $('#sheet'); if (s.hidden) return; sheetRun?.stop();
  // the panel leaves on its own layer, so nothing waits for it
  const g = document.createElement('div'); g.className = 'sheet leaving'; g.setAttribute('aria-hidden', 'true'); g.inert = true; g.append(s.firstChild); s.hidden = true; s.innerHTML = '';
  g.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); document.body.append(g); const h = g.firstChild.offsetHeight; paintSheet(g, sheetY); spring(sheetY, h + 20, v, y => paintSheet(g, y), () => g.remove()); sheetY = 0;
  const f = onClose; onClose = null; f?.(); lastFocus?.isConnected && lastFocus.focus({ preventScroll: true });
}
$('#sheet').onclick = e => { if (e.target.id === 'sheet' && !e.target.querySelector('textarea')) shut(); };
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden) shut(); });
const theme = () => { document.documentElement.dataset.theme = P.theme; $('meta[name=theme-color]').content = P.theme === 'dark' ? '#000000' : '#ffffff'; };
const flip = () => { P.theme = P.theme === 'dark' ? 'light' : 'dark'; savePrefs(); theme(); draw(); };
const themeBtn = c => `<button class="rnd ${c || ''}" data-a="theme" aria-label="${P.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}">${ic(P.theme === 'dark' ? 'sun' : 'moon')}</button>`;

// ---------- where we are
let V = { v: 'home' }; // {v:'song',id,set?,i?} | {v:'set',id}
let editing = false;
const song = () => DB.songs[V.id];
const item = () => V.set ? DB.sets[V.set]?.items[V.i] : null;
const shift = () => (item() || song()).shift || 0;
const keyNow = (s = song(), sh = shift()) => Music.keyAt(s.key || 'C', sh);
function go(v, replace) { if (cap) stopListen(false); if (tapping) tapping = null; editing = false; if (V.id !== v.id || v.v !== 'song') shutVideo(); V = v; if (replace) history.replaceState(v, ''); else history.pushState(v, ''); draw(); }
addEventListener('popstate', e => { if (cap) stopListen(false); tapping = null; editing = false; if (!$('#sheet').hidden) { onClose = null; shut(); } shutVideo(); V = e.state || { v: 'home' }; draw(); });
const back = () => history.length > 1 && V.v !== 'home' ? history.back() : go({ v: 'home' }, true);

function draw() {
  if (V.v === 'song' && !song() || V.v === 'set' && !DB.sets[V.id]) V = { v: 'home' };
  if (V.v !== 'song') dock.hidden = true;
  ({ home: drawHome, set: drawSet, song: drawSong })[V.v]();
  if (V.v !== 'song') under();
  wake();
}
const thumb = s => s.vid ? `<img alt="" loading="lazy" src="https://i.ytimg.com/vi/${esc(s.vid)}/mqdefault.jpg" onerror="this.outerHTML='<span class=ph></span>'">` : '<span class="ph"></span>';
const songRow = (s, sh, extra = '') => `<button class="go" data-go="${esc(s.id)}">${thumb(s)}<span><b>${esc(s.title)}</b><small>${esc(s.artist || '')}</small></span></button>${extra || (s.key ? `<span class="k">${esc(Music.keyAt(s.key, sh))}</span>` : '')}`;

// content scrolls beneath the translucent header, so give it that much room
const under = () => { const h = app.querySelector('header'), m = app.querySelector('main'); if (h && m) { m.style.paddingTop = h.offsetHeight + 14 + 'px'; m.style.scrollPaddingTop = h.offsetHeight + 'px'; } app.querySelectorAll('[data-a=theme]').forEach(b => b.onclick = flip); };
addEventListener('resize', under);
let query = '';
function drawHome() {
  const S = Object.values(DB.songs).sort((a, b) => a.title.localeCompare(b.title)), T = Object.values(DB.sets).sort((a, b) => b.at - a.at), songs = P.tab === 'songs';
  app.innerHTML = `<header><h1 class="big">Selah</h1>${themeBtn()}<button class="rnd" data-a="settings" aria-label="Settings and backup">${ic('more')}</button><button class="fill" data-a="add">${songs ? 'Add song' : 'New set'}</button><div class="tabs"><div class="seg"><button data-tab="songs" aria-pressed="${songs}">Songs</button><button data-tab="sets" aria-pressed="${!songs}">Set lists</button></div></div></header><main></main>`;
  const m = app.querySelector('main');
  if (songs && !S.length) m.innerHTML = `<div class="empty"><div class="demo nochord0">${lineHtml({ x: 'Every song in one place', c: [[0, 'G'], [6, 'D/F#'], [14, 'Em'], [18, 'C']] }, 0, 'G')}</div><h2>Add your first worship song</h2><p>Paste a YouTube link. Selah finds the lyrics, then listens to the video to work out the chords.</p><button class="fill" data-a="add">Add song</button></div>`;
  else if (songs) {
    m.innerHTML = `${S.length > 7 ? `<input type="text" id="q" placeholder="Search songs" aria-label="Search songs" value="${esc(query)}">` : ''}<ul class="list"></ul>`;
    const fill = () => { const n = query.toLowerCase(); const r = S.filter(s => (s.title + ' ' + (s.artist || '')).toLowerCase().includes(n)); m.querySelector('ul').innerHTML = r.map(s => `<li>${songRow(s, s.shift || 0)}</li>`).join('') || `<li class="dim">No songs match “${esc(query)}”.</li>`; m.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go({ v: 'song', id: b.dataset.go })); };
    if (S.length <= 7) query = ''; fill(); const q = m.querySelector('#q'); if (q) q.oninput = () => { query = q.value; fill(); };
  } else if (!T.length) m.innerHTML = `<div class="empty"><h2>Plan a set</h2><p>Group songs for a service, put them in order, and give each one the key you will sing it in.</p><button class="fill" data-a="add">New set</button></div>`;
  else { m.innerHTML = `<ul class="list">${T.map(t => `<li><button class="go" data-set="${esc(t.id)}"><span><b>${esc(t.name)}</b><small>${t.items.length} ${t.items.length === 1 ? 'song' : 'songs'}</small></span></button></li>`).join('')}</ul>`; m.querySelectorAll('[data-set]').forEach(b => b.onclick = () => go({ v: 'set', id: b.dataset.set })); }
  app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.tab = b.dataset.tab; savePrefs(); drawHome(); });
  app.querySelectorAll('[data-a=add]').forEach(b => b.onclick = songs ? addSheet : newSet);
  app.querySelector('[data-a=settings]').onclick = settings; under();
}

function newSet(ids = []) {
  const d = new Date(); d.setDate(d.getDate() + (7 - d.getDay()) % 7);
  sheet('New set list', `<label for="sn">Name</label><input type="text" id="sn" value="${esc('Sunday, ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}"><p></p><button class="fill" id="sok">Create set</button>`, b => {
    b.querySelector('#sn').select(); b.querySelector('#sok').onclick = () => { const t = { id: uid(), name: b.querySelector('#sn').value.trim() || 'Untitled set', at: Date.now(), items: (Array.isArray(ids) ? ids : []).map(id => ({ id, shift: DB.songs[id].shift || 0 })) }; DB.sets[t.id] = t; saveSet(t); shut(); P.tab = 'sets'; savePrefs(); go({ v: 'set', id: t.id }); };
  });
}
function drawSet() {
  const t = DB.sets[V.id]; t.items = t.items.filter(i => DB.songs[i.id]);
  app.innerHTML = `<header><button class="rnd" data-a="back" aria-label="Back">${ic('back')}</button><h1>${esc(t.name)}</h1><button class="rnd" data-a="more" aria-label="Set options">${ic('more')}</button><button class="fill" data-a="add">Add songs</button></header><main>${t.items.length ? `<ul class="list" style="grid-template-columns:minmax(0,720px)">${t.items.map((it, i) => `<li>${songRow(DB.songs[it.id], it.shift, `<span class="k">${DB.songs[it.id].key ? esc(Music.keyAt(DB.songs[it.id].key, it.shift)) : ''}</span><button data-up="${i}" aria-label="Move up" ${i ? '' : 'disabled'}>${ic('up')}</button><button data-dn="${i}" aria-label="Move down" ${i < t.items.length - 1 ? '' : 'disabled'}>${ic('down')}</button><button data-rm="${i}" aria-label="Remove from set">${ic('x')}</button>`)}</li>`).join('')}</ul>` : `<div class="empty"><h2>No songs in this set yet</h2><p>Songs keep their own key inside each set, so changing one here leaves your library alone.</p><button class="fill" data-a="add">Add songs</button></div>`}</main>`;
  const on = (s, f) => app.querySelectorAll(s).forEach((b, i) => b.onclick = () => f(b, i)), ok = () => { saveSet(t); drawSet(); };
  on('[data-a=back]', back); on('[data-a=add]', () => pickSongs(t)); on('[data-go]', (b, i) => go({ v: 'song', id: b.dataset.go, set: t.id, i }));
  const sw = (a, b) => { [t.items[a], t.items[b]] = [t.items[b], t.items[a]]; ok(); };
  on('[data-up]', b => sw(+b.dataset.up, +b.dataset.up - 1)); on('[data-dn]', b => sw(+b.dataset.dn, +b.dataset.dn + 1));
  on('[data-rm]', b => { const i = +b.dataset.rm, [x] = t.items.splice(i, 1); ok(); toast('Removed from set', 'Undo', () => { t.items.splice(i, 0, x); saveSet(t); draw(); }); });
  on('[data-a=more]', () => sheet(t.name, `<label for="rn">Name</label><input type="text" id="rn" value="${esc(t.name)}"><p></p><div class="menu"><button id="sh">Share this set<small>Sends a file with the songs, charts and keys. Open it from Settings in Selah on another phone.</small></button><button id="cp">Duplicate set</button><button id="dl" class="bad">Delete set</button></div>`, b => {
    b.querySelector('#rn').oninput = e => { t.name = e.target.value.trim() || 'Untitled set'; saveSet(t); }; onClose = () => V.v === 'set' && draw();
    b.querySelector('#sh').onclick = () => exportFile(t);
    b.querySelector('#cp').onclick = () => { const n = { ...structuredClone(t), id: uid(), name: t.name + ' copy', at: Date.now() }; DB.sets[n.id] = n; saveSet(n); onClose = null; shut(); go({ v: 'set', id: n.id }, true); };
    b.querySelector('#dl').onclick = () => { delete DB.sets[t.id]; put('set:' + t.id); onClose = null; shut(); go({ v: 'home' }, true); toast('Set deleted', 'Undo', () => { DB.sets[t.id] = t; saveSet(t); draw(); }); };
  }));
}
function pickSongs(t) {
  const S = Object.values(DB.songs).sort((a, b) => a.title.localeCompare(b.title));
  if (!S.length) return sheet('Add songs', `<p>Your library is empty. Add a song first, then come back to this set.</p><button class="fill" id="ad">Add song</button>`, b => b.querySelector('#ad').onclick = () => { shut(); addSheet(); });
  sheet('Add songs', `<div class="menu">${S.map(s => `<button role="menuitemcheckbox" data-id="${esc(s.id)}" aria-checked="${t.items.some(i => i.id === s.id)}">${esc(s.title)}<small>${esc(s.artist || '')}</small></button>`).join('')}</div><p></p><button class="fill" data-ok>Done</button>`, b => {
    b.querySelectorAll('[data-id]').forEach(x => x.onclick = () => { const id = x.dataset.id, had = t.items.some(i => i.id === id); if (had) t.items = t.items.filter(i => i.id !== id); else t.items.push({ id, shift: DB.songs[id].shift || 0 }); x.setAttribute('aria-checked', !had); saveSet(t); });
    b.querySelector('[data-ok]').onclick = shut; onClose = () => V.v === 'set' && draw();
  });
}

// ---------- adding a song
const vidOf = u => { const m = /(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live|v)\/)([\w-]{11})/.exec(u) || /^([\w-]{11})$/.exec(u.trim()); return m && m[1]; };
function splitTitle(t) {
  const names = []; const w = /\bwith ([\p{L}][\p{L} .&']+)$/u.exec(t); if (w) names.push(w[1]);
  let s = t.replace(/[\[(【][^\])】]*[\])】]/g, ' ').split(/\s[|｜]\s|\/\//)[0].replace(/\b(official|lyric|lyrics|music|video|audio|live|hd|4k|visualizer)\b/gi, m => /^live$/i.test(m) ? m : ' ').replace(/\s+/g, ' ').trim();
  const p = s.split(/\s[-–—]\s|\s?:\s/).map(x => x.trim()).filter(Boolean);
  const title = (p[0] || t).replace(/\s*(,|-)?\s*\blive\b.*$/i, '').trim() || t;
  if (p[1]) names.push(p[1].replace(/\blive\b.*$/i, '').trim());
  t.split(/\s[|｜]\s|\/\//).slice(1, 3).forEach(x => { x = x.replace(/[\[(【][^\])】]*[\])】]/g, ' ').replace(/\b(official|lyric|lyrics|music|video|audio|live)\b/gi, ' ').replace(/\s+/g, ' ').trim(); if (x && x.length < 40) names.push(x); });
  return { title, names: names.filter(Boolean), alt: p[1] };
}
// With the person's own free Google key, YouTube hands over the title, length and description.
const watchUrl = v => 'https://www.youtube.com/watch?v=' + v;
async function videoInfo(vid) {
  if (P.ytkey) try {
    const j = await get('https://www.googleapis.com/youtube/v3/videos?' + new URLSearchParams({ part: 'snippet,contentDetails', id: vid, key: P.ytkey })), v = j.items?.[0];
    if (v) { const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(v.contentDetails?.duration || '') || []; return { title: v.snippet.title || '', ch: v.snippet.channelTitle || '', dur: (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0), words: Music.fromDescription(v.snippet.description || ''), read: true }; }
  } catch (e) { if (/^4/.test(e.message)) toast('Google did not accept your YouTube key. Check it in Settings.'); }
  const o = await get('https://noembed.com/embed?url=' + encodeURIComponent(watchUrl(vid))); return { title: o.title || '', ch: o.author_name || '', dur: 0, words: '' };
}
const get = async (u, ms = 12000) => { const c = new AbortController(), k = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { signal: c.signal, headers: u.includes('lrclib') ? { 'Lrclib-Client': 'Selah v1 (github.com/timhlee73-cpu/selah)' } : {} }); if (!r.ok) throw Error(r.status); return await r.json(); } finally { clearTimeout(k); } };
const API = 'https://lrclib.net/api/search?';
async function findLyrics(vt, channel, dur) {
  const g = splitTitle(vt), qs = [], seen = new Map(), N = Music.norm;
  const add = o => { const s = new URLSearchParams(o).toString(); if (!qs.includes(s)) qs.push(s); };
  g.names.forEach(a => add({ track_name: g.title, artist_name: a }));
  if (g.alt) add({ track_name: g.alt, artist_name: g.title });
  const who = (channel || '').replace(/\s*-\s*Topic$|\b(official|music|vevo|tv|channel)\b/gi, ' ').replace(/VEVO$/, '').replace(/\s+/g, ' ').trim();
  if (who) { add({ track_name: g.title, artist_name: who }); add({ q: g.title + ' ' + who }); }
  add({ track_name: g.title });
  let fails = 0;
  for (const q of qs.slice(0, 7)) { try { (await get(API + q)).forEach(r => { if (!r.instrumental && (r.plainLyrics || r.syncedLyrics)) seen.set(r.id, r); }); } catch { fails++; } if (seen.size >= 30) break; await new Promise(r => setTimeout(r, 200)); }
  if (!seen.size && fails) throw Error('net');
  return rank([...seen.values()], vt + ' ' + channel, g.title, dur);
}
const artistHit = (r, C) => Music.norm((r.artistName || '').replace(/\u0000/g, ' and ')).split(/ (?:and|feat|with|ft) |,/).some(x => x.trim() && C.includes(' ' + x.trim() + ' '));
// The same song is often recorded many times, so the artist and the length decide.
function rank(list, ctx, title, dur) {
  const N = Music.norm, C = ' ' + N(ctx) + ' ', T = N(title);
  const len = d => d <= 2 ? 2.8 : d <= 6 ? 2.2 : d <= 15 ? .8 : d <= 40 ? -.6 : -1.6;
  const sc = r => { const n = N(r.trackName || r.name || ''); r.hit = artistHit(r, C); return (n === T ? 4 : C.includes(' ' + n + ' ') ? 2.5 : 0) + (r.hit ? 3 : 0) + (r.syncedLyrics ? 1.2 : 0) + (r.hasWordSync ? .4 : 0) + (dur && r.duration ? len(Math.abs(r.duration - dur)) : 0); };
  return list.map(r => [sc(r), r]).sort((a, b) => b[0] - a[0]).filter(x => x[0] > 2.4).map(x => x[1]);
}
const mmss = d => { d = Math.round(d); return Math.floor(d / 60) + ':' + String(d % 60).padStart(2, '0'); };
const vidLen = () => { try { return ytReady && curVid === song()?.vid ? YTp.getDuration() || 0 : 0; } catch { return 0; } };
// Once the video's length is known, make sure the lyrics are from the right recording. Runs for every
// saved song, also with the video hidden or chords in place: chords keep their times and are laid over
// the corrected words. Hand edits and lyrics the person chose are never touched.
const FIT = 4, checking = new Set(), waitTo = {}, opened = { id: '', at: 0 };
const needsFit = s => !!s && !!s.vid && !s.by && !s.hand && !s.tapped && !s.off && s.fv !== FIT;
async function fitLyrics() {
  const s = song(); if (V.v !== 'song' || !s) return; if (opened.id !== s.id) { opened.id = s.id; opened.at = Date.now(); }
  const len = vidLen(), due = needsFit(s) || (len && s.vlen !== len && !s.by && !s.hand && !s.tapped && !s.off);
  if (!due || checking.has(s.id) || cap || tapping || editing || !$('#sheet').hidden || Date.now() < (waitTo[s.id] || 0) || !navigator.onLine) return;
  if (!len && Date.now() - opened.at < 9000) return; // give the player a moment to report the length
  checking.add(s.id);
  try {
    const vid = s.vid, info = P.ytkey ? await videoInfo(vid) : {}, dur = len || info.dur || 0, L = await findLyrics(s.vt || info.title || s.title + ' - ' + (s.artist || ''), s.ch || info.ch || '', dur);
    if (DB.songs[s.id] !== s || s.vid !== vid || s.by || s.hand || cap || tapping || editing) return;
    const cur = L.find(r => r.id === s.lid), b = dur ? L[0] : cur || L[0], old = s.lid; s.fv = FIT; s.vlen = dur;
    if (b || info.words) { useLyrics(s, b, L, info.words); s.hit = b ? b.hit : undefined; }
    saveSong(s);
    if (song() === s && $('#sheet').hidden) { drawSong(true); if (info.words) toast('Lyrics updated from the video’s description.'); else if (b && b.id !== old) toast(`Switched to the ${mmss(b.duration)} version of the lyrics to match your video.`); }
  } catch { waitTo[s.id] = Date.now() + 20000; } finally { checking.delete(s.id); }
}
setInterval(fitLyrics, 700);
// Say so when the match is doubtful, instead of showing the wrong words quietly.
function doubt(s) {
  if (s.by || !s.lid || !s.vlen || s.hand || s.src === 'video') return '';
  const d = Math.abs((s.ldur || 0) - s.vlen), off = s.ldur && d > 15;
  const why = s.hit === false ? `They are from ${s.lart || s.artist}, who is not named in your video.` : off ? `They are from a ${mmss(s.ldur)} recording and your video is ${mmss(s.vlen)}, so the order and timing may differ.` : '';
  return why && `<div class="call"><b>Check these lyrics</b><p>${esc(why)}</p><div class="row"><button class="fill" data-a="lyrics">See other versions</button><button class="soft" data-a="lyok">These are right</button></div></div>`;
}
function addSheet() {
  sheet('Add a song', `<label for="url">YouTube link</label><input type="url" id="url" inputmode="url" autocomplete="off" placeholder="https://youtu.be/…"><p id="st">In the YouTube app, tap Share, then Copy link.</p><div class="row"><button class="fill" id="ok">Add song</button><button class="soft" id="pt">Paste a chart instead</button></div>`, b => {
    const u = b.querySelector('#url'), st = b.querySelector('#st'), ok = b.querySelector('#ok'); u.focus();
    const run = async () => {
      const vid = vidOf(u.value); if (!vid) { st.textContent = 'That does not look like a YouTube video link. Copy it from the Share button and try again.'; return; }
      const dup = Object.values(DB.songs).find(s => s.vid === vid); if (dup) { shut(); go({ v: 'song', id: dup.id }); toast('That song is already in your library.'); return; }
      ok.disabled = true; st.textContent = 'Reading the video title…';
      let info = {}; try { info = await videoInfo(vid); } catch { } const title = info.title || '', ch = info.ch || '';
      const g = splitTitle(title), s = { id: uid(), vid, vt: title, ch, title: g.title || 'Untitled song', artist: g.names[0] || ch, key: '', shift: 0, lyr: [], det: [], off: 0, chart: [], at: Date.now() };
      if (title) { st.textContent = 'Looking for lyrics…'; try { const r = await findLyrics(title, ch, info.dur); if (r[0] || info.words) { useLyrics(s, r[0], r, info.words); s.hit = r[0]?.hit; if (info.dur) { s.vlen = info.dur; s.fv = FIT; } } } catch { toast('Could not reach the lyrics library. You can search again from the song.'); } }
      DB.songs[s.id] = s; saveSong(s); shut(); go({ v: 'song', id: s.id });
    };
    ok.onclick = run; u.onkeydown = e => { if (e.key === 'Enter') run(); };
    b.querySelector('#pt').onclick = () => { const s = { id: uid(), vid: vidOf(u.value) || '', title: '', artist: '', key: '', shift: 0, lyr: [], det: [], off: 0, chart: [], at: Date.now() }; shut(); textSheet(s, true); };
  });
}
function useLyrics(s, r, others, words) {
  if (s.moved) { s.det = []; s.moved = false; } const key = s.det.length ? s.key : '';
  s.lyr = words ? Music.withVideoWords(words, r, others) : Music.timed(r, others); s.src = words ? 'video' : 'library'; if (r && !s.lid) { s.title = r.trackName || r.name || s.title; s.artist = r.artistName || s.artist; }
  if (r) { s.lid = r.id; s.ldur = r.duration || 0; s.lart = r.artistName; } s.off = 0; s.tapped = false; rebuild(s); if (key) { s.key = key; saveSong(s); }
}
function rebuild(s) { s.chart = Music.build(s.lyr, s.det, s.off); s.hand = false; if (s.det.length) { s.key = Music.guessKey(s.det.map((d, i) => [d.n, (s.det[i + 1]?.t ?? d.t + 3) - d.t])); } saveSong(s); }
const okRebuild = (s, f) => { if (!s.hand) return f(); sheet('Replace your edits?', `<p>You changed this chart by hand. Continuing rebuilds it and those edits are lost.</p><div class="row"><button class="fill" id="y">Rebuild chart</button><button class="soft" id="n">Keep my edits</button></div>`, b => { b.querySelector('#y').onclick = () => { shut(); f(); }; b.querySelector('#n').onclick = shut; }); };

function videoWords(s) {
  sheet('This video’s own lyrics', `${P.ytkey ? '<button class="fill" id="vd">Read the description</button><p id="vs"></p>' : ''}<label for="vt">Transcript or description</label><p>On the video’s page, open the description and choose Show transcript. Select it all, copy, and paste it here. Keep the times: they place every line exactly.</p><p><a href="${watchUrl(esc(s.vid))}" target="_blank" rel="noopener">Open the video on YouTube</a></p><textarea id="vt" style="min-height:26vh" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="0:21&#10;First line&#10;0:25&#10;Second line"></textarea><p id="ve"></p><button class="fill" id="vk">Use these lyrics</button>`, b => {
    const done = m => { s.by = true; saveSong(s); if ($('#sheet').hidden === false) shut(); drawSong(true); toast(m); };
    const versions = async () => { try { return await findLyrics(s.vt || s.title + ' - ' + (s.artist || ''), s.ch || '', vidLen() || s.vlen || 0); } catch { return []; } };
    const words = async w => { const L = await versions(), n = vidLen() || s.vlen || 0, fit = L.find(r => r.syncedLyrics && (!n || Math.abs(r.duration - n) <= 15)); okRebuild(s, () => { useLyrics(s, fit, L, w); done(s.lyr.some(l => l.t != null) ? 'Using the video’s lyrics.' : 'Using the video’s lyrics. Add timing with “Tap in the timing” in the ⋯ menu.'); }); };
    const vd = b.querySelector('#vd'); if (vd) vd.onclick = async () => { const e = b.querySelector('#vs'); e.textContent = 'Reading…'; let i = {}; try { i = await videoInfo(s.vid); } catch { } if (!b.isConnected) return; if (i.words) words(i.words); else e.textContent = i.read ? 'This video’s description has no lyrics. Paste its transcript instead.' : 'Could not read it. Check your connection and your key in Settings.'; };
    b.querySelector('#vk').onclick = async () => {
      const x = b.querySelector('#vt').value, e = b.querySelector('#ve'); if (x.trim().split('\n').length < 2) { e.textContent = 'Paste at least a few lines.'; return; } e.textContent = 'Working…';
      const t = Music.transcript(x); if (!t) return words(Music.fromDescription(x) || x.trim());
      const L = await versions(), rec = { syncedLyrics: t.map(l => `[${Math.floor(l.t / 60)}:${(l.t % 60).toFixed(2).padStart(5, '0')}] ${l.x}`).join('\n'), plainLyrics: t.map(l => l.x).join('\n') };
      okRebuild(s, () => { const k = s.det.length ? s.key : ''; s.lyr = Music.timed(rec, L); s.src = 'video'; s.off = 0; s.lid = 0; s.ldur = s.vlen || vidLen() || 0; rebuild(s); if (k) s.key = k; done('Using the video’s own words and timing.'); });
    };
  });
}
function lyricsSheet(s) {
  sheet('Lyrics', `${s.vid ? `<div class="menu"><button id="lv">Use this video’s own lyrics<small>${P.ytkey ? 'Read its description, or paste its transcript' : 'Paste its transcript or description'}</small></button></div>` : ''}<p id="ls">Searching…</p><div class="menu" id="lr"></div><label for="lq">Search for something else</label><div class="row" style="flex-wrap:nowrap"><input type="text" id="lq" value="${esc(s.title + ' ' + (s.artist || ''))}"><button class="fill" id="lg">Search</button></div><p></p><button class="soft" id="lt">Type or paste the lyrics</button>`, b => {
    const st = b.querySelector('#ls'), dur = vidLen() || s.vlen || 0;
    const show = r => {
      st.textContent = r.length ? (dur ? `Your video is ${mmss(dur)}. A version of the same length usually has the same words, order and timing.` : 'Pick the version closest to your video.') : 'No lyrics found. Search for just the title, or paste them.';
      b.querySelector('#lr').innerHTML = r.slice(0, 20).map((x, i) => { const near = dur && Math.abs(x.duration - dur) <= 6, first = (x.plainLyrics || x.syncedLyrics || '').replace(/^\[[\d:.]+\]\s*/gm, '').split('\n').filter(Boolean).slice(0, 2).join(' / '); return `<button data-i="${i}">${esc(x.artistName)}, ${mmss(x.duration || 0)}${near ? ' <span class="k" style="padding:0">same length</span>' : ''}${x.id === s.lid ? ' <span class="dim">in use</span>' : ''}<small>${esc(x.trackName || x.name)}${x.syncedLyrics ? '' : ', words only, no timing'}<br>${esc(first)}</small></button>`; }).join('');
      b.querySelectorAll('[data-i]').forEach(e => e.onclick = () => { const x = r[+e.dataset.i]; okRebuild(s, () => { s.lid = 0; useLyrics(s, x, r); s.by = true; saveSong(s); shut(); draw(); toast(s.chart.length ? 'Lyrics changed.' : 'That version had no words.'); }); });
    };
    const run = async f => { st.textContent = 'Searching…'; try { show(await f()); } catch { st.textContent = 'Could not reach the lyrics library. Check your connection and search again.'; } };
    const typed = () => { const q = b.querySelector('#lq').value.trim(); if (q) run(async () => { const L = (await get(API + new URLSearchParams({ q }))).filter(x => !x.instrumental && (x.plainLyrics || x.syncedLyrics)); return dur ? L.sort((x, y) => Math.abs(x.duration - dur) - Math.abs(y.duration - dur)) : L; }); };
    run(async () => { const L = await findLyrics(s.vt || s.title + ' - ' + (s.artist || ''), s.ch || '', dur); if (!L.length) throw 0; return L; }).then(() => { if (!b.querySelector('#lr').innerHTML && b.isConnected) typed(); });
    b.querySelector('#lg').onclick = typed; b.querySelector('#lq').onkeydown = e => { if (e.key === 'Enter') typed(); }; b.querySelector('#lt').onclick = () => textSheet(s); const lv = b.querySelector('#lv'); if (lv) lv.onclick = () => videoWords(s);
  });
}
// move every saved time (words, chords, chart) by the same rule
function retime(s, f) {
  const o = s.off || 0, g = t => +Math.max(0, f(t)).toFixed(2);
  s.lyr = s.lyr.map(l => l.t == null ? l : { ...l, t: g(l.t + o), ...(l.e != null && { e: g(l.e + o) }), ...(l.w && { w: l.w.map(w => [w[0], g(w[1] + o)]) }) }); s.off = 0;
  s.det = s.det.map(d => ({ ...d, t: g(d.t) })); s.chart.forEach(l => { if (l.t != null) l.t = g(l.t); });
}
function videoSheet() {
  const s = song(); if (!s) return;
  sheet(s.vid ? 'Change video' : 'Add a video', `<label for="nv">New YouTube link</label><input type="url" id="nv" inputmode="url" autocomplete="off" placeholder="https://youtu.be/…"><p id="ns">Set lists that use this song keep it either way.</p><div class="menu">${s.chart.length ? '<button data-w="keep">Change the video only<small>Keeps your lyrics, chords, edits and key</small></button>' : ''}<button data-w="new">Load new lyrics too<small>Finds lyrics for the new video. Chords are cleared, so detect them again.</small></button></div>`, b => {
    const u = b.querySelector('#nv'), st = b.querySelector('#ns'), btn = [...b.querySelectorAll('[data-w]')]; u.focus();
    btn.forEach(x => x.onclick = async () => {
      const vid = vidOf(u.value); if (!vid) { st.textContent = 'That does not look like a YouTube video link. Copy it from the Share button and try again.'; return; }
      if (vid === s.vid) { st.textContent = 'That is the video this song already uses.'; return; }
      const fresh = x.dataset.w === 'new', was = structuredClone(s), sets = Object.values(DB.sets).map(t => [t, structuredClone(t.items)]); btn.forEach(y => y.disabled = true); st.textContent = 'Reading the video title…';
      let rec = null, all = [], msg = '', info = {};
      try { info = await videoInfo(vid); } catch { } const title = info.title || '', ch = info.ch || '';
      if (fresh) { if (b.isConnected) st.textContent = 'Looking for lyrics…'; try { all = title ? await findLyrics(title, ch, info.dur) : []; rec = all[0]; } catch { } }
      if (!b.isConnected || song() !== s) return; // closed while loading: change nothing
      s.vlen = 0; s.fv = 0; s.vid = vid; s.vt = title; s.ch = ch;
      if (rec || (fresh && info.words)) {
        s.lid = 0; s.det = []; s.key = ''; s.shift = 0; s.moved = false; s.by = false; useLyrics(s, rec, all, info.words); s.hit = rec?.hit;
        sets.forEach(([t]) => { let hit = 0; t.items.forEach(i => { if (i.id === s.id) { i.shift = 0; hit = 1; } }); if (hit) saveSet(t); }); msg = 'New video and lyrics loaded.';
      } else { if (s.chart.some(l => l.t != null)) s.moved = true; msg = fresh ? (s.chart.length ? 'Video changed. No lyrics found for it, so your chart was kept.' : 'Video changed. No lyrics found for it.') : 'Video changed. If lines light up early or late, use “Tap in the timing”.'; }
      P.video = true; savePrefs(); saveSong(s); editing = false; shut(); draw();
      toast(msg, 'Undo', () => { DB.songs[s.id] = was; saveSong(was); sets.forEach(([t, i]) => { t.items = i; saveSet(t); }); draw(); });
    });
  });
}
function textSheet(s, isNew) {
  sheet(isNew ? 'Paste a chart' : 'Edit as text', `<label for="tt">Title</label><input type="text" id="tt" value="${esc(s.title)}"><label for="ta">Artist</label><input type="text" id="ta" value="${esc(s.artist)}">${isNew ? `<label for="tu">YouTube link (optional)</label><input type="url" id="tu" value="${s.vid ? 'https://youtu.be/' + esc(s.vid) : ''}">` : ''}<label for="tx">Chart</label><p>Put chords on the line above the words, or inside them like [G]this. Name sections like [Verse 1].</p><textarea id="tx" autocapitalize="off" autocorrect="off" spellcheck="false">${esc(Music.write(s.chart))}</textarea><p></p><button class="fill" id="tk">Save chart</button>`, b => {
    b.querySelector('#tk').onclick = () => {
      const r = Music.parse(b.querySelector('#tx').value), old = s.chart.filter(l => l.t != null); let j = 0;
      r.lines.forEach(l => { if (l.x == null) return; for (let k = j; k < Math.min(old.length, j + 6); k++) if (old[k].x === l.x) { l.t = old[k].t; j = k + 1; break; } });
      s.chart = r.lines; s.hand = true; s.title = b.querySelector('#tt').value.trim() || r.meta.title || 'Untitled song'; s.artist = b.querySelector('#ta').value.trim() || r.meta.artist || '';
      if (isNew) s.vid = vidOf(b.querySelector('#tu').value) || '';
      const c = Music.allChords(s.chart); if (c.length && (!s.key || !s.det.length)) s.key = r.meta.key && Music.isChord(r.meta.key) ? r.meta.key : Music.guessKey(c);
      DB.songs[s.id] = s; saveSong(s); shut(); isNew ? go({ v: 'song', id: s.id }) : draw();
    };
  });
}

// ---------- the chart
function lineHtml(l, sh, key) {
  const nm = c => esc(Music.show(c, sh, key, P.simple));
  if (l.gap) return '<div class="gap"></div>';
  const cs = (l.c || []).slice().sort((a, b) => a[0] - b[0]);
  if (!l.x) return cs.length ? `<div class="only">${cs.map((c, i) => `<b data-p="${c[0]}">${nm(c[1])}</b>`).join('')}</div>` : '';
  let h = '', any = cs.length;
  const words = [...l.x.matchAll(/\S+\s*|^\s+/g)].map(m => [m.index, m[0]]);
  // a chord may hang over the following words when nothing else sits there
  const over = (a, mine) => { const n = mine.filter(c => c[0] === a).map(c => nm(c[1])).join(' ').length, nx = cs.find(c => c[0] > a); return n && (nx ? nx[0] : l.x.length) - a > n * 1.25 + 1; };
  words.forEach(([p, w], i) => {
    const end = p + w.length, last = i === words.length - 1, mine = cs.filter(c => c[0] >= p && (c[0] < end));
    const cut = [...new Set([p, ...mine.map(c => c[0])])];
    h += `<span class="wd" data-p="${p}">` + cut.map((a, k) => `<span class="sg${over(a, mine) ? ' o' : ''}">${any ? `<b>${mine.filter(c => c[0] === a).map(c => nm(c[1])).join(' ')}</b>` : ''}${esc(l.x.slice(a, cut[k + 1] ?? end))}</span>`).join('') + '</span>';
    if (last) { const tail = cs.filter(c => c[0] >= end); if (tail.length) h += `<span class="wd" data-p="${l.x.length}"><span class="sg"><b> ${tail.map(c => nm(c[1])).join('  ')}</b>&nbsp;</span></span>`; }
  });
  return h;
}
const chartHtml = s => { const k = keyNow(s), sh = shift(), ly = P.mode === 'lyrics' && !editing; let skip = false; return s.chart.map((l, i) => { if (l.s != null) { const nx = s.chart.slice(i + 1), e = nx.findIndex(x => x.s != null), own = e < 0 ? nx : nx.slice(0, e); skip = ly && !own.some(x => x.x); return skip ? '' : `<h3>${esc(l.s)}</h3>`; } if (l.gap) return lineHtml(l); if (ly && !l.x) return ''; return `<div class="ln" data-i="${i}">${lineHtml(l, sh, k)}</div>`; }).join(''); };
const setShift = n => { n = ((n % 12) + 12) % 12; if (n > 6) n -= 12; const it = item(); if (it) { it.shift = n; saveSet(DB.sets[V.set]); } else { song().shift = n; saveSong(song()); } };
const keyBtns = s => (s.key.endsWith('m') ? Music.MKEYS : Music.KEYS).map(k => `<button data-k="${k}" aria-pressed="${Music.keyPc(k) === Music.keyPc(keyNow(s))}">${k}</button>`).join('');
const pickKey = k => setShift(Music.keyPc(k) - Music.keyPc(song().key));

function drawSong(keep) {
  const s = song(), top = keep ? app.querySelector('main')?.scrollTop : 0, chords = s.chart.some(l => l.c?.length), t = V.set && DB.sets[V.set];
  app.innerHTML = `<header><button class="rnd" data-a="back" aria-label="Back">${ic('back')}</button><h1>${esc(s.title)}</h1>${s.key ? `<button class="keybtn" data-a="key" aria-label="Change key, now ${esc(keyNow())}">${esc(keyNow())}</button>` : ''}${t ? `<button class="rnd wide" data-j="-1" aria-label="Previous song" ${V.i > 0 ? '' : 'disabled'}>${ic('back')}</button><button class="rnd wide" data-j="1" aria-label="Next song" ${t.items[V.i + 1] ? '' : 'disabled'}>${ic('next')}</button>` : ''}<span class="aa"><button data-a="sm" aria-label="Smaller text">A</button><button data-a="lg" aria-label="Larger text">A</button></span>${themeBtn('wide')}<button class="rnd" data-a="more" aria-label="Song options">${ic('more')}</button></header>
  <main>${editing ? `<div class="call"><b>Tap a word to change its chord</b><p>You are editing in ${esc(keyNow())}. Changes save as you go.</p><div class="row"><button class="fill" data-a="done">Done</button><button class="soft" data-a="text">Edit as text</button></div></div>` : `
  ${s.chart.length ? `<div class="opts"><div class="seg"><button data-m="chords" aria-pressed="${P.mode !== 'lyrics'}">Chords</button><button data-m="lyrics" aria-pressed="${P.mode === 'lyrics'}">Lyrics</button></div>${P.mode !== 'lyrics' && chords ? `<div class="seg"><button data-s="1" aria-pressed="${P.simple}">Simple</button><button data-s="" aria-pressed="${!P.simple}">Full</button></div>` : ''}${s.vid && !P.video && !cap ? `<button class="rnd" data-a="video" aria-label="Show video">${ic('film')}</button>` : ''}</div>` : ''}
  ${!s.chart.length ? `<div class="call"><b>No lyrics found for this video</b><p>Search by title and artist, or paste a chart.</p><div class="row"><button class="fill" data-a="lyrics">Search lyrics</button><button class="soft" data-a="text">Paste a chart</button></div></div>` : ''}
  ${doubt(s)}
  ${!chords && s.vid && P.mode !== 'lyrics' && !cap ? `<div class="call"><b>Chords not detected yet</b><p>Selah listens to the video at double speed to work out the chords.</p><button class="fill" data-a="detect">Detect chords</button></div>` : ''}`}
  <div id="chart" class="${P.cols === 2 ? 'c2' : ''} ${P.mode === 'lyrics' && !editing ? 'nochord' : ''} ${editing ? 'editing' : ''}">${chartHtml(s)}</div>
  ${s.artist ? `<p class="dim">${esc(s.artist)}</p>` : ''}${s.vid && s.chart.length && !editing ? `<p class="dim">${s.src === 'video' ? 'Lyrics: from this video' : s.lid ? `Lyrics: from the LRCLIB library, ${esc(s.lart || s.artist)}${s.ldur ? ', ' + mmss(s.ldur) + ' recording' : ''}` : ''}</p><button class="soft" data-a="lyrics">Wrong lyrics?</button>` : ''}${t && !editing ? `<div class="turn">${V.i > 0 ? `<button class="soft" data-j="-1">${ic('back')}<span>${esc(DB.songs[t.items[V.i - 1].id]?.title)}</span></button>` : '<i></i>'}${t.items[V.i + 1] ? `<button class="soft" data-j="1"><span>${esc(DB.songs[t.items[V.i + 1].id]?.title)}</span>${ic('next')}</button>` : ''}</div>` : ''}</main>`; under();
  document.documentElement.style.setProperty('--fs', P.fs + 'px');
  const m = app.querySelector('main'); if (keep) m.scrollTop = top;
  const on = (q, f) => app.querySelectorAll(q).forEach(b => b.onclick = () => f(b));
  const size = d => { P.fs = Math.min(72, Math.max(12, P.fs + d)); savePrefs(); document.documentElement.style.setProperty('--fs', P.fs + 'px'); toast('Text size ' + P.fs); };
  on('[data-a=back]', back); on('[data-a=sm]', () => size(-2)); on('[data-a=lg]', () => size(2)); on('[data-a=key]', keySheet); on('[data-a=more]', songMenu);
  on('[data-a=lyrics]', () => lyricsSheet(s)); on('[data-a=lyok]', () => { s.by = true; saveSong(s); drawSong(true); }); on('[data-a=text]', () => textSheet(s)); on('[data-a=detect]', detectSheet); on('[data-a=done]', () => { editing = false; drawSong(true); });
  on('[data-j]', b => jump(+b.dataset.j)); on('[data-a=video]', () => { P.video = true; savePrefs(); drawSong(true); }); on('[data-m]', b => { P.mode = b.dataset.m; savePrefs(); drawSong(true); }); on('[data-s]', b => { P.simple = !!b.dataset.s; savePrefs(); drawSong(true); });
  m.querySelector('#chart').onclick = e => { const ln = e.target.closest('.ln'); if (!ln) return; const l = s.chart[+ln.dataset.i]; if (editing) { const w = e.target.closest('[data-p]'); if (w) chordSheet(l, +w.dataset.p); } else if (l.t != null && YTp && ytReady && P.video && !cap && !tapping) { YTp.seekTo(l.t, true); YTp.playVideo(); } };
  m.onwheel = m.ontouchmove = () => { userScroll = Date.now(); };
  nowLine = -1; drawBar(); if (s.vid && (P.video || needsFit(s))) openVideo(s.vid);
}
const jump = d => { const t = DB.sets[V.set], i = V.i + d; if (t?.items[i]) go({ v: 'song', id: t.items[i].id, set: t.id, i }, true); };
function chordSheet(l, p) {
  const s = song(), k = keyNow(), sh = shift(), mi = k.endsWith('m'), r = Music.keyPc(k), at = l.c.filter(c => c[0] === p || (p < l.x.length && c[0] > p && c[0] < (l.x.indexOf(' ', p) < 0 ? l.x.length : l.x.indexOf(' ', p)))), cur = at.map(c => Music.show(c[1], sh, k, false)).join(' ');
  const deg = mi ? [[0, 'm'], [3, ''], [5, 'm'], [7, 'm'], [8, ''], [10, ''], [7, ''], [2, 'dim']] : [[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [9, 'm'], [0, '/3'], [7, '/7']];
  const opts = deg.map(([d, q]) => q === '/3' ? Music.spell(r, k) + '/' + Music.spell((r + 4) % 12, k, true) : q === '/7' ? Music.spell((r + 7) % 12, k) + '/' + Music.spell((r + 11) % 12, k, true) : Music.spell((r + d) % 12, k) + q);
  const word = l.x.slice(p).split(/\s/)[0];
  sheet(word ? `Chord on “${word}”` : 'Chord', `<div class="kgrid">${opts.map(o => `<button data-c="${o}" aria-pressed="${o === cur}">${o}</button>`).join('')}</div><label for="cc">Or type one</label><div class="row" style="flex-wrap:nowrap"><input type="text" id="cc" autocapitalize="characters" autocorrect="off" spellcheck="false" value="${esc(cur)}" placeholder="Am7, Gsus4, D/F#"><button class="fill" id="cs">Set</button></div><p id="ce"></p>${at.length ? '<button class="soft" id="cr">Remove chord</button>' : ''}`, b => {
    const set = n => { l.c = l.c.filter(c => !at.includes(c)); if (n) n.split(/\s+/).forEach((x, i) => l.c.push([l.x ? p : p + i * .1, Music.show(x, -sh, s.key || 'C', false)])); l.c.sort((a, b) => a[0] - b[0]); if (!l.x) l.c.forEach((c, i) => c[0] = i); if (!s.key && l.c.length) s.key = Music.guessKey(Music.allChords(s.chart)); s.hand = true; saveSong(s); shut(); drawSong(true); };
    b.querySelectorAll('[data-c]').forEach(x => x.onclick = () => set(x.dataset.c));
    const cc = b.querySelector('#cc'), ok = () => { const v = Music.clean(cc.value).replace(/^[a-g]/, c => c.toUpperCase()); if (v && v.split(/\s+/).every(Music.isChord)) set(v); else b.querySelector('#ce').textContent = 'Type a chord name such as G, Am7 or D/F#.'; };
    b.querySelector('#cs').onclick = ok; cc.onkeydown = e => { if (e.key === 'Enter') ok(); }; const cr = b.querySelector('#cr'); if (cr) cr.onclick = () => set('');
  });
}
function keySheet() {
  const s = song(), paint = b => { b.querySelector('#kg').innerHTML = keyBtns(s); b.querySelector('#kn').textContent = shift() ? `Up or down from the original key of ${s.key}. The video still plays in ${s.key}.` : `This is the key of the recording, ${s.key}.`; b.querySelectorAll('[data-k]').forEach(x => x.onclick = () => { pickKey(x.dataset.k); drawSong(true); paint(b); }); };
  sheet('Key', `<div class="row"><button class="soft" data-d="-1">Half step down</button><button class="soft" data-d="1">Half step up</button><button class="soft" data-d="0">Original</button></div><div class="kgrid" id="kg"></div><p id="kn"></p><button class="soft" id="kw">The detected key is wrong</button>`, b => { paint(b); b.querySelectorAll('[data-d]').forEach(x => x.onclick = () => { setShift(+x.dataset.d ? shift() + +x.dataset.d : 0); drawSong(true); paint(b); }); b.querySelector('#kw').onclick = () => { shut(); fixKey(); }; });
}
function fixKey() { const s = song(); sheet('What key is the recording in?', `<p>This changes the key name only. The chords stay as they are.</p><div class="kgrid">${[...Music.KEYS, ...Music.MKEYS].map(k => `<button data-f="${k}" aria-pressed="${k === s.key}">${k}</button>`).join('')}</div>`, b => b.querySelectorAll('[data-f]').forEach(x => x.onclick = () => { s.key = x.dataset.f; saveSong(s); shut(); drawSong(true); })); }
function songMenu() {
  const s = song(), T = Object.values(DB.sets);
  sheet(s.title, `<label for="fz">Text size <output id="fo">${P.fs}</output></label><input type="range" id="fz" min="12" max="72" value="${P.fs}">
  <div class="opts"><div class="seg"><button data-c="1" aria-pressed="${P.cols !== 2}">One column</button><button data-c="2" aria-pressed="${P.cols === 2}">Two</button></div><div class="seg"><button data-t="dark" aria-pressed="${P.theme === 'dark'}">Dark</button><button data-t="light" aria-pressed="${P.theme !== 'dark'}">Light</button></div></div>
  <div class="menu"><button role="switch" id="aw" aria-checked="${P.awake}">Keep screen on<small>While a song is open</small></button></div><div class="menu"><button data-m="edit">Edit chords</button><button data-m="text">Edit as text<small>Words, sections, title and artist</small></button><button data-m="toset">Add to a set list</button>${s.vid ? `<button data-m="detect">${s.det.length ? 'Detect chords again' : 'Detect chords'}</button>` : ''}<button data-m="lyrics">Find different lyrics</button><button data-m="video">${s.vid ? 'Change video' : 'Add a video'}<small>Keep this chart, or load new lyrics to match</small></button>${s.vid && s.lyr.length ? `<button data-m="tap">Tap in the timing<small>If lines light up early or late for this version, tap along once and Selah places the chords again</small></button>` : ''}${s.lyr.some(l => l.t != null) ? `<button data-m="nudge">Shift all lyrics earlier or later</button>` : ''}<button data-m="del" class="bad">Delete song</button></div>`, b => {
    b.querySelector('#fz').oninput = e => { P.fs = +e.target.value; b.querySelector('#fo').textContent = P.fs; document.documentElement.style.setProperty('--fs', P.fs + 'px'); savePrefs(); };
    b.querySelector('#aw').onclick = e => { P.awake = !P.awake; savePrefs(); e.currentTarget.setAttribute('aria-checked', P.awake); wake(); };
    const seg = (q, f) => b.querySelectorAll(q).forEach(x => x.onclick = () => { f(x); savePrefs(); b.querySelectorAll(q).forEach(y => y.setAttribute('aria-pressed', y === x)); drawSong(true); });
    seg('[data-c]', x => P.cols = +x.dataset.c); seg('[data-t]', x => { P.theme = x.dataset.t; theme(); });
    const M = {
      edit: () => { shut(); editing = true; drawSong(true); }, text: () => textSheet(s), lyrics: () => lyricsSheet(s), detect: detectSheet, video: videoSheet, nudge: nudgeSheet, tap: () => { shut(); s.moved ? startTap() : okRebuild(s, startTap); },
      toset: () => sheet('Add to a set list', `<div class="menu">${T.map(t => `<button data-id="${esc(t.id)}">${esc(t.name)}<small>${t.items.some(i => i.id === s.id) ? 'Already in this set' : t.items.length + ' songs'}</small></button>`).join('')}</div><p></p><button class="fill" id="ns">New set</button>`, d => { d.querySelectorAll('[data-id]').forEach(x => x.onclick = () => { const t = DB.sets[x.dataset.id]; if (!t.items.some(i => i.id === s.id)) { t.items.push({ id: s.id, shift: shift() }); saveSet(t); } shut(); toast('Added to ' + t.name); }); d.querySelector('#ns').onclick = () => newSet([s.id]); }),
      del: () => { const was = T.map(t => [t, t.items.slice()]); delete DB.songs[s.id]; put('song:' + s.id); T.forEach(t => { if (t.items.some(i => i.id === s.id)) { t.items = t.items.filter(i => i.id !== s.id); saveSet(t); } }); shut(); go({ v: 'home' }, true); toast('Song deleted', 'Undo', () => { DB.songs[s.id] = s; saveSong(s); was.forEach(([t, i]) => { t.items = i; saveSet(t); }); draw(); }); }
    };
    b.querySelectorAll('[data-m]').forEach(x => x.onclick = () => M[x.dataset.m]());
  });
}
function nudgeSheet() { const s = song(), ask = s.moved ? f => f() : f => okRebuild(s, f); let sum = s.moved ? 0 : s.off; ask(() => sheet('Shift lyrics timing', `<p>Later if lines light up before they are sung. Earlier if they light up after.</p><div class="row"><button class="soft" data-n="-2">2s earlier</button><button class="soft" data-n="-.5">½s earlier</button><button class="soft" data-n=".5">½s later</button><button class="soft" data-n="2">2s later</button></div><p id="no"></p>`, b => { const p = () => b.querySelector('#no').textContent = `Shifted ${Math.abs(sum)} seconds ${sum < 0 ? 'earlier' : 'later'}`; p(); b.querySelectorAll('[data-n]').forEach(x => x.onclick = () => { sum += +x.dataset.n; if (s.moved) { retime(s, t => t + +x.dataset.n); saveSong(s); } else { s.off += +x.dataset.n; rebuild(s); } drawSong(true); p(); }); })); }

// ---------- video dock
let YTp = null, ytReady = false, ytLoading = null, curVid = '', anchor = { t: 0, at: 0 }, nowLine = -1, userScroll = 0, tapping = null, cueing = '';
const ytApi = () => ytLoading ||= new Promise((ok, no) => { if (self.YT?.Player) return ok(); self.onYouTubeIframeAPIReady = ok; const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { ytLoading = null; no(); }; document.head.append(s); });
const vmsg = m => { const p = $('#vmsg'); p.hidden = !m; p.textContent = m || ''; };
const ERR = { 2: 'This YouTube link is not valid.', 100: 'This video was removed or is private.', 101: 'The owner of this video does not allow it to play outside YouTube.', 150: 'The owner of this video does not allow it to play outside YouTube.' };
async function openVideo(id) {
  if (curVid === id) return; curVid = id; vmsg('');
  try { await ytApi(); } catch { curVid = ''; vmsg('The video needs an internet connection. Your chart still works offline.'); return; }
  if (curVid !== id) return;
  if (!YTp) { YTp = new YT.Player('yt', { width: '100%', height: '100%', videoId: id, playerVars: { playsinline: 1, rel: 0 }, events: { onReady: () => { ytReady = true; if (curVid && curVid !== id) YTp.cueVideoById(curVid); }, onStateChange: onState, onError: e => { vmsg(ERR[e.data] || 'YouTube could not play this video.'); if (cap) stopListen(false); if (V.v === 'song' && P.video) toast('YouTube could not play this video.', 'Change video', videoSheet); } } }); }
  else if (ytReady) YTp.cueVideoById(id);
}
function shutVideo() { if (ytReady) try { YTp.pauseVideo(); } catch { } curVid = ''; }
const rate = () => { try { return YTp.getPlaybackRate?.() || 1; } catch { return 1; } };
const playing = () => ytReady && YTp.getPlayerState?.() === 1;
function mediaTime() { if (!ytReady) return 0; const t = YTp.getCurrentTime() || 0, n = performance.now(); const v = rate(), est = anchor.t + (n - anchor.at) / 1000 * v; if (!playing() || Math.abs(t - est) > .6 * v || t !== anchor.raw) { if (Math.abs(t - est) > .12 * v || !playing()) { anchor.t = t; anchor.at = n; } anchor.raw = t; } return playing() ? anchor.t + (performance.now() - anchor.at) / 1000 * v : t; }
function onState(e) { if (e.data === 0) { if (cap) stopListen(true); else if (tapping) endTap(); } drawBar(); }
function drawBar() {
  const b = $('#bar'), s = song(); if (V.v !== 'song' || !s) return; const probe = !P.video && !cap && !tapping && needsFit(s); dock.hidden = !s.vid || (!P.video && !cap && !tapping && !probe); dock.classList.toggle('probe', probe); const t = V.set && DB.sets[V.set];
  if (cap) { b.innerHTML = `<span id="live">–</span><span class="meter"><i></i></span><button class="fill" id="sp">Finish</button><span class="grow" id="lm" style="flex-basis:100%;white-space:normal">Listening. Let the song play through, or finish early.</span>`; b.querySelector('#sp').onclick = () => stopListen(true); return; }
  if (tapping) { const L = tapping.lines[tapping.i]; b.innerHTML = `<span class="grow" style="color:var(--ink);white-space:normal;flex-basis:100%">${L ? esc(L.x) : 'All lines timed'}</span><button class="fill" id="tp" style="flex:1;min-height:56px">Tap as this line starts</button><button class="soft" id="tu">Undo</button><button class="soft" id="te">Done</button>`; b.querySelector('#tp').onclick = () => { if (!L) return; if (!playing()) return toast('Play the video first, then tap as each line starts.'); L.t = Math.max(0, mediaTime() - .12); tapping.i++; if (tapping.i >= tapping.lines.length) endTap(); else drawBar(); }; b.querySelector('#tu').onclick = () => { if (tapping.i) { tapping.i--; YTp.seekTo(Math.max(0, tapping.lines[tapping.i].t - 4), true); drawBar(); } }; b.querySelector('#te').onclick = endTap; return; }
  const nx = t && t.items[V.i + 1], pv = t && V.i > 0;
  b.innerHTML = `<button id="bv">Hide video</button>${s.chart.some(l => l.t != null) ? `<button id="bf" aria-pressed="${P.follow}">${P.follow ? 'Following' : 'Follow song'}</button>` : ''}<span class="grow">${t ? `${V.i + 1} of ${t.items.length}${nx ? ', next: ' + esc(DB.songs[nx.id]?.title) : ''}` : ''}</span>${t ? `<button id="bp" aria-label="Previous song" ${pv ? '' : 'disabled'}>${ic('back')}</button><button id="bn" aria-label="Next song" ${nx ? '' : 'disabled'}>${ic('next')}</button>` : ''}`;
  b.querySelector('#bv').onclick = () => { P.video = false; savePrefs(); if (ytReady) YTp.pauseVideo(); drawSong(true); };
  const f = b.querySelector('#bf'); if (f) f.onclick = () => { P.follow = !P.follow; userScroll = 0; savePrefs(); drawBar(); };
  if (t) { b.querySelector('#bp').onclick = () => jump(-1); b.querySelector('#bn').onclick = () => jump(1); }
}
setInterval(() => {
  if (V.v !== 'song' || !song() || !ytReady || !playing()) return; const t = mediaTime();
  if (editing || (!P.follow && !cap)) return; const C = song().chart; let n = -1; C.forEach((l, i) => { if (l.t != null && l.t <= t + .15) n = i; });
  if (n === nowLine) return; nowLine = n; app.querySelectorAll('.now').forEach(e => e.classList.remove('now'));
  const el = app.querySelector(`.ln[data-i="${n}"]`); if (!el) return; el.classList.add('now');
  if (Date.now() - userScroll > 4000) { const m = app.querySelector('main'), r = el.getBoundingClientRect(), q = m.getBoundingClientRect(); m.scrollTo({ top: m.scrollTop + r.top - q.top - q.height * .3, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
}, 120);
async function startTap() { const s = song(); P.video = true; savePrefs(); await openVideo(s.vid); for (let i = 0; i < 60 && !ytReady; i++) await new Promise(r => setTimeout(r, 100)); if (!ytReady) return toast('The video did not load. Check your connection and try again.'); if (song() !== s) return; const lines = s.lyr.filter(l => l.x).map(l => ({ ...l })); tapping = { lines, i: 0 }; drawBar(); if (ytReady) { YTp.seekTo(0, true); YTp.playVideo(); } }
function endTap() {
  const s = song(), { lines, i } = tapping; tapping = null; if (ytReady) YTp.pauseVideo();
  if (i < 2) { drawBar(); return toast('Timing not changed.'); }
  const had = lines[i]?.t, gap = lines[i - 1].t; let j = 0; const had0 = s.lyr.filter(l => l.x);
  const d = had0[i - 1].t != null ? gap - (had0[i - 1].t + s.off) : null;
  if (s.moved && had0.every(l => l.t != null)) { // same chart on a new video: stretch the old timing onto the tapped lines
    const A = had0.slice(0, i).map(l => l.t + s.off), B = lines.slice(0, i).map(l => l.t);
    retime(s, t => { if (t <= A[0]) return Math.max(0, t + B[0] - A[0]); for (let k = 1; k < i; k++) if (t <= A[k]) return B[k - 1] + (t - A[k - 1]) / ((A[k] - A[k - 1]) || 1) * (B[k] - B[k - 1]); return t + B[i - 1] - A[i - 1]; });
    s.moved = false; saveSong(s); drawSong(true); return toast('Timing saved for the new video.');
  }
  s.lyr = s.lyr.map(l => { if (!l.x) return l; const k = j++, z = l.k != null ? { k: l.k } : {}; if (k < i) return { x: l.x, t: lines[k].t, ...z }; return l.t != null && d != null ? { x: l.x, t: l.t + s.off + d, ...z } : { x: l.x, t: gap + (k - i + 1) * 5, ...z }; }); s.off = 0; s.tapped = true; rebuild(s); drawSong(true); toast(s.det.length ? 'Timing saved and chords placed again.' : 'Timing saved.');
}

// ---------- listening
let cap = null;
function detectSheet() {
  const s = song(), tab = !!navigator.mediaDevices?.getDisplayMedia && !/iPhone|iPad|Android/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1);
  sheet('Detect chords', `<div class="seg"><button data-f="1" aria-pressed="${P.fast}">Fast</button><button data-f="" aria-pressed="${!P.fast}">Careful</button></div><p id="fd"></p><div class="menu">${tab ? '<button data-h="tab">Listen to this tab<small>Cleanest sound. When the browser asks, choose this tab and turn on tab audio.</small></button>' : ''}<button data-h="mic">Listen with the microphone<small>Volume up, headphones unplugged, somewhere quiet. Sound never leaves this device.</small></button></div><div class="menu"><button data-h="file">Use an audio file<small>Done in seconds and the most accurate, if you own the song as a file. It should start where the video starts.</small></button></div>`, b => {
    const say = () => b.querySelector('#fd').textContent = P.fast ? 'Plays at double speed and listens to repeated choruses once. Chords that change quickly can be missed.' : 'Plays the whole song at normal speed. Slower, but the most reliable way to listen.'; say();
    b.querySelectorAll('[data-f]').forEach(x => x.onclick = () => { P.fast = !!x.dataset.f; savePrefs(); b.querySelectorAll('[data-f]').forEach(y => y.setAttribute('aria-pressed', y === x)); say(); });
    b.querySelectorAll('[data-h]').forEach(x => x.onclick = () => { const h = x.dataset.h; if (h === 'file') { pickFile('audio/*,video/mp4,video/quicktime', f => okRebuild(s, () => fromFile(f))); return; } const go = () => { shut(); listen(h); }; s.hand ? okRebuild(s, go) : go(); });
  });
}
// Which parts of the song need hearing? A stanza with the same words as an earlier one is
// skipped and copied, except the last repeat, which often changes key.
function stanzas(s) { const o = []; let c = null; s.lyr.forEach(l => { if (!l.x) { c = null; return; } if (!c) o.push(c = { L: [] }); c.L.push({ x: l.x, t: l.t == null ? null : l.t + (s.off || 0) }); }); o.forEach(c => c.id = c.L.map(l => Music.norm(l.x)).join('|')); return o; }
function plan(s, dur) {
  const S = stanzas(s); if (S.length < 3 || s.moved || !s.ldur || !dur || Math.abs(s.ldur - dur) > 5 || S.some(c => c.L.some(l => l.t == null))) return null;
  const seen = {}, last = {}; S.forEach((c, i) => last[c.id] = i); const segs = []; let skipped = 0;
  S.forEach((c, i) => {
    c.a = c.L[0].t; c.b = S[i + 1] ? S[i + 1].L[0].t : dur;
    if (seen[c.id] != null && last[c.id] !== i) { c.from = seen[c.id]; skipped++; return; } if (seen[c.id] == null) seen[c.id] = i;
    const a = i ? Math.max(0, c.a - 2) : c.a < 32 ? 0 : c.a - 6, b = Math.min(c.b + .5, c.L[c.L.length - 1].t + 14, dur), p = segs[segs.length - 1];
    if (p && a - p.b < 4) p.b = Math.max(p.b, b); else segs.push({ a, b });
  });
  return skipped ? { segs, S } : null;
}
function copyRepeats(S, det) {
  const out = det.slice();
  S.filter(c => c.from != null).forEach(c => {
    const f = S[c.from], A = f.L.map(l => l.t), B = c.L.map(l => l.t), n = A.length;
    const warp = t => { if (t <= A[0]) return B[0]; for (let k = 1; k < n; k++) if (t <= A[k]) return B[k - 1] + (t - A[k - 1]) / ((A[k] - A[k - 1]) || 1) * (B[k] - B[k - 1]); return B[n - 1] + t - A[n - 1]; };
    let first = null; det.forEach(d => { if (d.t <= A[0]) first = d; });
    if (first) out.push({ t: B[0], n: first.n }); det.forEach(d => { if (d.t > A[0] && d.t < f.b) { const t = warp(d.t); if (t < c.b) out.push({ t: +t.toFixed(2), n: d.n }); } });
  });
  return out.sort((a, b) => a.t - b.t).filter((d, i, a) => !i || a[i - 1].n !== d.n);
}
async function listen(how) {
  const s = song(), fast = P.fast; let st, ctx; const AC = self.AudioContext || self.webkitAudioContext;
  try {
    ctx = new AC(); ctx.resume();
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch { }
    st = how === 'tab' ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { suppressLocalAudioPlayback: false }, preferCurrentTab: true, selfBrowserSurface: 'include' }) : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (!st.getAudioTracks().length) { st.getTracks().forEach(t => t.stop()); throw Error('noaudio'); }
    P.video = true; await openVideo(s.vid); for (let i = 0; i < 60 && !ytReady; i++) await new Promise(r => setTimeout(r, 100));
    if (!ytReady) { st.getTracks().forEach(t => t.stop()); throw Error('video'); }
    const src = ctx.createMediaStreamSource(new MediaStream(st.getAudioTracks())), url = URL.createObjectURL(new Blob(['registerProcessor("t",class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0}process(i){const c=i[0];if(c&&c[0]){for(let k=0;k<c[0].length;k++){let v=0;for(const h of c)v+=h[k];this.b[this.n++]=v/c.length;if(this.n===2048){this.port.postMessage(this.b);this.b=new Float32Array(2048);this.n=0}}}return true}})'], { type: 'text/javascript' }));
    await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
    const node = new AudioWorkletNode(ctx, 't'), mute = ctx.createGain(); mute.gain.value = 0; src.connect(node); node.connect(mute); mute.connect(ctx.destination);
    await ctx.resume();
    if (fast && s.lid && s.ldur == null) try { s.ldur = (await get('https://lrclib.net/api/get/' + +s.lid)).duration || 0; } catch { }
    const pl = fast ? plan(s, YTp.getDuration?.() || 0) : null, L = new Engine.Listener(ctx.sampleRate, 1, fast ? 3072 : 8192); cap = { how, st, ctx, L, fast, pl, k: 0, sought: performance.now(), last: null, quiet: 0, lag: how === 'mic' ? .12 : .06, live: 0 };
    node.port.onmessage = ({ data }) => heard(data);
    st.getTracks().forEach(t => t.onended = () => cap && stopListen(true));
    drawSong(true); YTp.unMute(); YTp.setVolume(100); if (fast) YTp.setPlaybackRate(2); YTp.seekTo(pl ? pl.segs[0].a : 0, true); YTp.playVideo();
  } catch (e) {
    ctx?.close().catch(() => { }); cap = null; sessionBack(); const m = e.name === 'NotAllowedError' ? (how === 'tab' ? 'Tab sound was not shared, so nothing was recorded.' : 'Selah needs the microphone to hear the song. Allow it for this site in Settings, then try again.') : e.message === 'noaudio' ? 'No sound was shared. Try again and turn on “tab audio”.' : e.message === 'video' ? 'The video did not load. Check your connection and try again.' : 'Listening could not start on this device. Try an audio file instead.'; toast(m); drawSong(true);
  }
}
const sessionBack = () => { try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch { } };
function left(now, v) { const S = cap.pl?.segs, d = YTp.getDuration?.() || 0, r = (S ? S.slice(cap.k).reduce((a, g, i) => a + g.b - (i ? g.a : Math.max(g.a, now)), 0) : d - now) / v; return r > 0 && d ? `Listening${v > 1 ? ' at double speed' : ''}, about ${r > 90 ? Math.round(r / 60) + ' minutes' : Math.max(5, Math.round(r / 5) * 5) + ' seconds'} left` : 'Listening'; }
function heard(x) {
  if (!cap) return; if (!playing()) { cap.last = null; const w = $('#lm'); if (w) w.textContent = 'Tap play on the video to start.'; return; }
  const v = rate(); if (cap.fast && v < 2 && performance.now() - (cap.asked || 0) > 1500) { cap.asked = performance.now(); YTp.setPlaybackRate(2); }
  const now = mediaTime(); if (!cap) return; cap.L.setSpeed(v); const t = now - cap.lag * v, step = x.length / cap.ctx.sampleRate * v, g = cap.pl?.segs[cap.k];
  if (g) {
    const settling = performance.now() - cap.sought < 2500;
    if (now < g.a - 1.5 || now > g.b + 3) { cap.last = null; if (!settling) { cap.sought = performance.now(); YTp.seekTo(g.a, true); } return; }
    if (now >= g.b) { const n = cap.pl.segs[++cap.k]; if (!n) return stopListen(true); cap.last = null; cap.sought = performance.now(); YTp.seekTo(n.a, true); return; }
  }
  if (cap.last == null || Math.abs(t - cap.last - step) > .35 * v) { cap.L.reset(); cap.last = t; } else cap.last += step + (t - cap.last - step) * .05;
  const n0 = cap.L.frames.length; cap.L.push(x, cap.last);
  let r = 0; for (const v of x) r += v * v; r = Math.sqrt(r / x.length); const mt = $('#bar .meter i'); if (mt) mt.style.width = Math.min(100, Math.max(3, 100 + 20 * Math.log10(r + 1e-6) * 1.6)) + '%';
  cap.quiet = r < 4e-4 ? cap.quiet + step : 0; const lm = $('#lm'); if (lm) lm.textContent = cap.quiet > 4 ? 'I can barely hear the song. Turn the volume up and unplug headphones.' : left(now, v);
  if (cap.L.frames.length > n0 && performance.now() - cap.live > 700) { cap.live = performance.now(); const c = Engine.detect(cap.L.frames.slice(-60)).chords.pop(), l = $('#live'); if (c && l) l.textContent = Music.show(c.n, 0, 'C', true); }
}
function stopListen(keep) {
  const c = cap; if (!c) return; cap = null; c.st.getTracks().forEach(t => { t.onended = null; t.stop(); }); c.ctx.close().catch(() => { }); sessionBack(); if (ytReady) { YTp.pauseVideo(); if (c.fast) YTp.setPlaybackRate(1); }
  if (keep) finish(song(), c.L.frames, c.pl); else if (V.v === 'song') drawBar();
}
function finish(s, frames, pl) {
  const parts = pl ? pl.segs.map(g => frames.filter(f => f.t >= g.a - 2 && f.t <= g.b + 1)).filter(f => f.length > 12) : [frames], r = parts.flatMap(f => Engine.detect(f).chords); if (r.length < 2) { drawSong(true); return toast('Not enough of the song was heard to find chords. Try again with the volume up.'); }
  const a = Math.min(...frames.map(f => f.t)), z = Math.max(...frames.map(f => f.t)), fresh = r.map(({ t, n }) => ({ t, n }));
  if (s.moved) { s.det = []; s.moved = false; }
  s.det = pl ? copyRepeats(pl.S, fresh.sort((a, b) => a.t - b.t)) : [...s.det.filter(d => d.t < a - .3), ...fresh, ...s.det.filter(d => d.t > z)]; rebuild(s); if (P.mode === 'lyrics') { P.mode = 'chords'; savePrefs(); } drawSong();
  toast(`Found ${new Set(r.map(c => c.n)).size} chords, key of ${s.key}. Fix any with Edit chords in the ⋯ menu.`);
}
function pickFile(accept, fn) { const p = $('#pick'); p.accept = accept; p.value = ''; p.onchange = () => p.files[0] && fn(p.files[0]); p.click(); }
async function fromFile(f) {
  const s = song(); sheet('Detecting chords', '<p id="fp">Opening the file…</p><div class="meter"><i></i></div>');
  try {
    const AC = self.AudioContext || self.webkitAudioContext, ctx = new AC(), a = await ctx.decodeAudioData(await f.arrayBuffer()); ctx.close();
    const n = a.length, y = new Float32Array(n); for (let c = 0; c < a.numberOfChannels; c++) { const d = a.getChannelData(c); for (let i = 0; i < n; i++) y[i] += d[i] / a.numberOfChannels; }
    const L = new Engine.Listener(a.sampleRate), B = 1 << 16;
    for (let i = 0; i < n; i += B) { const x = y.subarray(i, i + B); L.push(x, (i + x.length) / a.sampleRate); const m = $('#sheet .meter i'); if (!m) return; m.style.width = 100 * i / n + '%'; $('#fp').textContent = 'Listening to the file…'; await new Promise(r => setTimeout(r)); }
    s.det = []; shut(); finish(s, L.frames);
  } catch { shut(); toast('That file could not be opened as audio. Try an MP3, M4A or WAV.'); }
}

// ---------- backup and sharing
async function exportFile(set) {
  const songs = set ? set.items.map(i => DB.songs[i.id]) : Object.values(DB.songs), data = { app: 'selah', v: 1, songs, sets: set ? [set] : Object.values(DB.sets) };
  const name = (set ? set.name.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'set' : 'Selah backup') + '.json', file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  try { if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], title: name }); } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function importFile(f) {
  try {
    const d = JSON.parse(await f.text()); if (d.app !== 'selah' || !Array.isArray(d.songs)) throw 0; const map = {}; let n = 0;
    const okId = x => /^[a-z0-9]{6,20}$/.test(x), okVid = x => /^[\w-]{11}$/.test(x) ? x : '';
    for (const s of d.songs) { if (!okId(s.id) || !Array.isArray(s.chart)) continue; const same = DB.songs[s.id] || (s.vid && Object.values(DB.songs).find(x => x.vid === s.vid)); if (same) { map[s.id] = same.id; continue; } s.vid = okVid(s.vid || ''); if (!(Music.KEYS.includes(s.key) || Music.MKEYS.includes(s.key))) s.key = s.key && Music.isChord(s.key) ? Music.keyAt(s.key, 0) : ''; s.lyr ||= []; s.det ||= []; DB.songs[s.id] = s; saveSong(s); map[s.id] = s.id; n++; }
    for (const t of d.sets || []) { if (!okId(t.id) || !Array.isArray(t.items)) continue; if (DB.sets[t.id]) t.id = uid(); t.items = t.items.map(i => ({ id: map[i.id], shift: +i.shift || 0 })).filter(i => i.id); DB.sets[t.id] = t; saveSet(t); }
    shut(); draw(); toast(`Added ${n} new ${n === 1 ? 'song' : 'songs'} and ${(d.sets || []).length} ${(d.sets || []).length === 1 ? 'set' : 'sets'}.`);
  } catch { toast('That is not a Selah file.'); }
}
function settings() {
  sheet('Settings', `<div class="opts"><div class="seg"><button data-t="dark" aria-pressed="${P.theme === 'dark'}">Dark</button><button data-t="light" aria-pressed="${P.theme !== 'dark'}">Light</button></div></div><div class="menu"><button id="ex">Back up everything<small>Saves your songs and sets to a file</small></button><button id="im">Open a Selah file<small>A backup, or a set someone shared with you</small></button></div><label for="yk">YouTube key (optional)</label><p>With a free Google key, Selah reads lyrics from a video’s own description before it looks anywhere else.</p><input type="text" id="yk" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Paste your key" value="${esc(P.ytkey || '')}"><p id="ys"></p><p>Songs are saved on this device only. Other lyrics come from LRCLIB, a free community library. Your church's song license, such as CCLI, still applies to using them in a service.</p><p>Version ${VERSION}</p>`, b => {
    b.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { P.theme = x.dataset.t; theme(); savePrefs(); b.querySelectorAll('[data-t]').forEach(y => y.setAttribute('aria-pressed', y === x)); });
    b.querySelector('#yk').onchange = async e => { P.ytkey = e.target.value.trim(); savePrefs(); const st = b.querySelector('#ys'); if (!P.ytkey) { st.textContent = 'Key removed.'; return; } st.textContent = 'Checking…'; try { const j = await get('https://www.googleapis.com/youtube/v3/videos?' + new URLSearchParams({ part: 'id', id: 'BA-Wi4fdcVE', key: P.ytkey })); st.textContent = j.items ? 'Your key works.' : 'Google answered, but not as expected.'; Object.values(DB.songs).forEach(s => { if (s.src !== 'video' && s.fv) { s.fv = 0; saveSong(s); } }); } catch (x) { st.textContent = /^4/.test(x.message) ? 'Google did not accept this key. Check that YouTube Data API v3 is turned on for it.' : 'Could not reach Google. Check your connection.'; } };
    b.querySelector('#ex').onclick = () => exportFile(); b.querySelector('#im').onclick = () => pickFile('.json,application/json', importFile);
  });
}

let lock = null, asking = false;
async function wake() {
  const want = V.v === 'song' && P.awake && document.visibilityState === 'visible';
  if (!want) { const l = lock; lock = null; l?.release().catch(() => { }); return; }
  if (asking || (lock && !lock.released) || !navigator.wakeLock) return; asking = true;
  try { lock = await navigator.wakeLock.request('screen'); } catch { lock = null; } asking = false;
  if (lock && (V.v !== 'song' || !P.awake)) wake();
}
// iOS can drop the request, for example after a call or a fold: ask again
setInterval(wake, 5000); addEventListener('pointerdown', wake, true); addEventListener('focus', wake); addEventListener('resize', wake);
addEventListener('visibilitychange', wake);
addEventListener('keydown', e => { if (V.v !== 'song' || !$('#sheet').hidden || /INPUT|TEXTAREA/.test(e.target.tagName)) return; const m = app.querySelector('main'); if (e.key === 'PageDown' || e.key === 'ArrowDown') { m.scrollBy({ top: m.clientHeight * .7 }); e.preventDefault(); } if (e.key === 'PageUp' || e.key === 'ArrowUp') { m.scrollBy({ top: -m.clientHeight * .7 }); e.preventDefault(); } });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
load().then(() => { theme(); V = history.state || V; history.replaceState(V, ''); draw(); });
