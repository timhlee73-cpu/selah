'use strict';
const $ = s => document.querySelector(s), app = $('#app'), dock = $('#dock');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const I = { back: 'M15 5l-7 7 7 7', more: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', x: 'M6 6l12 12M18 6L6 18', next: 'M9 5l7 7-7 7' };
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;

// ---------- storage: everything stays on this device
const DB = { songs: {}, sets: {}, prefs: { fs: 20, mode: 'chords', simple: false, cols: 1, theme: 'dark', video: true, follow: true, tab: 'songs' } };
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
let onClose = null, lastFocus = null;
function sheet(title, html, bind) { $('#toast').classList.remove('on'); lastFocus = document.activeElement; const s = $('#sheet'); s.innerHTML = `<div role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="hd"><h2>${esc(title)}</h2><button data-x aria-label="Close">${ic('x')}</button></div>${html}</div>`; s.hidden = false; s.querySelector('[data-x]').onclick = shut; bind?.(s.firstChild); }
function shut() { $('#sheet').hidden = true; $('#sheet').innerHTML = ''; const f = onClose; onClose = null; f?.(); lastFocus?.isConnected && lastFocus.focus(); }
$('#sheet').onclick = e => { if (e.target.id === 'sheet' && !e.target.querySelector('textarea')) shut(); };
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden) shut(); });
const theme = () => { document.documentElement.dataset.theme = P.theme; $('meta[name=theme-color]').content = P.theme === 'dark' ? '#101113' : '#ffffff'; };

// ---------- where we are
let V = { v: 'home' }; // {v:'song',id,set?,i?} | {v:'set',id}
let editing = false;
const song = () => DB.songs[V.id];
const item = () => V.set ? DB.sets[V.set]?.items[V.i] : null;
const shift = () => (item() || song()).shift || 0;
const keyNow = (s = song(), sh = shift()) => Music.keyAt(s.key || 'C', sh);
function go(v, replace) { if (cap) stopListen(false); if (tapping) tapping = null; editing = false; if (V.id !== v.id || v.v !== 'song') shutVideo(); V = v; if (replace) history.replaceState(v, ''); else history.pushState(v, ''); draw(); }
addEventListener('popstate', e => { if (cap) stopListen(false); tapping = null; editing = false; if (!$('#sheet').hidden) shut(); shutVideo(); V = e.state || { v: 'home' }; draw(); });
const back = () => history.length > 1 && V.v !== 'home' ? history.back() : go({ v: 'home' }, true);

function draw() {
  if (V.v === 'song' && !song() || V.v === 'set' && !DB.sets[V.id]) V = { v: 'home' };
  dock.hidden = V.v !== 'song' || !song().vid;
  ({ home: drawHome, set: drawSet, song: drawSong })[V.v]();
  wake();
}
const thumb = s => s.vid ? `<img alt="" loading="lazy" src="https://i.ytimg.com/vi/${esc(s.vid)}/mqdefault.jpg" onerror="this.outerHTML='<span class=ph></span>'">` : '<span class="ph"></span>';
const songRow = (s, sh, extra = '') => `<button class="go" data-go="${esc(s.id)}">${thumb(s)}<span><b>${esc(s.title)}</b><small>${esc(s.artist || '')}</small></span></button>${extra || (s.key ? `<span class="k">${esc(Music.keyAt(s.key, sh))}</span>` : '')}`;

let query = '';
function drawHome() {
  const S = Object.values(DB.songs).sort((a, b) => a.title.localeCompare(b.title)), T = Object.values(DB.sets).sort((a, b) => b.at - a.at), songs = P.tab === 'songs';
  app.innerHTML = `<header><h1 class="big">Selah</h1><button data-a="settings" aria-label="Settings and backup">${ic('more')}</button><button class="fill" data-a="add">${songs ? 'Add song' : 'New set'}</button></header>
  <div class="tabs"><div class="seg"><button data-tab="songs" aria-pressed="${songs}">Songs</button><button data-tab="sets" aria-pressed="${!songs}">Set lists</button></div></div><main></main>`;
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
  app.querySelector('[data-a=settings]').onclick = settings;
}

