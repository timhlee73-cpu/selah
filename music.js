// Chord names, keys, transposing, and reading/writing charts. No DOM here.
const Music = (() => {
  const L = 'CDEFGAB', LP = [0, 2, 4, 5, 7, 9, 11];
  const KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const MKEYS = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];
  const pc = n => ((LP[L.indexOf(n[0])] + (n[1] === '#' ? 1 : n[1] === 'b' ? -1 : 0)) % 12 + 12) % 12;
  const RX = /^([A-G][#b]?)((?:maj|min|dim|aug|sus|add|omit|no|m|M|\+|-|°|ø|\d|\(|\)|#|b|,)*)(?:\/([A-G][#b]?))?$/;
  const clean = s => s.replace(/♯/g, '#').replace(/♭/g, 'b').trim();
  const isChord = s => RX.test(clean(s));

  // steps above the key note -> [letters up, accidental]
  const STEP = [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
  function spell(p, key, bass) {
    const minor = key.endsWith('m');
    let tonic = minor ? key.slice(0, -1) : key;
    if (minor) { // spell a minor key like its relative major
      const rp = (pc(tonic) + 3) % 12, li = (L.indexOf(tonic[0]) + 2) % 7;
      const a = ((rp - LP[li] + 18) % 12) - 6;
      tonic = L[li] + (a === 1 ? '#' : a === -1 ? 'b' : '');
    }
    const d = ((p - pc(tonic)) % 12 + 12) % 12;
    const up = d === 8 && (bass || minor) ? 4 : STEP[d][0];
    const li = (L.indexOf(tonic[0]) + up) % 7;
    const a = ((p - LP[li] + 18) % 12) - 6;
    if (Math.abs(a) > 1) return KEYS[p];
    return L[li] + (a === 1 ? '#' : a === -1 ? 'b' : '');
  }
  function show(name, shift, key, simple) {
    const m = RX.exec(clean(name)); if (!m) return name;
    let q = m[2], b = m[3];
    if (simple) { q = /^(m(?!aj)|min|-)/.test(q) ? 'm' : /^(dim|°|ø)/.test(q) ? 'dim' : /^(aug|\+)/.test(q) ? 'aug' : ''; b = null; }
    return spell((pc(m[1]) + shift + 12) % 12, key, false) + q + (b ? '/' + spell((pc(b) + shift + 12) % 12, key, true) : '');
  }
  const keyPc = k => pc(k.replace('m', ''));
  const keyAt = (key, shift) => (key.endsWith('m') ? MKEYS : KEYS)[((keyPc(key) + shift) % 12 + 12) % 12];

  // chords: [[name, weight]]
  function guessKey(ch) {
    if (!ch.length) return 'C';
    const w = {};
    ch.forEach(([n, d]) => { const m = RX.exec(clean(n)); if (m) { const k = pc(m[1]) + (/^(m(?!aj)|min|-)/.test(m[2]) ? 'm' : ''); w[k] = (w[k] || 0) + d; } });
    const tot = Object.values(w).reduce((a, b) => a + b, 0) || 1;
    const root = c => { const m = RX.exec(clean(c[0])); return m ? pc(m[1]) + (/^(m(?!aj)|min|-)/.test(m[2]) ? 'm' : '') : ''; };
    const first = root(ch[0]), last = root(ch[ch.length - 1]);
    let best = -1, key = 'C';
    for (let k = 0; k < 12; k++) {
      const g = (o, s, v) => (w[(k + o) % 12 + s] || 0) / tot * v;
      const dia = g(0, '', 1.25) + g(2, 'm', 1) + g(4, 'm', 1) + g(5, '', 1.1) + g(7, '', 1.1) + g(9, 'm', 1) + g(10, '', .25) + g(2, '', .2) + g(4, '', .2);
      const maj = dia + (first === k + '' ? .06 : 0) + (last === k + '' ? .08 : 0);
      const r = (k + 9) % 12 + 'm';
      const min = dia - .1 + g(9, 'm', .3) - g(0, '', .3) + (first === r ? .08 : 0) + (last === r ? .1 : 0) + g(4, '', .5);
      if (maj > best) { best = maj; key = KEYS[k]; }
      if (min > best) { best = min; key = MKEYS[(k + 9) % 12]; }
    }
    return key;
  }

  // ---- charts: [{s:'Verse 1'} | {x:'text', c:[[pos,'G']], t:seconds?}]
  const SEC = /^(verse|v|chorus|pre[- ]?chorus|post[- ]?chorus|bridge|intro|outro|ending|end|interlude|instrumental|inst|turnaround|tag|refrain|vamp|coda|solo|break|hook|전주|간주|후주|후렴|브릿지|엔딩|[1-9]절|절)\s*\d*\s*[a-d]?\s*(\(?x?\s*\d+x?\)?)?\s*:?$/i;
  const wide = c => /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60]/.test(c) ? 2 : 1;
  const toks = l => [...l.matchAll(/\S+/g)];
  const FILL = /^(\||\|\||-|–|x\d+|\d+x|\(x?\d+x?\)|N\.?C\.?|%|\/)$/i;
  function chordLine(l) {
    const t = toks(l); if (!t.length) return false;
    let n = 0;
    for (const m of t) { if (isChord(m[0].replace(/^[([|]+|[)\]|]+$/g, ''))) n++; else if (!FILL.test(m[0])) return false; }
    return n > 0;
  }
  function parse(text) {
    const src = text.replace(/\r/g, '').replace(/\t/g, '    ').split('\n'), out = [], meta = {};
    let pend = null;
    const flush = () => { if (pend) { out.push({ x: '', c: pend.map((p, i) => [i, p[1]]) }); pend = null; } };
    for (const raw of src) {
      const l = raw.replace(/\s+$/, ''), tr = l.trim();
      const dir = /^\{\s*([^:}]+)\s*:?\s*([^}]*)\}$/.exec(tr);
      if (dir) {
        const k = dir[1].toLowerCase(), v = dir[2].trim();
        if (/^(title|t)$/.test(k)) meta.title = v; else if (/^(artist|subtitle|st)$/.test(k)) meta.artist = v; else if (k === 'key') meta.key = v;
        else if (/^(comment|c)$/.test(k) && v) { flush(); out.push({ s: v }); }
        else if (/^(soc|start_of_chorus)$/.test(k)) { flush(); out.push({ s: v || 'Chorus' }); }
        else if (/^(sov|start_of_verse)$/.test(k)) { flush(); out.push({ s: v || 'Verse' }); }
        else if (/^(sob|start_of_bridge)$/.test(k)) { flush(); out.push({ s: v || 'Bridge' }); }
        continue;
      }
      if (!tr) { flush(); if (out.length && !out[out.length - 1].gap) out.push({ gap: 1 }); continue; }
      const br = /^\[([^\]]+)\]:?$/.exec(tr);
      if (br && !isChord(br[1])) { flush(); out.push({ s: br[1] }); continue; }
      if (SEC.test(tr)) { flush(); out.push({ s: tr.replace(/:$/, '') }); continue; }
      if (/\[[^\]]+\]/.test(l) && [...l.matchAll(/\[([^\]]+)\]/g)].some(m => isChord(m[1]))) {
        flush(); let x = '', c = [], i = 0;
        for (const m of l.matchAll(/\[([^\]]+)\]/g)) { x += l.slice(i, m.index); if (isChord(m[1])) c.push([x.length, clean(m[1])]); else x += m[0]; i = m.index + m[0].length; }
        x += l.slice(i);
        if (!x.trim()) { c = c.map((k, j) => [j, k[1]]); x = ''; }
        out.push({ x, c }); continue;
      }
      if (chordLine(l)) { flush(); pend = toks(l).map(m => [m.index, clean(m[0].replace(/^[([|]+|[)\]|]+$/g, ''))]).filter(p => isChord(p[1])); continue; }
      const c = [];
      if (pend) { // chord columns -> character positions
        const cols = []; let w = 0; for (const ch of l) { for (let k = 0; k < ch.length; k++) cols.push(w); w += wide(ch); }
        for (const [col, n] of pend) { let p = cols.findIndex(v => v >= col); if (p < 0) p = l.length; else if (l[p] === ' ' && l.slice(p).trim()) while (l[p] === ' ') p++; c.push([p, n]); }
        pend = null;
      }
      const lead = l.length - l.trimStart().length;
      out.push({ x: l.trimStart(), c: c.map(([p, n]) => [Math.max(0, p - lead), n]) });
    }
    flush();
    while (out.length && out[out.length - 1].gap) out.pop();
    return { lines: out, meta };
  }
  function write(lines) {
    const o = [];
    lines.forEach((l, i) => {
      if (l.gap) return o.push('');
      if (l.s != null) { if (i && o[o.length - 1] !== '') o.push(''); return o.push(`[${l.s}]`); }
      let x = l.x || '', r = '', p = 0;
      if (!x) return o.push((l.c || []).map(c => `[${c[1]}]`).join(' '));
      (l.c || []).slice().sort((a, b) => a[0] - b[0]).forEach(([q, n]) => { q = Math.min(q, x.length); r += x.slice(p, q) + `[${n}]`; p = q; });
      o.push(r + x.slice(p));
    });
    return o.join('\n');
  }
  const allChords = lines => lines.flatMap(l => (l.c || []).map(c => [c[1], 1]));

  // ---- lyrics records -> timed lines
  const norm = s => s.toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const core = x => norm(x.replace(/\bwanna\b/gi, 'want to').replace(/\bgonna\b/gi, 'going to').replace(/['’]?\bcause\b/gi, 'because').replace(/['’]til\b/gi, 'until')).replace(/^((oh|ooh|yes|yeah|lord|and|mm|hey|because|so|but) )+(?=.)/, '');
  const bag = x => core(x) || norm(x.replace(/[()]/g, ' '));
  const like = (a, b) => { if (!a || !b) return 0; if (a === b) return 1; const p = a.split(' '), q = b.split(' '), m = q.slice(); let n = 0; p.forEach(w => { const i = m.indexOf(w); if (i >= 0) { n++; m.splice(i, 1); } }); return 2 * n / (p.length + q.length); };
  // ---- words that come from the video itself
  const noise = x => x.replace(/[♪♫🎵🎶]/gu, '').replace(/\[(music|applause|음악|박수)[^\]]*\]/gi, '').replace(/^>>\s*/, '').trim();
  // A copied transcript or caption file: times plus words. Returns null if there are no times.
  function transcript(text) {
    const out = []; let t = null, n = 0;
    for (const raw of text.replace(/\r/g, '').split('\n')) {
      let l = raw.trim(); if (!l || /^WEBVTT|^\d+$/.test(l)) continue;
      const m = /^[\[(]?(?:(\d{1,2}):)?(\d{1,3}):(\d{2})(?:[.,](\d{1,3}))?[\])]?(?:\s*-->.*$)?\s*/.exec(l);
      if (m) { t = (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + (m[4] ? +('0.' + m[4]) : 0); n++; l = l.slice(m[0].length).replace(/^(\d+ (hours?|minutes?|seconds?)(, )?)+/i, ''); }
      l = noise(l.replace(/<[^>]+>/g, '')); if (!l || t == null) continue;
      const p = out[out.length - 1]; if (p && p.t === t) p.x += ' ' + l; else out.push({ t, x: l });
    }
    return n >= 4 && out.length >= 4 ? out : null;
  }
  const LABEL = /^[\[(*]*\s*(verse|v|chorus|pre[- ]?chorus|post[- ]?chorus|bridge|intro|outro|ending|interlude|instrumental|tag|refrain|vamp|turnaround|후렴|브릿지|간주|[1-9]절)\s*\d*\s*(\(?x?\d+x?\)?)?\s*[\])*]*\s*:?$/i;
  const CREDIT = /https?:|www\.|\.com\b|^\s*#\w|@\w|©|℗|copyright|\bCCLI\b|all rights|(written|composed|produced|directed|mixed|recorded|filmed) by|words (and|&) music|^(follow|subscribe|connect|listen|stream|download|get|buy|watch|shop|pre-?save)\b.*(\bus\b|:|here|\bon\b|\bour\b|now)|^(songwriters?|producers?|publish\w*|label|vocals?|guitars?|drums|bass|keys|artist|album)\s*:/i;
  // Find the lyrics inside a video description. '' when there are none.
  function fromDescription(d) {
    const L = d.replace(/\r/g, '').split('\n').map(noise), at = L.findIndex(x => /^\W*((full|official|song)\s+)?(lyrics|가사)\s*(video)?\s*[:：\-–]?/i.test(x) && x.replace(/\W/g, ' ').trim().split(/\s+/).length <= 14);
    const take = i => { const o = []; for (; i < L.length; i++) { if (CREDIT.test(L[i])) break; o.push(LABEL.test(L[i]) ? '' : L[i]); } return o; };
    let o = [];
    if (at >= 0) { o = take(at + 1); const rest = L[at].replace(/^\W*((full|official|song)\s+)?(lyrics|가사)\s*(video)?\s*[:：\-–]?\s*/i, ''); if (rest && !CREDIT.test(rest) && rest.length > 3) o.unshift(rest); }
    else for (let i = 0; i < L.length; i++) { if (i && L[i - 1] && !CREDIT.test(L[i - 1])) continue; const q = take(i), w = q.filter(Boolean); if (w.length > o.filter(Boolean).length && w.length >= 8 && w.filter(x => x.split(' ').length <= 12).length / w.length > .85) o = q; }
    const t = o.join('\n').replace(/\n{3,}/g, '\n\n').trim(); return t.split('\n').filter(Boolean).length >= 6 ? t : '';
  }
  // Words from the video, with order and timing borrowed from a matching recording when there is one.
  function withVideoWords(desc, rec, others) {
    const D = desc.split('\n').map(x => x.trim()), plain = D.map(x => ({ x })); if (!rec) return plain;
    const W = [...new Set(D.filter(Boolean))].map(x => [bag(x), x]), base = timed(rec, [{ plainLyrics: desc }, ...(others || [])]), sung = base.filter(l => l.x); let hit = 0;
    const out = base.map(l => { if (!l.x) return l; const a = bag(l.x); let b = 0, w = null; W.forEach(([k, x]) => { const v = like(a, k); if (v > b) { b = v; w = x; } }); if (b < .6) return l; hit++; if (b === 1 && core(w) === norm(w)) { const e = /\([^)]*\)\s*$/.exec(l.x); w = e && !/\)\s*$/.test(w) ? w + ' ' + e[0].trim() : w; } else if (b === 1) w = l.x; const o = { ...l, x: w }; if (l.w) { const s = [...w.matchAll(/\S+/g)].map(m => m.index); if (s.length === l.w.length) o.w = l.w.map((q, i) => [s[i], q[1]]); else delete o.w; } return o; });
    return hit / sung.length >= .5 ? out : plain;
  }
  const blocks = txt => (txt || '').split(/\n\s*\n/).map(b => b.split('\n').map(x => x.trim()).filter(Boolean)).filter(b => b.length);
  // Line the sung lyrics up with a version whose sections are marked: every line is matched to the
  // stanza it comes from, allowing for ad-libs, echoes and small word changes.
  function sections(lines, doc) {
    const T = []; blocks(doc).forEach(b => { const t = b.map(bag); if (!T.some(u => u.length === t.length && t.filter((x, i) => like(x, u[i]) > .75).length / t.length > .7)) T.push(t); });
    if (T.length < 2 || T.length > 14) return null;
    const S = [[-1, 0]]; T.forEach((t, k) => t.forEach((_, i) => S.push([k, i])));
    const X = lines.map(l => bag(l.x)), move = (a, b) => { if (b[0] < 0) return a[0] < 0 ? 0 : -.25; if (a[0] < 0) return b[1] === 0 ? -.05 : -.3; if (a[0] === b[0] && b[1] === a[1] + 1) return .15; const ended = a[1] === T[a[0]].length - 1; if (b[1] === 0) return ended ? 0 : -.3; if (a[0] === b[0]) return b[1] > a[1] ? -.3 : -.45; return ended ? -.35 : -.7; };
    let sc = S.map(q => q[0] < 0 ? .4 : q[1] === 0 ? 0 : -.3), back = [];
    X.forEach((x, i) => { const em = S.map(q => q[0] < 0 ? .4 : like(x, T[q[0]][q[1]])), ns = [], bk = []; S.forEach((q, j) => { let best = -1e9, at = 0; if (!i) { best = sc[j]; at = j; } else S.forEach((p, h) => { const v = sc[h] + move(p, q); if (v > best) { best = v; at = h; } }); ns.push(best + em[j]); bk.push(at); }); sc = ns; back.push(bk); });
    let j = sc.indexOf(Math.max(...sc)); const path = []; for (let i = X.length - 1; i >= 0; i--) { path[i] = S[j]; j = back[i][j]; }
    const fit = path.map((q, i) => q[0] < 0 ? 0 : like(X[i], T[q[0]][q[1]]));
    if (path.filter(q => q[0] >= 0).length < X.length * .55) return null;
    // a line or two of ad-lib stays with the stanza before it; three or more is a section of its own
    for (let i = 0; i < path.length; i++) if (path[i][0] < 0) { let e = i; while (e < path.length && path[e][0] < 0) e++; if (e - i < 3) for (let k = i; k < e; k++) path[k] = i ? path[i - 1] : [path[e] ? path[e][0] : -1, 0]; i = e - 1; }
    const out = path.map((q, i) => { const p = path[i - 1]; return { b: !p || p[0] !== q[0] || (q[0] >= 0 && q[1] < p[1] - 1) || (q[0] >= 0 && q[1] === 0 && p[1] > 0) ? 1 : 0, k: q[0] }; });
    // same tune, new words: a section that only loosely matches gets its own name
    out.forEach((q, i) => { if (!q.b) return; let e = i + 1; while (e < out.length && !out[e].b) e++; const f = fit.slice(i, e); if (f.reduce((a, b) => a + b, 0) / f.length < .8 && f.filter(x => x > .8).length <= f.length / 2) q.k = -1; });
    return out;
  }
  function yamlStr(s) { s = s.trim(); if (s[0] === "'") return s.slice(1, -1).replace(/''/g, "'"); if (s[0] === '"') { try { return JSON.parse(s); } catch { return s.slice(1, -1); } } return s; }
  function timed(rec, others = []) {
    let lines = [];
    const f = rec.lyricsfile || '';
    if (/\n\s*words:/.test(f)) {
      let cur = null, w = null, inWords = false;
      for (const l of f.split('\nplain:')[0].split('\n')) {
        let m;
        if ((m = /^\s*- text: ?(.*)$/.exec(l))) {
          const ind = l.search(/-/);
          if (inWords && cur && ind > cur.ind) { w = { x: yamlStr(m[1].replace(/ $/, '')) }; const raw = m[1].trim(); if (raw[0] !== "'" && raw[0] !== '"') w.x = raw; cur.w.push(w); }
          else { cur = { ind, x: yamlStr(m[1]).trim(), w: [] }; w = null; inWords = false; lines.push(cur); }
        } else if (/^\s*words:/.test(l)) inWords = true;
        else if (cur && (m = /^\s*start_ms: (\d+)/.exec(l))) { (w || cur).t = m[1] / 1000; }
        else if (cur && !w && (m = /^\s*end_ms: (\d+)/.exec(l))) cur.e = m[1] / 1000;
      }
      lines = lines.map(l => { let p = 0; const ws = l.w.map(q => { const s = q.x.trim(); let i = l.x.indexOf(s, p); if (i < 0) i = p; p = i + s.length; return [i, q.t]; }); return { x: l.x, t: l.t, e: l.e, w: ws.length ? ws : undefined }; });
    } else if (rec.syncedLyrics) {
      for (const l of rec.syncedLyrics.split('\n')) { const m = /^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/.exec(l.trim()); if (m) lines.push({ t: +m[1] * 60 + +m[2], x: m[3].trim() }); }
      lines.forEach((l, i) => { if (!l.x && i) lines[i - 1].e = l.t; });
    }
    const plain = (rec.plainLyrics || '').split('\n').map(s => s.trim());
    const words = !lines.some(l => l.x); lines = words ? plain.filter(Boolean).map(x => ({ x })) : lines.filter(l => l.x); if (!lines.length) return [];
    // stanza breaks: the plain text says which lines open a stanza; timing fills in the rest
    const good = d => { const b = blocks(d); return b.length >= 3 && b.flat().length / b.length <= 9; }, src = good(rec.plainLyrics) ? rec.plainLyrics : (others.map(o => o.plainLyrics).filter(good).map(d => [sections(lines, d), d]).filter(x => x[0]).sort((x, y) => y[0].filter(q => q.k >= 0).length - x[0].filter(q => q.k >= 0).length)[0] || [])[1];
    const cut = src && sections(lines, src);
    if (cut) { const out = []; lines.forEach((l, i) => { if (cut[i].b && out.length) out.push({ x: '' }); const { b, ...r } = l; out.push(cut[i].b && cut[i].k >= 0 ? { ...r, k: cut[i].k } : r); }); return out; }
    const st = plain.map((x, i) => x && (!i || !plain[i - 1]) ? 1 : 0), two = i => core(plain[i]) + '|' + core(plain[i + 1] || '');
    const opens = new Set(); st.forEach((v, i) => v && opens.add(two(i))); let j = 0, voted = false;
    // this record may have no breaks at all: let the other versions of the song vote
    if (st.filter(Boolean).length < lines.length / 9) {
      const vote = {}; others.forEach(o => { const q = (o.plainLyrics || '').split('\n').map(x => x.trim()); if (q.filter((x, i) => x && (!i || !q[i - 1])).length < 3) return; const f = q.filter(Boolean); let n = 0; q.forEach((x, i) => { if (!x) return; const k = core(x) + '|' + core(f[n + 1] || ''); n++; const v = vote[k] = vote[k] || [0, 0]; v[1]++; if (!i || !q[i - 1]) v[0]++; }); });
      for (const k in vote) if (vote[k][0] >= vote[k][1] * .5) { opens.add(k); voted = true; }
    }
    const hasBreaks = opens.size > 1;
    lines.forEach((l, i) => {
      let hit = 0; for (let k = j; k < Math.min(plain.length, j + 8); k++) if (plain[k] && core(plain[k]) === core(l.x)) { hit = 1; if (st[k]) l.b = 1; j = k + 1; break; }
      if ((!hit || voted) && hasBreaks) { const n = lines[i + 1], key = core(l.x) + '|' + (n ? core(n.x) : ''); if (opens.has(key)) l.b = 1; }
      const p = lines[i - 1]; if (p && l.t - (p.e || p.t + 4) > 5) l.b = 1;
    });
    // still one long run: a pair of lines that comes back later opens a section
    const pair = i => lines[i + 1] ? core(lines[i].x) + '|' + core(lines[i + 1].x) : '', cnt = {}; lines.forEach((l, i) => { const k = pair(i); if (k) cnt[k] = (cnt[k] || 0) + 1; });
    let since = 0; lines.forEach((l, i) => { if (l.b) since = i; let end = i; while (end < lines.length && (end === since || !lines[end].b)) end++; if (end - since > (voted ? 14 : 10) && i - since >= 3 && cnt[pair(i)] > 1 && (cnt[pair(i - 1)] || 0) < cnt[pair(i)]) { l.b = 1; since = i; } });
    if (!words && lines.filter(l => l.b).length < 2) lines.forEach((l, i) => { if (!i || l.t - lines[i - 1].t > 9) l.b = 1; });
    lines[0].b = 1;
    // a repeat that runs on past where the same stanza ends elsewhere holds two stanzas
    const G = []; lines.forEach((l, i) => { if (l.b) G.push([i, 0]); G[G.length - 1][1]++; });
    const head = g => g[1] > 1 ? core(lines[g[0]].x) + '|' + core(lines[g[0] + 1].x) : ''; const min = {}; G.forEach(g => { const h = head(g); if (h) min[h] = Math.min(min[h] || 99, g[1]); });
    G.forEach(g => { const m = min[head(g)]; if (m >= 3 && g[1] - m >= 3) lines[g[0] + m].b = 1; });
    const out = []; lines.forEach(l => { if (l.b && out.length) out.push({ x: '' }); const { b, ...r } = l; out.push(r); });
    return out;
  }
  // lyric lines ('' = stanza break) + detected chords [{t,n}] -> chart
  function build(lyr, det, off = 0) {
    const st = []; let cur = null;
    lyr.forEach(l => { if (!l.x) { cur = null; return; } if (!cur) st.push(cur = []); cur.push({ ...l, t: l.t == null ? undefined : l.t + off, e: l.e == null ? undefined : l.e + off, w: l.w && l.w.map(w => [w[0], w[1] + off]), c: [] }); });
    const id = s => s[0].k != null ? '#' + s[0].k : s.slice(0, 2).map(l => norm(l.x)).join('|'), ids = st.map(id), n = {};
    ids.forEach((k, i) => { if (ids[i - 1] !== k) n[k] = (n[k] || 0) + 1; }); // back-to-back repeats count once
    // The chorus is what the song keeps coming back to. A stanza sharing a line with a verse is a
    // verse; new material after two choruses is a bridge.
    const rep = Object.keys(n).filter(k => n[k] > 1 && k !== ids[0]), chor = rep.length ? rep.reduce((a, k) => n[k] > n[a] ? k : a) : ids.filter(k => k === ids[0]).length > 1 ? ids[0] : null, names = {}, vl = new Set(); let v = 0, c = 0;
    const secs = st.map((s, i) => {
      const k = ids[i]; if (k === chor) { if (ids[i - 1] !== k) c++; return 'Chorus'; } if (names[k]) return names[k];
      const refrain = s.some(l => vl.has(core(l.x))), bridge = !refrain && c >= (n[k] > 1 || (ids[i + 1] === k) ? 1 : 2) && v > 0; if (!bridge) s.forEach(l => core(l.x) && vl.add(core(l.x)));
      return names[k] = bridge ? 'Bridge' : 'Verse ' + ++v;
    });
    const flat = st.flat(), hasT = flat.length && flat.every(l => l.t != null);
    const out = [];
    const extra = {}; // chords with no words, keyed by index of the line they come before
    if (hasT && det.length) {
      flat.forEach((l, i) => { const nx = flat[i + 1] ? flat[i + 1].t : 1e9, est = l.t + Math.max(1.6, l.x.length * .13); l.end = Math.min(nx, Math.max(l.e && l.e < nx - .3 ? l.e : 0, l.w ? l.w[l.w.length - 1][1] + 1 : est)); if (l.w == null && nx - l.t < 9) l.end = Math.min(nx, l.t + Math.max(est - l.t, (nx - l.t) * .85)); });
      for (const d of det) {
        let i = -1; while (i + 1 < flat.length && flat[i + 1].t - .45 <= d.t) i++;
        const l = flat[i], nx = flat[i + 1] ? flat[i + 1].t : 1e9;
        if (!l || (d.t > l.end + .8 && nx - l.end > 5)) { (extra[i + 1] = extra[i + 1] || []).push(d); continue; }
        let p;
        if (d.t >= l.end - .1 && d.t > l.t + .5) p = l.x.length;
        else if (l.w) { p = 0; for (const w of l.w) if (w[1] <= d.t + .22) p = w[0]; }
        else { const at = Math.max(0, (d.t - l.t) / (l.end - l.t)) * l.x.length, starts = [0, ...[...l.x.matchAll(/\s+/g)].map(m => m.index + m[0].length)]; p = starts.reduce((a, b) => Math.abs(b - at) < Math.abs(a - at) ? b : a, 0); }
        const same = l.c.find(c => c[0] === p);
        if (same) { if (p < l.x.length) same[1] = d.n; else l.c.push([p, d.n]); } else l.c.push([p, d.n]);
      }
    }
    const gapLine = (k, title) => { const g = extra[k]; if (!g) return; out.push({ s: title }); for (let i = 0; i < g.length; i += 4) out.push({ x: '', c: g.slice(i, i + 4).map((d, j) => [j, d.n]), t: g[i].t }); };
    let k = 0, sounding = t => { let r = null; for (const d of det) if (d.t <= t + .1) r = d.n; return r; };
    st.forEach((s, i) => {
      if (extra[k]) gapLine(k, k ? 'Instrumental' : 'Intro');
      out.push({ s: secs[i] });
      s.forEach((l, q) => {
        if (q && extra[k]) gapLine(k, 'Instrumental');
        if (hasT && !q && det.length && !l.c.some(c => c[0] === 0)) { const h = sounding(l.t); if (h) l.c.unshift([0, h]); }
        const o = { x: l.x, c: l.c }; if (l.t != null) o.t = l.t; out.push(o); k++;
      });
    });
    if (hasT) gapLine(k, 'Outro');
    if (!hasT && det.length) { out.push({ s: 'Detected chords' }); for (let i = 0; i < det.length; i += 4) out.push({ x: '', c: det.slice(i, i + 4).map((d, j) => [j, d.n]), t: det[i].t }); }
    return out;
  }
  return { KEYS, MKEYS, pc, isChord, clean, show, spell, keyAt, keyPc, guessKey, parse, write, allChords, timed, build, norm, transcript, fromDescription, withVideoWords };
})();
if (typeof module !== 'undefined') module.exports = Music;
