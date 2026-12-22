// Chord detection: audio -> spectral peaks per frame -> chord sequence. No DOM here.
const Engine = (() => {
  const N = 8192, HOP = 1024;
  const cosT = new Float32Array(N / 2), sinT = new Float32Array(N / 2), win = new Float32Array(N), rev = new Uint16Array(N);
  for (let i = 0; i < N / 2; i++) { cosT[i] = Math.cos(2 * Math.PI * i / N); sinT[i] = Math.sin(2 * Math.PI * i / N); }
  for (let i = 0; i < N; i++) { win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / N); let r = 0; for (let b = 0; b < 13; b++) r |= ((i >> b) & 1) << (12 - b); rev[i] = r; }
  const re = new Float32Array(N), im = new Float32Array(N), mag = new Float32Array(N / 2);
  function fft() {
    for (let s = 2; s <= N; s <<= 1) {
      const h = s >> 1, st = N / s;
      for (let i = 0; i < N; i += s) for (let j = 0, k = 0; j < h; j++, k += st) {
        const a = i + j, b = a + h, tr = re[b] * cosT[k] + im[b] * sinT[k], ti = im[b] * cosT[k] - re[b] * sinT[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
  }
  class Listener {
    setSpeed(v) { if (v !== this.speed) { this.speed = v; this.hop = Math.round(HOP / v); this.reset(); } }
    // speed: how many seconds of song go by per second of sound (2 = video at double speed)
    constructor(rate, speed = 1, len = N) { this.speed = speed; this.hop = Math.round(HOP / speed); this.len = len; this.w = win; if (len < N) { this.w = new Float32Array(N); for (let i = 0; i < len; i++) this.w[i + (N - len) / 2] = .5 - .5 * Math.cos(2 * Math.PI * i / len); }
      this.d = Math.max(1, Math.round(rate / 11025)); this.sr = rate / this.d; this.rate = rate;
      const T = this.T = 16 * this.d + 1, f = .45 / this.d; this.h = new Float32Array(T); let sum = 0;
      for (let i = 0; i < T; i++) { const x = i - (T - 1) / 2; const v = (x ? Math.sin(2 * Math.PI * f * x) / (Math.PI * x) : 2 * f) * (.54 - .46 * Math.cos(2 * Math.PI * i / (T - 1))); this.h[i] = v; sum += v; }
      for (let i = 0; i < T; i++) this.h[i] /= sum;
      this.frames = []; this.reset();
    }
    reset() { this.tail = new Float32Array(this.T - 1); this.ph = 0; this.buf = new Float32Array(N); this.fill = 0; }
    // samples end at media time tEnd
    push(x, tEnd) {
      const T = this.T, y = new Float32Array(T - 1 + x.length); y.set(this.tail); y.set(x, T - 1);
      let i = this.ph;
      for (; i + T <= y.length; i += this.d) {
        let s = 0; for (let k = 0; k < T; k++) s += y[i + k] * this.h[k];
        this.buf[this.fill++] = s;
        if (this.fill === N) { this.frame(tEnd - ((y.length - i - T) / this.rate + N / 2 / this.sr) * this.speed); this.buf.copyWithin(0, this.hop); this.fill = N - this.hop; }
      }
      this.ph = i - x.length; this.tail = y.slice(y.length - (T - 1));
      if (this.ph < 0) this.ph = 0;
    }
    frame(t) {
      let rms = 0;
      for (let i = 0; i < N; i++) { const v = this.buf[i]; rms += v * v; re[rev[i]] = v * this.w[i]; im[i] = 0; }
      rms = Math.sqrt(rms / N); fft();
      const bin = this.sr / N, hi = Math.min(N / 2 - 2, Math.floor(1900 / bin)), lo = Math.ceil(38 / bin);
      for (let k = lo - 1; k <= hi + 1; k++) mag[k] = Math.hypot(re[k], im[k]);
      const p = [];
      for (let k = lo; k <= hi; k++) {
        const m = mag[k]; if (m <= mag[k - 1] || m < mag[k + 1] || m < 1e-7) continue;
        const a = Math.log(mag[k - 1] + 1e-12), b = Math.log(m + 1e-12), c = Math.log(mag[k + 1] + 1e-12), dl = .5 * (a - c) / (a - 2 * b + c || 1);
        p.push([69 + 12 * Math.log2((k + dl) * bin / 440), m]);
      }
      p.sort((a, b) => b[1] - a[1]); p.length = Math.min(p.length, 45);
      this.frames.push({ t, rms, p });
    }
  }
  // chord shapes: what a chroma vector looks like once overtones are counted
  const shape = iv => { const v = new Float32Array(12); iv.forEach((n, i) => [0, 12, 19, 24, 28, 31].forEach((h, k) => v[(n + h) % 12] += (i ? 1 : 1.1) * Math.pow(.55, k))); const s = Math.hypot(...v); return v.map(x => x / s); };
  const TPL = []; [[0, 4, 7], [0, 3, 7]].forEach((iv, m) => { const s = shape(iv); for (let r = 0; r < 12; r++) TPL.push({ r, m, v: s.map((_, i) => s[(i - r + 12) % 12]) }); });
  const NM = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const unit = v => { const s = Math.hypot(...v) || 1; return v.map(x => x / s); };

  function detect(frames) {
    frames = frames.slice().sort((a, b) => a.t - b.t); const F = frames.length;
    if (F < 12) return { chords: [], tuning: 0 };
    let cx = 0, cy = 0;
    frames.forEach(f => f.p.slice(0, 15).forEach(([m, a]) => { if (m > 50) { const w = Math.sqrt(a); cx += w * Math.cos(2 * Math.PI * m); cy += w * Math.sin(2 * Math.PI * m); } }));
    const tune = Math.atan2(cy, cx) / 2 / Math.PI;
    const tre = [], bas = [];
    frames.forEach(f => {
      const c = new Array(12).fill(0), b = new Array(12).fill(0), mx = f.p.length ? f.p[0][1] : 1;
      f.p.forEach(([m, a]) => {
        const q = m - tune, n = Math.round(q), off = Math.abs(q - n), w = Math.pow(a / mx, .6) * (1 - 1.5 * off); if (w <= 0) return;
        if (n >= 45) c[n % 12] += w * (n > 84 ? .5 : 1);
        if (n <= 54) b[n % 12] += w * (n < 28 ? .5 : 1);
      });
      tre.push(c); bas.push(b);
    });
    const med = A => A.map((_, i) => { const o = new Array(12); for (let k = 0; k < 12; k++) { const v = []; for (let j = Math.max(0, i - 3); j <= Math.min(F - 1, i + 3); j++) v.push(A[j][k]); v.sort((a, b) => a - b); o[k] = v[v.length >> 1]; } return unit(o); });
    const T = med(tre), B = med(bas);
    const quiet = Math.max(...frames.map(f => f.rms)) * .02;
    const base = T.map((c, i) => TPL.map(t => { let s = 0; for (let k = 0; k < 12; k++) s += c[k] * t.v[k]; return s + .22 * B[i][t.r] + .06 * B[i][(t.r + 7) % 12] + .05 * B[i][(t.r + (t.m ? 3 : 4)) % 12]; }));
    const viterbi = bonus => {
      const S = 24, pen = .9, score = new Float64Array(S), back = [];
      base.forEach((e, i) => {
        let bj = 0; for (let s = 1; s < S; s++) if (score[s] > score[bj]) bj = s;
        const bk = new Uint8Array(S), top = score[bj] - pen;
        for (let s = 0; s < S; s++) { if (score[s] >= top) bk[s] = s; else { bk[s] = bj; score[s] = top; } }
        const w = frames[i].rms < quiet ? .1 : 1; for (let s = 0; s < S; s++) score[s] += w * (e[s] + bonus[s]);
        back.push(bk);
      });
      let s = score.indexOf(Math.max(...score)); const path = new Array(F);
      for (let i = F - 1; i >= 0; i--) { path[i] = s; s = back[i][s]; }
      return path;
    };
    const segs = path => { const o = []; path.forEach((s, i) => { const l = o[o.length - 1]; if (l && l.s === s) l.b = i; else o.push({ s, a: i, b: i }); }); return o; };
    let path = viterbi(new Array(24).fill(0));
    // which major key explains this best? then lean gently toward its chords
    const cnt = new Array(24).fill(0); path.forEach((s, i) => { if (frames[i].rms >= quiet) cnt[s]++; });
    let K = 0, bs = -1; for (let k = 0; k < 12; k++) { const v = cnt[k] * 1.1 + cnt[(k + 5) % 12] + cnt[(k + 7) % 12] + cnt[12 + (k + 2) % 12] + cnt[12 + (k + 4) % 12] + cnt[12 + (k + 9) % 12]; if (v > bs) { bs = v; K = k; } }
    const bonus = TPL.map(({ r, m }) => { const d = (r - K + 12) % 12; return m ? ({ 2: .05, 4: .035, 9: .05, 7: -.02 })[d] ?? -.05 : ({ 0: .05, 5: .05, 7: .05, 10: 0, 2: -.01, 4: -.01 })[d] ?? -.05; });
    path = viterbi(bonus);
    // drop blips under 0.55s into the neighbour that fits
    let sg = segs(path);
    for (let g = 0; g < 3; g++) { sg.forEach((x, i) => { if (frames[x.b].t - frames[x.a].t < .55 && sg.length > 1) { const p = sg[i - 1], n = sg[i + 1], f = q => { let v = 0; for (let j = x.a; j <= x.b; j++) v += base[j][q.s]; return v; }; const to = !p ? n : !n ? p : f(p) > f(n) ? p : n; for (let j = x.a; j <= x.b; j++) path[j] = to.s; } }); sg = segs(path); }
    const chords = [];
    sg.forEach(x => {
      const loud = []; for (let i = x.a; i <= x.b; i++) if (frames[i].rms >= quiet) loud.push(i);
      if (loud.length < 4) return;
      const { r, m } = TPL[x.s], c = new Array(12).fill(0), b = new Array(12).fill(0), core = loud.length > 12 ? loud.slice(3, -3) : loud;
      core.forEach(i => { for (let k = 0; k < 12; k++) { c[k] += T[i][(r + k) % 12] / core.length; b[k] += B[i][(r + k) % 12] / core.length; } });
      const mx = Math.max(...c), third = c[m ? 3 : 4]; let q = m ? 'm' : '';
      if (m) { if (c[10] > .62 * mx && c[10] > .9 * c[3]) q = 'm7'; }
      else if (third < .3 * mx && c[5] > .6 * mx && c[5] > 2 * third) q = 'sus4';
      else if (third < .3 * mx && c[2] > .65 * mx && c[2] > 2 * third) q = 'sus2';
      else if (c[11] > .68 * mx) q = 'maj7';
      else if (c[10] > .5 * mx) q = '7';
      const bi = b.indexOf(Math.max(...b)), sl = [m ? 3 : 4, 7].includes(bi) && b[bi] > 1.7 * b[0] && b[bi] > .6 ? '/' + NM[(r + bi) % 12] : '';
      const n = NM[r] + q + sl, last = chords[chords.length - 1], t = Math.max(0, frames[x.a].t);
      if (last && last.n === n) last.e = frames[x.b].t; else chords.push({ t: +t.toFixed(2), e: frames[x.b].t, n });
    });
    return { chords, tuning: tune * 100 };
  }
  return { Listener, detect, HOP };
})();
if (typeof module !== 'undefined') module.exports = Engine;