function newSet(ids = []) {
  const d = new Date(); d.setDate(d.getDate() + (7 - d.getDay()) % 7);
  sheet('New set list', `<label for="sn">Name</label><input type="text" id="sn" value="${esc('Sunday, ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}"><p></p><button class="fill" id="sok">Create set</button>`, b => {
    b.querySelector('#sn').select(); b.querySelector('#sok').onclick = () => { const t = { id: uid(), name: b.querySelector('#sn').value.trim() || 'Untitled set', at: Date.now(), items: (Array.isArray(ids) ? ids : []).map(id => ({ id, shift: DB.songs[id].shift || 0 })) }; DB.sets[t.id] = t; saveSet(t); shut(); P.tab = 'sets'; savePrefs(); go({ v: 'set', id: t.id }); };
  });
}
function drawSet() {
  const t = DB.sets[V.id]; t.items = t.items.filter(i => DB.songs[i.id]);
  app.innerHTML = `<header><button data-a="back" aria-label="Back">${ic('back')}</button><h1>${esc(t.name)}</h1><button data-a="more" aria-label="Set options">${ic('more')}</button><button class="fill" data-a="add">Add songs</button></header><main>${t.items.length ? `<ul class="list" style="grid-template-columns:minmax(0,720px)">${t.items.map((it, i) => `<li>${songRow(DB.songs[it.id], it.shift, `<span class="k">${DB.songs[it.id].key ? esc(Music.keyAt(DB.songs[it.id].key, it.shift)) : ''}</span><button data-up="${i}" aria-label="Move up" ${i ? '' : 'disabled'}>${ic('up')}</button><button data-dn="${i}" aria-label="Move down" ${i < t.items.length - 1 ? '' : 'disabled'}>${ic('down')}</button><button data-rm="${i}" aria-label="Remove from set">${ic('x')}</button>`)}</li>`).join('')}</ul>` : `<div class="empty"><h2>No songs in this set yet</h2><p>Songs keep their own key inside each set, so changing one here leaves your library alone.</p><button class="fill" data-a="add">Add songs</button></div>`}</main>`;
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
  return { title, names: names.filter(Boolean), alt: p[1] };
}
const get = async (u, ms = 12000) => { const c = new AbortController(), k = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { signal: c.signal, headers: u.includes('lrclib') ? { 'Lrclib-Client': 'Selah v1 (github.com/timhlee73-cpu/selah)' } : {} }); if (!r.ok) throw Error(r.status); return await r.json(); } finally { clearTimeout(k); } };
const API = 'https://lrclib.net/api/search?';
async function findLyrics(vt, channel, dur) {
  const g = splitTitle(vt), qs = [], seen = new Map(), N = Music.norm;
  const add = o => { const s = new URLSearchParams(o).toString(); if (!qs.includes(s)) qs.push(s); };
  g.names.forEach(a => add({ track_name: g.title, artist_name: a }));
  if (g.alt) add({ track_name: g.alt, artist_name: g.title });
  if (channel) add({ q: g.title + ' ' + channel });
  add({ track_name: g.title });
  let fails = 0;
  for (const q of qs.slice(0, 5)) { try { (await get(API + q)).forEach(r => { if (!r.instrumental && (r.plainLyrics || r.syncedLyrics)) seen.set(r.id, r); }); } catch { fails++; } if (seen.size >= 8) break; await new Promise(r => setTimeout(r, 200)); }
  if (!seen.size && fails) throw Error('net');
  return rank([...seen.values()], vt + ' ' + channel, g.title, dur);
}
function rank(list, ctx, title, dur) {
  const N = Music.norm, C = ' ' + N(ctx) + ' ', T = N(title);
  const sc = r => { const n = N(r.trackName || r.name || ''), a = N(r.artistName || ''); let s = n === T ? 4 : C.includes(' ' + n + ' ') ? 2.5 : 0; s += a.split(/ (?:and|feat|with) |,/).some(x => x && C.includes(' ' + x.trim() + ' ')) ? 3 : 0; s += r.syncedLyrics ? 1.5 : 0; s += r.hasWordSync ? .6 : 0; if (dur && r.duration) s += Math.max(-1.5, 2.2 - Math.abs(r.duration - dur) / 6); return s; };
  return list.map(r => [sc(r), r]).sort((a, b) => b[0] - a[0]).filter(x => x[0] > 1).map(x => x[1]);
}
function addSheet() {
  sheet('Add a song', `<label for="url">YouTube link</label><input type="url" id="url" inputmode="url" autocomplete="off" placeholder="https://youtu.be/…"><p id="st">In the YouTube app, tap Share, then Copy link.</p><div class="row"><button class="fill" id="ok">Add song</button><button class="soft" id="pt">Paste a chart instead</button></div>`, b => {
    const u = b.querySelector('#url'), st = b.querySelector('#st'), ok = b.querySelector('#ok'); u.focus();
    const run = async () => {
      const vid = vidOf(u.value); if (!vid) { st.textContent = 'That does not look like a YouTube video link. Copy it from the Share button and try again.'; return; }
      const dup = Object.values(DB.songs).find(s => s.vid === vid); if (dup) { shut(); go({ v: 'song', id: dup.id }); toast('That song is already in your library.'); return; }
      ok.disabled = true; st.textContent = 'Reading the video title…';
      let title = '', ch = ''; try { const o = await get('https://noembed.com/embed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + vid)); title = o.title || ''; ch = o.author_name || ''; } catch { }
      const g = splitTitle(title), s = { id: uid(), vid, vt: title, ch, title: g.title || 'Untitled song', artist: g.names[0] || ch, key: '', shift: 0, lyr: [], det: [], off: 0, chart: [], at: Date.now() };
      if (title) { st.textContent = 'Looking for lyrics…'; try { const r = await findLyrics(title, ch, 0); if (r[0]) useLyrics(s, r[0]); } catch { toast('Could not reach the lyrics library. You can search again from the song.'); } }
      DB.songs[s.id] = s; saveSong(s); shut(); go({ v: 'song', id: s.id });
    };
    ok.onclick = run; u.onkeydown = e => { if (e.key === 'Enter') run(); };
    b.querySelector('#pt').onclick = () => { const s = { id: uid(), vid: vidOf(u.value) || '', title: '', artist: '', key: '', shift: 0, lyr: [], det: [], off: 0, chart: [], at: Date.now() }; shut(); textSheet(s, true); };
  });
}
function useLyrics(s, r) { s.lyr = Music.timed(r); s.lid = r.id; s.title = r.trackName || r.name || s.title; s.artist = r.artistName || s.artist; s.off = 0; rebuild(s); }
function rebuild(s) { s.chart = Music.build(s.lyr, s.det, s.off); s.hand = false; if (s.det.length) { s.key = Music.guessKey(s.det.map((d, i) => [d.n, (s.det[i + 1]?.t ?? d.t + 3) - d.t])); } saveSong(s); }
const okRebuild = (s, f) => { if (!s.hand) return f(); sheet('Replace your edits?', `<p>You changed this chart by hand. Continuing rebuilds it and those edits are lost.</p><div class="row"><button class="fill" id="y">Rebuild chart</button><button class="soft" id="n">Keep my edits</button></div>`, b => { b.querySelector('#y').onclick = () => { shut(); f(); }; b.querySelector('#n').onclick = shut; }); };

function lyricsSheet(s) {
  sheet('Find lyrics', `<label for="lq">Song title and artist</label><input type="text" id="lq" value="${esc(s.title + ' ' + (s.artist || ''))}"><p id="ls"></p><button class="fill" id="lg">Search</button><div class="menu" id="lr"></div>`, b => {
    const run = async () => {
      const st = b.querySelector('#ls'), q = b.querySelector('#lq').value.trim(); if (!q) return; st.textContent = 'Searching…'; const dur = YTp?.getDuration?.() || 0;
      try {
        const r = (await get(API + new URLSearchParams({ q }))).filter(x => !x.instrumental && (x.plainLyrics || x.syncedLyrics)); st.textContent = r.length ? 'Pick the version closest to your video. Timed versions let Selah place chords over the words.' : 'No lyrics found. Try only the title, or paste them with Edit as text.';
        b.querySelector('#lr').innerHTML = r.map((x, i) => `<button data-i="${i}">${esc(x.trackName || x.name)}<small>${esc(x.artistName)}, ${Math.floor(x.duration / 60)}:${String(Math.round(x.duration % 60)).padStart(2, '0')}${x.syncedLyrics ? ', timed' : ', not timed'}${dur ? `, video is ${Math.floor(dur / 60)}:${String(Math.round(dur % 60)).padStart(2, '0')}` : ''}</small></button>`).join('');
        b.querySelectorAll('[data-i]').forEach(e => e.onclick = () => okRebuild(s, () => { useLyrics(s, r[+e.dataset.i]); shut(); draw(); }));
      } catch { st.textContent = 'Could not reach the lyrics library. Check your connection and search again.'; }
    };
    b.querySelector('#lg').onclick = run; b.querySelector('#lq').onkeydown = e => { if (e.key === 'Enter') run(); };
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
  app.innerHTML = `<header><button data-a="back" aria-label="Back">${ic('back')}</button><h1>${esc(s.title)}</h1>${s.key ? `<button class="keybtn" data-a="key" aria-label="Change key, now ${esc(keyNow())}">${esc(keyNow())}</button>` : ''}<button data-a="sm" aria-label="Smaller text" style="font-size:15px;font-weight:700">A−</button><button data-a="lg" aria-label="Larger text" style="font-size:20px;font-weight:700">A+</button><button data-a="more" aria-label="Song options">${ic('more')}</button></header>
  <main>${editing ? `<div class="call"><b>Tap a word to change its chord</b><p>You are editing in ${esc(keyNow())}. Changes save as you go.</p><div class="row"><button class="fill" data-a="done">Done</button><button class="soft" data-a="text">Edit as text</button></div></div>` : `
  ${s.key ? `<div class="keys">${keyBtns(s)}</div>` : ''}
  ${s.chart.length ? `<div class="opts"><div class="seg"><button data-m="chords" aria-pressed="${P.mode !== 'lyrics'}">Chords</button><button data-m="lyrics" aria-pressed="${P.mode === 'lyrics'}">Lyrics only</button></div>${P.mode !== 'lyrics' && chords ? `<div class="seg"><button data-s="1" aria-pressed="${P.simple}">Simple</button><button data-s="" aria-pressed="${!P.simple}">Full</button></div>` : ''}</div>` : ''}
  ${!s.chart.length ? `<div class="call"><b>No lyrics found for this video</b><p>Search by title and artist, or paste a chart.</p><div class="row"><button class="fill" data-a="lyrics">Search lyrics</button><button class="soft" data-a="text">Paste a chart</button></div></div>` : ''}
  ${!chords && s.vid && P.mode !== 'lyrics' && !cap ? `<div class="call"><b>Chords not detected yet</b><p>Selah plays the song once and listens to work out the chords.</p><button class="fill" data-a="detect">Detect chords</button></div>` : ''}`}
  <div id="chart" class="${P.cols === 2 ? 'c2' : ''} ${P.mode === 'lyrics' && !editing ? 'nochord' : ''} ${editing ? 'editing' : ''}">${chartHtml(s)}</div>
  ${s.artist ? `<p class="dim">${esc(s.artist)}</p>` : ''}</main>`;
  document.documentElement.style.setProperty('--fs', P.fs + 'px');
  const m = app.querySelector('main'); if (keep) m.scrollTop = top;
  const on = (q, f) => app.querySelectorAll(q).forEach(b => b.onclick = () => f(b));
  const size = d => { P.fs = Math.min(72, Math.max(12, P.fs + d)); savePrefs(); document.documentElement.style.setProperty('--fs', P.fs + 'px'); toast('Text size ' + P.fs); };
  on('[data-a=back]', back); on('[data-a=sm]', () => size(-2)); on('[data-a=lg]', () => size(2)); on('[data-a=key]', keySheet); on('[data-a=more]', songMenu);
  on('[data-a=lyrics]', () => lyricsSheet(s)); on('[data-a=text]', () => textSheet(s)); on('[data-a=detect]', detectSheet); on('[data-a=done]', () => { editing = false; drawSong(true); });
  on('[data-k]', b => { pickKey(b.dataset.k); drawSong(true); }); on('[data-m]', b => { P.mode = b.dataset.m; savePrefs(); drawSong(true); }); on('[data-s]', b => { P.simple = !!b.dataset.s; savePrefs(); drawSong(true); });
  const kr = m.querySelector('.keys'), kb = kr?.querySelector('[aria-pressed=true]'); if (kb) kr.scrollLeft = kb.offsetLeft - kr.clientWidth / 2 + 20;
  m.querySelector('#chart').onclick = e => { const ln = e.target.closest('.ln'); if (!ln) return; const l = s.chart[+ln.dataset.i]; if (editing) { const w = e.target.closest('[data-p]'); if (w) chordSheet(l, +w.dataset.p); } else if (l.t != null && YTp && ytReady && P.video && !cap && !tapping) { YTp.seekTo(l.t, true); YTp.playVideo(); } };
  m.onwheel = m.ontouchmove = () => { userScroll = Date.now(); };
  nowLine = -1; drawBar(); if (s.vid && P.video) openVideo(s.vid);
}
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
  <div class="menu"><button data-m="edit">Edit chords</button><button data-m="text">Edit as text<small>Words, sections, title and artist</small></button><button data-m="toset">Add to a set list</button>${s.vid ? `<button data-m="detect">${s.det.length ? 'Detect chords again' : 'Detect chords'}</button>` : ''}<button data-m="lyrics">Find different lyrics</button>${s.vid && s.lyr.length ? `<button data-m="tap">Tap in the timing<small>If lines light up early or late for this version, tap along once and Selah places the chords again</small></button>` : ''}${s.lyr.some(l => l.t != null) ? `<button data-m="nudge">Shift all lyrics earlier or later</button>` : ''}<button data-m="del" class="bad">Delete song</button></div>`, b => {
    b.querySelector('#fz').oninput = e => { P.fs = +e.target.value; b.querySelector('#fo').textContent = P.fs; document.documentElement.style.setProperty('--fs', P.fs + 'px'); savePrefs(); };
    const seg = (q, f) => b.querySelectorAll(q).forEach(x => x.onclick = () => { f(x); savePrefs(); b.querySelectorAll(q).forEach(y => y.setAttribute('aria-pressed', y === x)); drawSong(true); });
    seg('[data-c]', x => P.cols = +x.dataset.c); seg('[data-t]', x => { P.theme = x.dataset.t; theme(); });
    const M = {
      edit: () => { shut(); editing = true; drawSong(true); }, text: () => textSheet(s), lyrics: () => lyricsSheet(s), detect: detectSheet, nudge: nudgeSheet, tap: () => { shut(); okRebuild(s, startTap); },
      toset: () => sheet('Add to a set list', `<div class="menu">${T.map(t => `<button data-id="${esc(t.id)}">${esc(t.name)}<small>${t.items.some(i => i.id === s.id) ? 'Already in this set' : t.items.length + ' songs'}</small></button>`).join('')}</div><p></p><button class="fill" id="ns">New set</button>`, d => { d.querySelectorAll('[data-id]').forEach(x => x.onclick = () => { const t = DB.sets[x.dataset.id]; if (!t.items.some(i => i.id === s.id)) { t.items.push({ id: s.id, shift: shift() }); saveSet(t); } shut(); toast('Added to ' + t.name); }); d.querySelector('#ns').onclick = () => newSet([s.id]); }),
      del: () => { const was = T.map(t => [t, t.items.slice()]); delete DB.songs[s.id]; put('song:' + s.id); T.forEach(t => { if (t.items.some(i => i.id === s.id)) { t.items = t.items.filter(i => i.id !== s.id); saveSet(t); } }); shut(); go({ v: 'home' }, true); toast('Song deleted', 'Undo', () => { DB.songs[s.id] = s; saveSong(s); was.forEach(([t, i]) => { t.items = i; saveSet(t); }); draw(); }); }
    };
    b.querySelectorAll('[data-m]').forEach(x => x.onclick = () => M[x.dataset.m]());
  });
}
function nudgeSheet() { const s = song(); okRebuild(s, () => sheet('Shift lyrics timing', `<p>Later if lines light up before they are sung. Earlier if they light up after.</p><div class="row"><button class="soft" data-n="-2">2s earlier</button><button class="soft" data-n="-.5">½s earlier</button><button class="soft" data-n=".5">½s later</button><button class="soft" data-n="2">2s later</button></div><p id="no"></p>`, b => { const p = () => b.querySelector('#no').textContent = `Shifted ${Math.abs(s.off)} seconds ${s.off < 0 ? 'earlier' : 'later'}`; p(); b.querySelectorAll('[data-n]').forEach(x => x.onclick = () => { s.off += +x.dataset.n; rebuild(s); drawSong(true); p(); }); })); }

// ---------- video dock
let YTp = null, ytReady = false, ytLoading = null, curVid = '', anchor = { t: 0, at: 0 }, nowLine = -1, userScroll = 0, tapping = null, cueing = '';
const ytApi = () => ytLoading ||= new Promise((ok, no) => { if (self.YT?.Player) return ok(); self.onYouTubeIframeAPIReady = ok; const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { ytLoading = null; no(); }; document.head.append(s); });
const vmsg = m => { const p = $('#vmsg'); p.hidden = !m; p.textContent = m || ''; };
const ERR = { 2: 'This YouTube link is not valid.', 100: 'This video was removed or is private.', 101: 'The owner of this video does not allow it to play outside YouTube.', 150: 'The owner of this video does not allow it to play outside YouTube.' };
async function openVideo(id) {
  if (curVid === id) return; curVid = id; vmsg('');
  try { await ytApi(); } catch { curVid = ''; vmsg('The video needs an internet connection. Your chart still works offline.'); return; }
  if (curVid !== id) return;
  if (!YTp) { YTp = new YT.Player('yt', { width: '100%', height: '100%', videoId: id, playerVars: { playsinline: 1, rel: 0 }, events: { onReady: () => { ytReady = true; if (curVid && curVid !== id) YTp.cueVideoById(curVid); }, onStateChange: onState, onError: e => { vmsg(ERR[e.data] || 'YouTube could not play this video.'); if (cap) stopListen(false); } } }); }
  else if (ytReady) YTp.cueVideoById(id);
}
function shutVideo() { if (ytReady) try { YTp.pauseVideo(); } catch { } curVid = ''; }
const playing = () => ytReady && YTp.getPlayerState?.() === 1;
function mediaTime() { if (!ytReady) return 0; const t = YTp.getCurrentTime() || 0, n = performance.now(); const est = anchor.t + (n - anchor.at) / 1000; if (!playing() || Math.abs(t - est) > .6 || t !== anchor.raw) { if (Math.abs(t - est) > .12 || !playing()) { anchor.t = t; anchor.at = n; } anchor.raw = t; } return playing() ? anchor.t + (performance.now() - anchor.at) / 1000 : t; }
function onState(e) { if (e.data === 0) { if (cap) stopListen(true); else if (tapping) endTap(); } drawBar(); }
function drawBar() {
  const b = $('#bar'), s = song(); if (V.v !== 'song' || !s) return; dock.classList.toggle('novid', !P.video && !cap && !tapping); const t = V.set && DB.sets[V.set];
  if (cap) { b.innerHTML = `<span id="live">–</span><span class="meter"><i></i></span><button class="fill" id="sp">Finish</button><span class="grow" id="lm" style="flex-basis:100%;white-space:normal">Listening. Let the song play through, or finish early.</span>`; b.querySelector('#sp').onclick = () => stopListen(true); return; }
  if (tapping) { const L = tapping.lines[tapping.i]; b.innerHTML = `<span class="grow" style="color:var(--ink);white-space:normal;flex-basis:100%">${L ? esc(L.x) : 'All lines timed'}</span><button class="fill" id="tp" style="flex:1;min-height:56px">Tap as this line starts</button><button class="soft" id="tu">Undo</button><button class="soft" id="te">Done</button>`; b.querySelector('#tp').onclick = () => { if (!L) return; if (!playing()) return toast('Play the video first, then tap as each line starts.'); L.t = Math.max(0, mediaTime() - .12); tapping.i++; if (tapping.i >= tapping.lines.length) endTap(); else drawBar(); }; b.querySelector('#tu').onclick = () => { if (tapping.i) { tapping.i--; YTp.seekTo(Math.max(0, tapping.lines[tapping.i].t - 4), true); drawBar(); } }; b.querySelector('#te').onclick = endTap; return; }
  const nx = t && t.items[V.i + 1], pv = t && V.i > 0;
  b.innerHTML = `<button id="bv">${P.video ? 'Hide video' : 'Show video'}</button>${P.video && s.chart.some(l => l.t != null) ? `<button id="bf" aria-pressed="${P.follow}">${P.follow ? 'Following' : 'Follow song'}</button>` : ''}<span class="grow">${t ? `${V.i + 1} of ${t.items.length}${nx ? ', next: ' + esc(DB.songs[nx.id]?.title) : ''}` : ''}</span>${t ? `<button id="bp" aria-label="Previous song" ${pv ? '' : 'disabled'}>${ic('back')}</button><button id="bn" aria-label="Next song" ${nx ? '' : 'disabled'}>${ic('next')}</button>` : ''}`;
  b.querySelector('#bv').onclick = () => { P.video = !P.video; savePrefs(); if (P.video) openVideo(s.vid); else if (ytReady) YTp.pauseVideo(); drawBar(); };
  const f = b.querySelector('#bf'); if (f) f.onclick = () => { P.follow = !P.follow; userScroll = 0; savePrefs(); drawBar(); };
  const jump = d => { const i = V.i + d; go({ v: 'song', id: t.items[i].id, set: t.id, i }, true); };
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
  s.lyr = s.lyr.map(l => { if (!l.x) return l; const k = j++; if (k < i) return { x: l.x, t: lines[k].t }; return l.t != null && d != null ? { x: l.x, t: l.t + s.off + d } : { x: l.x, t: gap + (k - i + 1) * 5 }; }); s.off = 0; rebuild(s); drawSong(true); toast(s.det.length ? 'Timing saved and chords placed again.' : 'Timing saved.');
}

// ---------- listening
let cap = null;
function detectSheet() {
  const s = song(), tab = !!navigator.mediaDevices?.getDisplayMedia && !/iPhone|iPad|Android/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1);
  sheet('Detect chords', `<p>YouTube does not let apps read a video's sound directly, so Selah listens while it plays. Keep the volume up, unplug headphones and stay somewhere quiet. Playing the whole song gives the best chart.</p><div class="menu">${tab ? '<button data-h="tab">Listen to this tab<small>Cleanest sound. When the browser asks, choose this tab and turn on tab audio.</small></button>' : ''}<button data-h="mic">Listen with the microphone<small>The song plays from the start. Sound is analyzed on this device and never uploaded.</small></button><button data-h="file">Use an audio file<small>Fastest and most accurate, if you have the song as a file. It should start where the video starts.</small></button></div>`, b => b.querySelectorAll('[data-h]').forEach(x => x.onclick = () => { const h = x.dataset.h; if (h === 'file') { pickFile('audio/*,video/mp4,video/quicktime', f => okRebuild(s, () => fromFile(f))); return; } const go = () => { shut(); listen(h); }; s.hand ? okRebuild(s, go) : go(); }));
}
async function listen(how) {
  const s = song(); let st, ctx; const AC = self.AudioContext || self.webkitAudioContext;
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
    const L = new Engine.Listener(ctx.sampleRate); cap = { how, st, ctx, L, last: null, quiet: 0, lag: how === 'mic' ? .12 : .06, live: 0 };
    node.port.onmessage = ({ data }) => heard(data);
    st.getTracks().forEach(t => t.onended = () => cap && stopListen(true));
    drawSong(true); YTp.unMute(); YTp.setVolume(100); YTp.seekTo(0, true); YTp.playVideo();
  } catch (e) {
    ctx?.close().catch(() => { }); cap = null; sessionBack(); const m = e.name === 'NotAllowedError' ? (how === 'tab' ? 'Tab sound was not shared, so nothing was recorded.' : 'Selah needs the microphone to hear the song. Allow it for this site in Settings, then try again.') : e.message === 'noaudio' ? 'No sound was shared. Try again and turn on “tab audio”.' : e.message === 'video' ? 'The video did not load. Check your connection and try again.' : 'Listening could not start on this device. Try an audio file instead.'; toast(m); drawSong(true);
  }
}
const sessionBack = () => { try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch { } };
function heard(x) {
  if (!cap) return; if (!playing()) { cap.last = null; const w = $('#lm'); if (w) w.textContent = 'Tap play on the video to start.'; return; }
  const now = mediaTime(); if (!cap) return; const t = now - cap.lag, step = x.length / cap.ctx.sampleRate;
  if (cap.last == null || Math.abs(t - cap.last - step) > .35) { cap.L.reset(); cap.last = t; } else cap.last += step + (t - cap.last - step) * .05;
  const n0 = cap.L.frames.length; cap.L.push(x, cap.last);
  let r = 0; for (const v of x) r += v * v; r = Math.sqrt(r / x.length); const mt = $('#bar .meter i'); if (mt) mt.style.width = Math.min(100, Math.max(3, 100 + 20 * Math.log10(r + 1e-6) * 1.6)) + '%';
  cap.quiet = r < 4e-4 ? cap.quiet + step : 0; const lm = $('#lm'); if (lm) lm.textContent = cap.quiet > 4 ? 'I can barely hear the song. Turn the volume up and unplug headphones.' : 'Listening. Let the song play through, or finish early.';
  if (cap.L.frames.length > n0 && performance.now() - cap.live > 700) { cap.live = performance.now(); const c = Engine.detect(cap.L.frames.slice(-60)).chords.pop(), l = $('#live'); if (c && l) l.textContent = Music.show(c.n, 0, 'C', true); }
}
function stopListen(keep) {
  const c = cap; if (!c) return; cap = null; c.st.getTracks().forEach(t => { t.onended = null; t.stop(); }); c.ctx.close().catch(() => { }); sessionBack(); if (ytReady) YTp.pauseVideo();
  if (keep) finish(song(), c.L.frames); else if (V.v === 'song') drawBar();
}
function finish(s, frames) {
  const r = Engine.detect(frames).chords; if (r.length < 2) { drawSong(true); return toast('Not enough of the song was heard to find chords. Try again with the volume up.'); }
  const a = Math.min(...frames.map(f => f.t)), z = Math.max(...frames.map(f => f.t)), fresh = r.map(({ t, n }) => ({ t, n }));
  s.det = [...s.det.filter(d => d.t < a - .3), ...fresh, ...s.det.filter(d => d.t > z)]; rebuild(s); if (P.mode === 'lyrics') { P.mode = 'chords'; savePrefs(); } drawSong();
  toast(`Found ${new Set(r.map(c => c.n)).size} chords, key of ${s.key}. Tap ⋯ then Edit chords to fix any.`);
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
  sheet('Settings', `<div class="opts"><div class="seg"><button data-t="dark" aria-pressed="${P.theme === 'dark'}">Dark</button><button data-t="light" aria-pressed="${P.theme !== 'dark'}">Light</button></div></div><div class="menu"><button id="ex">Back up everything<small>Saves your songs and sets to a file</small></button><button id="im">Open a Selah file<small>A backup, or a set someone shared with you</small></button></div><p>Songs are saved on this device only. Lyrics come from LRCLIB, a free community library. Your church's song license, such as CCLI, still applies to using them in a service.</p>`, b => {
    b.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { P.theme = x.dataset.t; theme(); savePrefs(); b.querySelectorAll('[data-t]').forEach(y => y.setAttribute('aria-pressed', y === x)); });
    b.querySelector('#ex').onclick = () => exportFile(); b.querySelector('#im').onclick = () => pickFile('.json,application/json', importFile);
  });
}

let lock = null; async function wake() { try { if (V.v === 'song' && document.visibilityState === 'visible') { if (!lock || lock.released) lock = await navigator.wakeLock.request('screen'); } else { await lock?.release(); lock = null; } } catch { } }
addEventListener('visibilitychange', wake);
addEventListener('keydown', e => { if (V.v !== 'song' || !$('#sheet').hidden || /INPUT|TEXTAREA/.test(e.target.tagName)) return; const m = app.querySelector('main'); if (e.key === 'PageDown' || e.key === 'ArrowDown') { m.scrollBy({ top: m.clientHeight * .7 }); e.preventDefault(); } if (e.key === 'PageUp' || e.key === 'ArrowUp') { m.scrollBy({ top: -m.clientHeight * .7 }); e.preventDefault(); } });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
load().then(() => { theme(); V = history.state || V; history.replaceState(V, ''); draw(); });
