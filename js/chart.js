/* Canvas chart: candles and other bar types, panes, indicators, drawings, compare lines, trade markers, replay. No dependencies. */
'use strict';
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pad2 = x => String(x).padStart(2, '0');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function compact(x) {
  if (x == null || x !== x) return '–';
  const a = Math.abs(x);
  if (a >= 1e12) return (x / 1e12).toFixed(2) + 'T'; if (a >= 1e9) return (x / 1e9).toFixed(2) + 'B'; if (a >= 1e6) return (x / 1e6).toFixed(2) + 'M'; if (a >= 1e4) return (x / 1e3).toFixed(2) + 'K';
  return a >= 1 || a === 0 ? x.toFixed(2) : x.toPrecision(3);
}
const fmtP = (x, d) => x == null || x !== x ? '–' : x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
function fmtTime(t, ms, full) {
  const d = new Date(t), day = `${pad2(d.getDate())} ${MON[d.getMonth()]}` + (full || ms >= 864e5 ? ` ${d.getFullYear()}` : '');
  return ms >= 864e5 ? day : `${day} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function niceStep(raw) { const p = 10 ** Math.floor(Math.log10(raw)), m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; }
const roundSig = (x, s = 2) => { if (!(x > 0)) return 0; const p = 10 ** (Math.floor(Math.log10(x)) - s + 1); return Math.round(x / p) * p; };

// points each drawing needs (0 = freehand)
const TOOLS = { trend: 2, xline: 2, ray: 2, arrow: 2, hline: 1, vline: 1, rect: 2, channel: 3, pitchfork: 3, fib: 2, fibext: 3, measure: 2, position: 1, text: 1, brush: 0 };
const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1], FIBX = [0, 0.618, 1, 1.272, 1.618, 2, 2.618];
const TRANSFORM = { renko: 1, range: 1, linebreak: 1 };
const emptyBars = () => ({ t: [], o: [], h: [], l: [], c: [], v: [] });

/* ----- bar transforms (built from closed and live source bars) ----- */
function autoBox(d) { // ATR(14) of the latest source bars, rounded
  const n = d.c.length; if (n < 2) return 1; let a = 0, k = 0;
  for (let i = Math.max(1, n - 200); i < n; i++) { a += Math.max(d.h[i] - d.l[i], Math.abs(d.h[i] - d.c[i - 1]), Math.abs(d.l[i] - d.c[i - 1])); k++; }
  return roundSig(a / k) || 1;
}
function renko(d, box) {
  const o = emptyBars(), n = d.c.length; if (!n) return o;
  let lo = Math.floor(d.c[0] / box) * box, hi = lo + box, vol = 0;
  for (let i = 0; i < n; i++) {
    const c = d.c[i]; vol += d.v[i];
    while (c >= hi + box) { o.t.push(d.t[i]); o.o.push(hi); o.c.push(hi + box); o.l.push(hi); o.h.push(hi + box); o.v.push(vol); vol = 0; lo = hi; hi += box; }
    while (c <= lo - box) { o.t.push(d.t[i]); o.o.push(lo); o.c.push(lo - box); o.h.push(lo); o.l.push(lo - box); o.v.push(vol); vol = 0; hi = lo; lo -= box; }
  }
  return o;
}
function rangeBars(d, R) {
  const o = emptyBars(), n = d.c.length; if (!n) return o;
  let op = d.o[0], hi = op, lo = op, t = d.t[0], vol = 0;
  const push = (c, tt) => { o.t.push(tt); o.o.push(op); o.h.push(hi); o.l.push(lo); o.c.push(c); o.v.push(vol); vol = 0; };
  for (let i = 0; i < n; i++) {
    const path = d.c[i] >= d.o[i] ? [d.o[i], d.l[i], d.h[i], d.c[i]] : [d.o[i], d.h[i], d.l[i], d.c[i]]; vol += d.v[i];
    for (const p of path) {
      for (let guard = 0; guard < 10000; guard++) {
        if (p > hi) hi = Math.min(p, lo + R); if (p < lo) lo = Math.max(p, hi - R);
        if (hi - lo < R - 1e-12) break;
        const up = p >= hi, c = up ? hi : lo; push(c, t); t = d.t[i]; op = c; hi = lo = c;
      }
    }
    if (i === n - 1) { o.t.push(t); o.o.push(op); o.h.push(Math.max(hi, d.c[i])); o.l.push(Math.min(lo, d.c[i])); o.c.push(d.c[i]); o.v.push(vol); }
  }
  return o;
}
function lineBreak(d, k) {
  const o = emptyBars(), n = d.c.length; if (!n) return o;
  let last = d.c[0];
  for (let i = 1; i < n; i++) {
    const c = d.c[i], m = o.c.length, from = Math.max(0, m - k);
    let hi = last, lo = last; for (let j = from; j < m; j++) { hi = Math.max(hi, o.o[j], o.c[j]); lo = Math.min(lo, o.o[j], o.c[j]); }
    if (!m ? c !== last : c > hi || c < lo) { const op = m ? (c > hi ? Math.max(o.o[m - 1], o.c[m - 1]) : Math.min(o.o[m - 1], o.c[m - 1])) : last; o.t.push(d.t[i]); o.o.push(op); o.c.push(c); o.h.push(Math.max(op, c)); o.l.push(Math.min(op, c)); o.v.push(d.v[i]); last = c; }
    else if (o.v.length) o.v[o.v.length - 1] += d.v[i];
  }
  return o;
}

class Chart {
  constructor(root, cfg, app) {
    Object.assign(this, { root, cfg, app, barW: 8, right: 0, auto: true, range: null, cross: null, sel: null, draft: null, ptrs: new Map(), results: new Map(), replay: null, prec: 2, loading: false, noMore: false, token: 0, htf: new Map(), cmp: new Map(), subs: [] });
    this.raw = emptyBars(); this.d = this.raw;
    root.innerHTML = '<canvas tabindex="0"></canvas><div class="legend"></div><div class="msg"></div>';
    [this.cv, this.lg, this.msg] = root.children; this.ctx = this.cv.getContext('2d');
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(root);
    this.bind(); this.resize(); this.load();
    this.offRe = () => this.catchUp(); Feed.reconnectHooks.add(this.offRe);
    this.clock = setInterval(() => this.redraw(), 1000);
  }
  destroy() { this.token++; this.unsubAll(); this.ro.disconnect(); clearInterval(this.clock); clearTimeout(this.runT); Feed.reconnectHooks.delete(this.offRe); this.dead = true; this.root.remove(); }
  unsubAll() { this.subs.forEach(f => f()); this.subs = []; this.cmp.forEach(c => c.off && c.off()); this.cmp.clear(); }

  // ---------- data ----------
  get n() { return this.replay ? Math.min(this.replay.n, this.d.t.length) : this.d.t.length; }
  get ms() { return TF[this.cfg.tf]; }
  get transformed() { return !!TRANSFORM[this.cfg.type]; }
  async load() {
    const tk = ++this.token; this.unsubAll();
    this.raw = emptyBars(); this.d = this.raw; this.results.clear(); this.htf.clear(); this.fund = null; this.box = null; this.replay = null; this.noMore = false; this.loading = true; this.auto = true; this.sel = this.draft = null; this.shift = 0;
    this.app.onReplay(this); this.legend(); this.setMsg(this.app.tr('Loading…'));
    const { symbol, tf } = this.cfg;
    try {
      const rows = await Feed.klines(symbol, tf); if (tk !== this.token) return;
      if (!rows.length) throw new Error('No data');
      this.appendRaw(rows); this.rebuild(); this.loading = false; this.right = this.d.t.length + 6; this.setMsg('');
      let dec = 0; for (const r of rows.slice(-60)) for (let i = 1; i < 5; i++) dec = Math.max(dec, (r[i].replace(/0+$/, '').split('.')[1] || '').length);
      this.prec = Math.max(dec, 2);
      this.subs.push(Feed.stream(symbol, 'kline_' + tf, m => this.tick(m.k)));
      if (isFut(symbol)) this.subs.push(Feed.stream(symbol, 'markPrice', m => { this.fund = { r: +m.r, T: +m.T, p: +m.p }; }));
      this.loadCompare(); this.runAll(); this.redraw(); this.app.onLoaded(this);
      await this.need(this.app.state.bt.bars);
    } catch (e) { if (tk === this.token) { this.loading = false; this.setMsg(this.app.tr('Could not load data') + ': ' + e.message, true); } }
  }
  setMsg(s, retry) { this.msg.textContent = s; if (retry) { const b = document.createElement('button'); b.textContent = this.app.tr('Try again'); b.onclick = () => this.load(); this.msg.append(b); } }
  appendRaw(rows) {
    const d = this.raw;
    for (const r of rows) {
      let i = d.t.length; if (i && r[0] < d.t[i - 1]) continue; if (i && r[0] === d.t[i - 1]) i--;
      d.t[i] = +r[0]; d.o[i] = +r[1]; d.h[i] = +r[2]; d.l[i] = +r[3]; d.c[i] = +r[4]; d.v[i] = +r[5];
    }
  }
  rebuild() {
    const t = this.cfg.type; this.ha = null;
    if (!TRANSFORM[t]) { this.d = this.raw; return; }
    if (!this.box) this.box = this.cfg.box > 0 ? +this.cfg.box : autoBox(this.raw);
    this.d = t === 'renko' ? renko(this.raw, this.box) : t === 'range' ? rangeBars(this.raw, this.box) : lineBreak(this.raw, clamp(this.cfg.lines | 0 || 3, 1, 10));
  }
  retype() { this.box = null; this.replay = null; this.app.onReplay(this); const was = this.right >= this.d.t.length - 1; this.rebuild(); this.results.clear(); if (was || this.transformed) this.right = this.d.t.length + 6; this.auto = true; this.legend(); this.runAll(); this.redraw(); }
  tick(k) {
    const r = this.raw, n0 = this.d.t.length, stick = this.right >= n0 - 1;
    if (r.t.length && k.t > r.t[r.t.length - 1] + this.ms * 1.5 && this.ms < 2592e6) return this.catchUp();
    const rawN = r.t.length; this.appendRaw([[k.t, k.o, k.h, k.l, k.c, k.v]]); if (this.transformed) this.rebuild(); else this.ha = null;
    const grown = this.d.t.length - n0;
    if (grown > 0 && !this.replay && stick) this.right += grown;
    if (r.t.length > rawN || grown > 0) this.runSoon(50); else if (!this.replay) this.runSoon(1500);
    this.redraw();
  }
  async catchUp() {
    if (!this.raw.t.length || this.catching) return; this.catching = true;
    const tk = this.token;
    try {
      const rows = await Feed.klines(this.cfg.symbol, this.cfg.tf); if (tk !== this.token) return;
      if (rows[0][0] > this.raw.t[this.raw.t.length - 1]) return this.load();
      const a = this.d.t.length; this.appendRaw(rows); this.rebuild(); if (this.right >= a - 1) this.right += this.d.t.length - a; this.runSoon(50); this.redraw();
    } catch (e) {} finally { this.catching = false; }
  }
  async older() {
    if (this.loading || this.noMore || !this.raw.t.length) return false;
    this.loading = true; const tk = this.token;
    try {
      const rows = await Feed.klines(this.cfg.symbol, this.cfg.tf, this.raw.t[0] - 1); if (tk !== this.token) return false;
      if (rows.length < 1000) this.noMore = true;
      if (!rows.length) return false;
      const cur = this.raw, before = this.d.t.length; this.raw = emptyBars(); this.appendRaw(rows);
      for (const f in cur) this.raw[f] = this.raw[f].concat(cur[f]);
      this.rebuild(); const k = this.d.t.length - before;
      this.right += k; if (this.replay) this.replay.n += k; this.shift += k;
      this.results.forEach(r => { r.off = (r.off || 0) + k; });
      this.loadCompare(true); this.runSoon(100); this.redraw(); return true;
    } catch (e) { return false; } finally { if (tk === this.token) this.loading = false; }
  }
  async need(bars) { const tk = this.token; while (tk === this.token && !this.dead && this.raw.t.length < bars && await this.older()); }

  // ---------- higher timeframes for security() ----------
  async ensureHTF(tf) {
    if (!TF[tf]) throw new Error('Unknown timeframe: ' + tf);
    if (TF[tf] <= this.ms) throw new Error(`Timeframe ${tf} must be higher than the chart timeframe (${this.cfg.tf})`);
    const sym = this.cfg.symbol, ms = TF[tf], soa = rows => ({ time: rows.map(r => +r[0]), open: rows.map(r => +r[1]), high: rows.map(r => +r[2]), low: rows.map(r => +r[3]), close: rows.map(r => +r[4]), volume: rows.map(r => +r[5]) });
    let h = this.htf.get(tf);
    if (!h || h.from > this.raw.t[0]) { const rows = await Feed.range(sym, tf, this.raw.t[0] - ms); h = { ...soa(rows), ms, from: this.raw.t[0], checked: Date.now() }; this.htf.set(tf, h); return; }
    const now = Date.now(), last = h.time[h.time.length - 1];
    if (now > last + ms && now - h.checked > 5000) {
      h.checked = now; const add = soa(await Feed.klines(sym, tf, undefined, 3));
      add.time.forEach((t, j) => { let i = h.time.length; if (t < h.time[i - 1]) return; if (t === h.time[i - 1]) i--; for (const f of ['time', 'open', 'high', 'low', 'close', 'volume']) h[f][i] = add[f][j]; });
    }
  }

  // ---------- compare symbols ----------
  async loadCompare(extend) {
    const want = new Set((this.cfg.compare || []).map(c => c.symbol)), tk = this.token;
    for (const [s, c] of this.cmp) if (!want.has(s)) { c.off && c.off(); this.cmp.delete(s); }
    for (const s of want) {
      let c = this.cmp.get(s); if (c && !extend) continue;
      if (!c) { c = { m: new Map() }; this.cmp.set(s, c); c.off = Feed.stream(s, 'kline_' + this.cfg.tf, m => { c.m.set(+m.k.t, +m.k.c); this.redraw(); }); }
      if (!this.raw.t.length) continue;
      Feed.range(s, this.cfg.tf, this.raw.t[0]).then(rows => { if (tk !== this.token) return; for (const r of rows) c.m.set(+r[0], +r[4]); c.err = null; this.redraw(); }).catch(e => { c.err = e.message; this.legend(); });
    }
    this.legend();
  }
  cmpAt(c, i) { const d = this.d; for (let k = i; k >= Math.max(0, i - 50); k--) { const v = c.m.get(d.t[k]); if (v != null) return v; } return NaN; }

  // ---------- scripts ----------
  bars() {
    const n = this.n, d = this.d, f = k => Float64Array.from(n === d.t.length ? d[k] : d[k].slice(0, n)), F = a => Float64Array.from(a), htf = {};
    for (const [tf, h] of this.htf) htf[tf] = { time: F(h.time), open: F(h.open), high: F(h.high), low: F(h.low), close: F(h.close), volume: F(h.volume), ms: h.ms };
    return { time: f('t'), open: f('o'), high: f('h'), low: f('l'), close: f('c'), volume: f('v'), ms: this.ms, htf };
  }
  runSoon(ms) { if (this.runT && ms >= this.runWait) return; clearTimeout(this.runT); this.runWait = ms; this.runT = setTimeout(() => { this.runT = 0; this.runAll(); }, ms); }
  async runAll() {
    if (!this.n || !this.cfg.scripts.length) { this.app.onResults(this); return; }
    const tk = this.token;
    await Promise.all([...this.htf.keys()].map(tf => this.ensureHTF(tf).catch(() => {})));
    if (tk !== this.token) return;
    const bars = this.bars(), base = this.shift;
    await Promise.all(this.cfg.scripts.map(async s => {
      const src = this.app.source(s.sid), job = b => this.app.engine.run(this.cfg.id + s.uid, { type: 'run', src, params: s.params, bars: b, cfg: this.app.state.bt });
      let r = src == null ? { error: { message: 'Script not found' } } : await job(bars);
      if (r && r.need && r.need.length) {
        try { await Promise.all(r.need.map(tf => this.ensureHTF(tf))); if (tk !== this.token) return; r = await job(this.bars()); if (r && r.need && r.need.length) r = { error: { message: 'Could not load ' + r.need.join(', ') } }; }
        catch (e) { r = { error: { message: e.message } }; }
      }
      if (!r || tk !== this.token || this.dead) return;
      const old = this.results.get(s.uid);
      if (r.error && old && old.plots) r.inputs = old.inputs;
      r.off = this.shift - base; this.results.set(s.uid, r);
      if (!old || old.title !== r.title || !!old.error !== !!r.error || (r.error && old.error.message !== r.error.message)) this.legend();
      if (r.signal && !this.replay) this.app.onSignal(this, s, r);
    }));
    if (tk === this.token) { this.app.onResults(this); this.redraw(); }
  }
  visibleScripts() { return this.cfg.scripts.filter(s => !s.hidden).map(s => ({ s, r: this.results.get(s.uid) })).filter(x => x.r && !x.r.error && x.r.plots); }

  // ---------- geometry ----------
  resize() {
    const r = this.root.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; if (!r.width) return;
    this.W = r.width; this.H = r.height; this.cv.width = Math.round(r.width * dpr); this.cv.height = Math.round(r.height * dpr); this.dpr = dpr; this.draw();
  }
  redraw() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }
  x(i) { return this.PW - (this.right - i) * this.barW; }
  iAt(x) { return this.right - (this.PW - x) / this.barW; }
  timeAt(i) { const t = this.d.t, n = t.length, k = Math.round(i); if (!n) return 0; return k < 0 ? t[0] + k * this.ms : k >= n ? t[n - 1] + (k - n + 1) * this.ms : t[k]; }
  indexOf(t) {
    const a = this.d.t, n = a.length; if (!n) return 0;
    if (t >= a[n - 1]) return n - 1 + (t - a[n - 1]) / this.ms; if (t <= a[0]) return (t - a[0]) / this.ms;
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; a[m] <= t ? lo = m : hi = m; }
    return a[hi] === a[lo] ? lo : lo + (t - a[lo]) / (a[hi] - a[lo]);
  }
  layout() {
    const subs = this.visibleScripts().filter(x => !x.r.overlay); this.PW = this.W - (this.W < 500 ? 58 : 76); this.PH = this.H - 24;
    const w = subs.map(x => x.s.h || 0.28), tot = 1 + w.reduce((a, b) => a + b, 0); let y = 0;
    this.panes = [{ main: true, w: 1 }, ...subs.map((x, i) => ({ ...x, w: w[i] }))];
    for (const p of this.panes) { p.y = Math.round(y); y += p.w / tot * this.PH; p.h = Math.round(y) - p.y; }
  }
  scale(p, lo, hi, log) {
    p.log = log && lo > 0; const f = p.log ? Math.log : x => x, g = p.log ? Math.exp : x => x; p.lo = lo; p.hi = hi;
    const a = f(lo), b = f(hi); p.yOf = v => p.y + p.h * (1 - (f(v) - a) / (b - a)); p.vAt = y => g(a + (1 - (y - p.y) / p.h) * (b - a));
  }

  // ---------- drawing ----------
  draw() {
    const { ctx, d } = this, th = this.app.theme, n = this.n; if (!this.W) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); ctx.fillStyle = th.bg; ctx.fillRect(0, 0, this.W, this.H); this.layout();
    ctx.font = '11px system-ui, "Segoe UI", sans-serif'; ctx.textBaseline = 'middle';
    if (!n) return;
    this.right = clamp(this.right, Math.min(5, n), this.d.t.length + this.PW / this.barW - 5);
    const i0 = Math.max(0, Math.floor(this.iAt(0))), i1 = Math.min(n - 1, Math.ceil(this.right)); this.i0 = i0; this.i1 = i1;
    if (i0 < 50 && !this.noMore && !this.loading) this.older();
    const type = this.cfg.type, K = type === 'heikin' ? this.heikin() : d, main = this.panes[0], vis = this.visibleScripts();
    // compare lines in price units of this symbol, anchored at the first visible bar
    this.cmpLines = [];
    if (this.cmp.size && !this.transformed) for (const [s, c] of this.cmp) {
      const b = this.cmpAt(c, i0); if (!(b > 0)) continue; const pts = [];
      for (let i = i0; i <= i1; i++) { const v = c.m.get(d.t[i]); if (v != null) pts.push([i, d.c[i0] * v / b]); }
      this.cmpLines.push({ s, pts, color: (this.cfg.compare.find(x => x.symbol === s) || {}).color || th.accent, pct: pts.length ? pts[pts.length - 1][1] / d.c[i0] - 1 : NaN });
    }
    this.pct = this.cmpLines.length ? d.c[i0] : null;

    if (this.auto || !this.range) {
      let lo = Infinity, hi = -Infinity;
      for (let i = i0; i <= i1; i++) { if (K.l[i] < lo) lo = K.l[i]; if (K.h[i] > hi) hi = K.h[i]; }
      const span0 = hi - lo;
      for (const { r } of vis) if (r.overlay) for (const p of r.plots) for (let i = i0; i <= i1; i++) { const v = p.data[i - p.offset - r.off]; if (v > hi && v < hi + span0) hi = v; if (v < lo && v > lo - span0) lo = v; }
      for (const c of this.cmpLines) for (const [, v] of c.pts) { if (v > hi) hi = v; if (v < lo) lo = v; }
      if (!(hi > lo)) { hi = (hi || 1) * 1.01; lo = (lo || 1) * 0.99; }
      if (this.cfg.log) { const k = (hi / lo) ** 0.08; hi *= k; lo /= k; } else { const k = (hi - lo) * 0.08; hi += k; lo -= k; }
      this.range = [lo, hi];
    }
    this.scale(main, ...this.range, this.cfg.log);
    for (const p of this.panes.slice(1)) {
      let lo = Infinity, hi = -Infinity;
      for (const q of p.r.plots) { for (let i = i0; i <= i1; i++) { const v = q.data[i - q.offset - p.r.off]; if (v < lo) lo = v; if (v > hi) hi = v; } if (q.style === 'histogram') { lo = Math.min(lo, 0); hi = Math.max(hi, 0); } }
      for (const q of p.r.hlines) { lo = Math.min(lo, q.price); hi = Math.max(hi, q.price); }
      if (!(hi > lo)) { lo = (Number.isFinite(lo) ? lo : 0) - 1; hi = lo + 2; }
      const k = (hi - lo) * 0.1; this.scale(p, lo - k, hi + k);
    }
    this.grid(th);
    for (const p of this.panes) {
      ctx.save(); ctx.beginPath(); ctx.rect(0, p.y, this.PW, p.h); ctx.clip();
      if (p.main) {
        if (this.cfg.volume) this.volume(th, p);
        if (this.cfg.profile) this.profile(th, p);
        for (const { r } of vis) if (r.overlay) for (const f of r.fills) this.fillBand(p, f, r.off);
        this.candles(K, type, th, p);
        for (const c of this.cmpLines) { ctx.beginPath(); c.pts.forEach(([i, v], k) => ctx[k ? 'lineTo' : 'moveTo'](this.x(i), p.yOf(v))); ctx.strokeStyle = c.color; ctx.lineWidth = 2; ctx.stroke(); }
        for (const { r } of vis) if (r.overlay) this.plots(p, r);
        for (const { r } of vis) { this.marks(p, r); if (r.test) this.trades(p, r, th); }
        this.drawings(p, th); this.overlayLines(p, th);
      } else { for (const f of p.r.fills) this.fillBand(p, f, p.r.off); this.plots(p, p.r); }
      ctx.restore();
    }
    this.axes(th, n, d); this.crosshair(th, K); this.legendValues(K, n);
  }
  heikin() {
    const d = this.d, n = d.t.length; let h = this.ha; if (h && h.n === n && h.lc === d.c[n - 1] && h.lh === d.h[n - 1] && h.ll === d.l[n - 1]) return h;
    h = { o: [], h: [], l: [], c: [], v: d.v, t: d.t, n, lc: d.c[n - 1], lh: d.h[n - 1], ll: d.l[n - 1] };
    for (let i = 0; i < n; i++) { h.c[i] = (d.o[i] + d.h[i] + d.l[i] + d.c[i]) / 4; h.o[i] = i ? (h.o[i - 1] + h.c[i - 1]) / 2 : (d.o[i] + d.c[i]) / 2; h.h[i] = Math.max(d.h[i], h.o[i], h.c[i]); h.l[i] = Math.min(d.l[i], h.o[i], h.c[i]); }
    return this.ha = h;
  }
  line(x1, y1, x2, y2, color, w = 1, dash) { const c = this.ctx; c.strokeStyle = color; c.lineWidth = w; c.setLineDash(dash || []); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.setLineDash([]); }
  fmtAxis(v, p) { return this.pct && p.main ? ((v / this.pct - 1) * 100).toFixed(Math.abs(p.hi - p.lo) / this.pct < 0.05 ? 2 : 1) + '%' : p.main ? fmtP(v, this.prec) : compact(Math.abs(v) < 1e-12 ? 0 : v); }
  priceTicks(p) {
    const out = [], cnt = Math.max(2, p.h / 46);
    if (p.log && p.hi / p.lo > 1.5) { for (let y = p.y + 20; y < p.y + p.h - 8; y += 46) { const v = p.vAt(y), s = niceStep(Math.abs(p.vAt(y - 23) - v)); const r = Math.round(v / s) * s; if (r > 0) out.push(r); } return out; }
    const st = niceStep((p.hi - p.lo) / cnt); for (let v = Math.ceil(p.lo / st) * st; v <= p.hi; v += st) out.push(v); return out;
  }
  timeTicks() {
    const H = 36e5, D = 864e5, steps = [6e4, 3e5, 9e5, 18e5, H, 3 * H, 6 * H, 12 * H, D, 2 * D, 4 * D, 7 * D, 14 * D, 'M', 'Q', 'Y'], out = [];
    const ms = this.transformed && this.n > 1 ? Math.max(this.ms, (this.d.t[this.n - 1] - this.d.t[0]) / this.n) : this.ms;
    const size = { M: 30 * D, Q: 91 * D, Y: 365 * D }, st = steps.find(s => (size[s] || s) >= ms && (size[s] || s) / ms * this.barW >= 85) || 'Y';
    const key = t => { const z = new Date(t); if (st === 'M') return z.getFullYear() * 12 + z.getMonth(); if (st === 'Q') return z.getFullYear() * 4 + Math.floor(z.getMonth() / 3); if (st === 'Y') return z.getFullYear(); return Math.floor((t - z.getTimezoneOffset() * 6e4) / st); };
    let lastX = -99; const a = Math.max(0, Math.floor(this.iAt(0))), b = Math.ceil(this.right);
    for (let i = a; i <= b; i++) {
      const t = this.timeAt(i), q = this.timeAt(i - 1); if (key(t) === key(q)) continue;
      const x = this.x(i); if (x - lastX < 55 || x > this.PW - 20) continue; lastX = x;
      const z = new Date(t), y = new Date(q);
      out.push([x, z.getFullYear() !== y.getFullYear() ? String(z.getFullYear()) : z.getDate() !== y.getDate() || z.getMonth() !== y.getMonth() || ms >= D ? (typeof st === 'string' ? MON[z.getMonth()] : `${z.getDate()} ${MON[z.getMonth()]}`) : `${pad2(z.getHours())}:${pad2(z.getMinutes())}`]);
    }
    return out;
  }
  grid(th) {
    this.tt = this.timeTicks(); for (const [x] of this.tt) this.line(Math.round(x) + .5, 0, Math.round(x) + .5, this.PH, th.grid);
    for (const p of this.panes) {
      p.ticks = this.priceTicks(p); if (p.main) for (const v of p.ticks) { const y = Math.round(p.yOf(v)) + .5; this.line(0, y, this.PW, y, th.grid); }
      else { for (const q of p.r.hlines) { const y = Math.round(p.yOf(q.price)) + .5; this.line(0, y, this.PW, y, q.color, 1, [4, 4]); } this.line(0, p.y + .5, this.W, p.y + .5, th.axis); }
    }
  }
  candles(K, type, th, p) {
    const { ctx, i0, i1 } = this, w = Math.max(1, Math.floor(this.barW * 0.72));
    if (type === 'line' || type === 'area') {
      ctx.beginPath(); for (let i = i0; i <= i1; i++) ctx[i === i0 ? 'moveTo' : 'lineTo'](this.x(i), p.yOf(K.c[i]));
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
      if (type === 'area') { ctx.lineTo(this.x(i1), p.y + p.h); ctx.lineTo(this.x(i0), p.y + p.h); ctx.globalAlpha = .1; ctx.fillStyle = th.accent; ctx.fill(); ctx.globalAlpha = 1; }
      return;
    }
    const boxes = this.transformed && type !== 'range';
    for (let i = i0; i <= i1; i++) {
      const up = K.c[i] >= K.o[i], col = up ? th.up : th.down, x = Math.round(this.x(i)), yo = p.yOf(K.o[i]), yc = p.yOf(K.c[i]), yh = p.yOf(K.h[i]), yl = p.yOf(K.l[i]);
      ctx.fillStyle = col;
      if (type === 'bars') { ctx.fillRect(x, yh, 1, Math.max(1, yl - yh)); if (w > 2) { ctx.fillRect(x - w / 2, yo, w / 2, 1); ctx.fillRect(x, yc, w / 2, 1); } continue; }
      const top = Math.min(yo, yc), h = Math.max(1, Math.abs(yc - yo)), l = x - Math.floor(w / 2);
      if (boxes) { ctx.fillRect(l, top, w, h); continue; }
      if (type === 'hollow' && up && w > 3) { ctx.fillRect(x, yh, 1, top - yh); ctx.fillRect(x, top + h, 1, yl - top - h); ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.strokeRect(l + .5, Math.round(top) + .5, w - 1, Math.max(1, Math.round(h) - 1)); }
      else { ctx.fillRect(x, yh, 1, Math.max(1, yl - yh)); if (w > 1) ctx.fillRect(l, top, w, h); }
    }
  }
  volume(th, p) {
    const { ctx, d, i0, i1 } = this; let m = 0; for (let i = i0; i <= i1; i++) if (d.v[i] > m) m = d.v[i]; if (!m) return;
    const w = Math.max(1, Math.floor(this.barW * 0.72)), H = p.h * 0.16; ctx.globalAlpha = .35;
    for (let i = i0; i <= i1; i++) { ctx.fillStyle = d.c[i] >= d.o[i] ? th.up : th.down; const h = d.v[i] / m * H; ctx.fillRect(Math.round(this.x(i)) - Math.floor(w / 2), p.y + p.h - h, w, h); }
    ctx.globalAlpha = 1;
  }
  profile(th, p) { // volume by price for the visible bars
    const { ctx, d, i0, i1 } = this, B = clamp(Math.floor(p.h / 7), 10, 80), up = new Float64Array(B), dn = new Float64Array(B), bin = v => clamp(Math.floor((p.yOf(v) - p.y) / p.h * B), 0, B - 1);
    for (let i = i0; i <= i1; i++) { const a = bin(d.h[i]), b = bin(d.l[i]), v = d.v[i] / (b - a + 1), t = d.c[i] >= d.o[i] ? up : dn; for (let k = a; k <= b; k++) t[k] += v; }
    let m = 0, poc = 0; for (let k = 0; k < B; k++) if (up[k] + dn[k] > m) { m = up[k] + dn[k]; poc = k; } if (!m) return;
    const W = this.PW * 0.22, h = p.h / B;
    for (let k = 0; k < B; k++) { const a = up[k] / m * W, b = dn[k] / m * W, y = p.y + k * h; ctx.globalAlpha = k === poc ? .6 : .28; ctx.fillStyle = th.up; ctx.fillRect(this.PW - a, y, a, h - 1); ctx.fillStyle = th.down; ctx.fillRect(this.PW - a - b, y, b, h - 1); }
    ctx.globalAlpha = 1; const y = p.y + (poc + .5) * h; this.line(0, y, this.PW, y, th.muted, 1, [2, 4]); ctx.fillStyle = th.muted; ctx.textAlign = 'left'; ctx.fillText('POC ' + fmtP(p.vAt(y), this.prec), 8, y - 8);
  }
  plots(p, r) {
    const { ctx } = this;
    for (const q of r.plots) {
      const off = q.offset + r.off, a = Math.max(0, Math.floor(this.iAt(0)) - off), b = Math.min(q.data.length - 1, Math.ceil(this.right) - off), multi = Array.isArray(q.color), col = i => multi ? q.color[i] : q.color;
      if (q.style === 'histogram') { const w = Math.max(1, Math.floor(this.barW * .6)), z = p.yOf(clamp(0, p.lo, p.hi)); for (let i = a; i <= b; i++) { const v = q.data[i]; if (v !== v) continue; const y = p.yOf(v); ctx.fillStyle = col(i); ctx.fillRect(Math.round(this.x(i + off)) - (w >> 1), Math.min(y, z), w, Math.max(1, Math.abs(y - z))); } continue; }
      if (q.style === 'dots') { for (let i = a; i <= b; i++) { const v = q.data[i]; if (v !== v) continue; ctx.fillStyle = col(i); ctx.beginPath(); ctx.arc(this.x(i + off), p.yOf(v), clamp(this.barW * .22, 1, q.width), 0, 7); ctx.fill(); } continue; }
      ctx.lineWidth = q.width; ctx.lineJoin = 'round'; let open = false, cur = null, ly = 0;
      const end = () => { if (open) { ctx.strokeStyle = cur; ctx.stroke(); } open = false; };
      for (let i = a; i <= b; i++) {
        const v = q.data[i]; if (v !== v) { end(); continue; }
        const x = this.x(i + off), y = p.yOf(v), c = col(i);
        if (open && c !== cur) { if (q.style !== 'step') ctx.lineTo(x, y); end(); }
        if (!open) { ctx.beginPath(); ctx.moveTo(x, y); open = true; cur = c; } else { if (q.style === 'step') ctx.lineTo(x, ly); ctx.lineTo(x, y); }
        ly = y;
      }
      end();
    }
    if (p.main) for (const q of r.hlines) { const y = p.yOf(q.price); this.line(0, y, this.PW, y, q.color, 1, [4, 4]); }
    for (const l of r.lines || []) {
      const x1 = this.x(l.i1 + r.off), y1 = p.yOf(l.p1); let x2 = this.x(l.i2 + r.off), y2 = p.yOf(l.p2);
      if (l.extend && x2 !== x1) { const k = (this.PW - x1) / (x2 - x1); if (k > 1) { y2 = y1 + (y2 - y1) * k; x2 = this.PW; } }
      this.line(x1, y1, x2, y2, l.color, l.width, l.dash ? [5, 4] : null);
    }
    ctx.textAlign = 'center';
    for (const l of r.labels || []) { const i = l.i + r.off; if (i < this.i0 - 2 || i > this.i1 + 2) continue; ctx.fillStyle = l.color; ctx.fillText(l.text, this.x(i), p.yOf(l.p) + (l.pos === 'below' ? 11 : -11)); }
  }
  fillBand(p, f, off0) {
    const { ctx } = this, off = f.offset + off0, a = Math.max(0, Math.floor(this.iAt(0)) - off), b = Math.min(f.a.length - 1, Math.ceil(this.right) - off);
    ctx.globalAlpha = .1; let s = -1, sign = 0;
    const flush = e => { if (s < 0) return; ctx.beginPath(); for (let i = s; i <= e; i++) ctx[i === s ? 'moveTo' : 'lineTo'](this.x(i + off), p.yOf(f.a[i])); for (let i = e; i >= s; i--) ctx.lineTo(this.x(i + off), p.yOf(f.b[i])); ctx.fillStyle = sign ? f.color : f.color2; ctx.fill(); s = -1; };
    for (let i = a; i <= b; i++) { if (f.a[i] !== f.a[i] || f.b[i] !== f.b[i]) { flush(i - 1); continue; } const g = f.a[i] >= f.b[i] ? 1 : 0; if (s >= 0 && g !== sign) flush(i); if (s < 0) { s = i; sign = g; } }
    flush(b); ctx.globalAlpha = 1;
  }
  tri(x, y, up, col) { const c = this.ctx, s = up ? 1 : -1; c.fillStyle = col; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 5, y + 8 * s); c.lineTo(x + 5, y + 8 * s); c.fill(); }
  marks(p, r) {
    for (const m of r.marks) for (const i0 of m.at) {
      const i = i0 + r.off; if (i < this.i0 || i > this.i1) continue; const lo = m.pos === 'below', x = this.x(i), y = lo ? p.yOf(this.d.l[i]) + 5 : p.yOf(this.d.h[i]) - 5;
      this.tri(x, y, lo, m.color); if (m.text && this.barW > 5) { this.ctx.textAlign = 'center'; this.ctx.fillText(m.text, x, y + (lo ? 16 : -16)); }
    }
  }
  trades(p, r, th) {
    const c = this.ctx, o = r.off, lab = this.barW > 5, used = new Map(); c.textAlign = 'center';
    const arrow = (i, buy, txt) => { if (i < this.i0 || i > this.i1) return; const x = this.x(i), y = buy ? p.yOf(this.d.l[i]) + 6 : p.yOf(this.d.h[i]) - 6; this.tri(x, y, buy, buy ? th.buy : th.sell); if (lab) { c.fillStyle = th.text; const k = i + (buy ? 'b' : 's'), m = used.get(k) || 0; used.set(k, m + 1); c.fillText(txt, x, y + (16 + m * 13) * (buy ? 1 : -1)); } };
    const list = r.test.open ? [...r.test.trades, r.test.open] : r.test.trades;
    for (const t of list) {
      const a = t.i1 + o, b = t.i2 == null ? null : t.i2 + o; if (a > this.i1 || (b != null && b < this.i0)) continue;
      if (b != null) { this.line(this.x(a), p.yOf(t.p1), this.x(b), p.yOf(t.p2), t.pnl > 0 ? th.up : th.down, 1.5, [3, 3]); arrow(b, t.dir < 0, (t.pct >= 0 ? '+' : '') + t.pct.toFixed(1) + '%'); }
      arrow(a, t.dir > 0, t.dir > 0 ? 'Long' : 'Short');
    }
  }
  tag(y, text, bg, fg = '#fff', h = 18) { const c = this.ctx; c.fillStyle = bg; c.fillRect(this.PW + 1, y - 9, this.W - this.PW - 1, h); c.fillStyle = fg; c.textAlign = 'left'; text.split('\n').forEach((s, k) => c.fillText(s, this.PW + 6, y + 1 + k * 13)); }
  axes(th, n, d) {
    const c = this.ctx, { PW, PH, W, H } = this; c.fillStyle = th.bg; c.fillRect(PW, 0, W - PW, H); c.fillRect(0, PH, W, H - PH);
    this.line(PW + .5, 0, PW + .5, PH, th.axis); this.line(0, PH + .5, W, PH + .5, th.axis);
    c.fillStyle = th.muted; c.textAlign = 'left';
    for (const p of this.panes) { if (!p.main) this.line(PW, p.y + .5, W, p.y + .5, th.axis); c.fillStyle = th.muted; for (const v of p.ticks) { const y = p.yOf(v); if (y > p.y + 7 && y < p.y + p.h - 6) c.fillText(this.fmtAxis(v, p), PW + 6, y); } }
    c.textAlign = 'center'; for (const [x, s] of this.tt) c.fillText(s, x, PH + 13);
    const p = this.panes[0], v = d.c[n - 1], y = p.yOf(v);
    for (const q of this.panes.slice(1)) for (const z of q.r.plots) { const val = z.data[z.data.length - 1], yy = q.yOf(val); if (val === val && z.style !== 'histogram' && yy > q.y && yy < q.y + q.h) { c.fillStyle = Array.isArray(z.color) ? z.color[z.color.length - 1] : z.color; c.fillRect(PW, yy - 1.5, 5, 3); } }
    for (const l of this.cmpLines) { const last = l.pts[l.pts.length - 1]; if (last) { const yy = p.yOf(last[1]); if (yy > 0 && yy < p.h) this.tag(yy, (l.pct >= 0 ? '+' : '') + (l.pct * 100).toFixed(2) + '%', l.color); } }
    if (y > 0 && y < p.h) {
      const col = v >= d.o[n - 1] ? th.up : th.down; this.line(0, Math.round(y) + .5, PW, Math.round(y) + .5, col, 1, [2, 3]); let s = this.pct ? this.fmtAxis(v, p) : fmtP(v, this.prec), left = this.raw.t[this.raw.t.length - 1] + this.ms - Date.now();
      const cd = !this.replay && left > 0 && this.ms < 2592e6; if (cd) { left = Math.floor(left / 1000); const dd = Math.floor(left / 86400), hh = Math.floor(left / 3600) % 24; s += '\n' + (dd ? `${dd}d ${hh}h` : (hh ? hh + ':' : '') + pad2(Math.floor(left / 60) % 60) + ':' + pad2(left % 60)); }
      this.tag(y, s, col, th.onMark, cd ? 32 : 18);
    }
  }
  crosshair(th) {
    let q = this.cross, y = null; const c = this.ctx;
    if (!q && this.app.syncT != null && this.app.syncFrom !== this) q = { x: this.x(Math.round(this.indexOf(this.app.syncT))) }; else if (q) y = q.y;
    if (!q || q.x > this.PW || q.x < 0) { if (!q || y == null) { this.hi = null; return; } }
    const i = Math.round(this.iAt(q.x)), x = Math.round(this.x(i)) + .5; this.hi = i;
    if (q.x <= this.PW) { this.line(x, 0, x, this.PH, th.muted, 1, [3, 3]); const s = fmtTime(this.timeAt(i), this.ms, true), w = c.measureText(s).width + 12, lx = clamp(x - w / 2, 0, this.PW - w); c.fillStyle = th.tag; c.fillRect(lx, this.PH + 2, w, 20); c.fillStyle = th.tagText; c.textAlign = 'left'; c.fillText(s, lx + 6, this.PH + 13); }
    if (y != null && y < this.PH) { this.line(0, Math.round(y) + .5, this.PW, Math.round(y) + .5, th.muted, 1, [3, 3]); const p = this.paneAt(y), v = p.vAt(y); this.tag(y, this.fmtAxis(v, p), th.tag, th.tagText); }
  }
  paneAt(y) { return this.panes.find(p => y >= p.y && y < p.y + p.h) || this.panes[0]; }
  overlayLines(p, th) { // alerts, paper positions and orders
    const c = this.ctx;
    for (const l of this.app.chartLines(this.cfg.symbol)) {
      const y = p.yOf(l.price); if (y < p.y - 20 || y > p.y + p.h + 20) continue; const col = th[l.color] || l.color;
      this.line(0, y, this.PW, y, col, 1, l.dash ? [6, 3] : null);
      const w = c.measureText(l.text).width + 12; c.fillStyle = col; c.fillRect(this.PW - w - 4, y - 9, w, 18); c.fillStyle = th.onMark; c.textAlign = 'left'; c.fillText(l.text, this.PW - w + 2, y + 1);
    }
  }

  // ---------- user drawings ----------
  get list() { return this.app.state.drawings[this.cfg.symbol] || (this.app.state.drawings[this.cfg.symbol] = []); }
  px(q) { const p = this.panes[0]; return { x: this.x(this.indexOf(q.t)), y: p.yOf(q.p) }; }
  far(s, e) { const dx = e.x - s.x, dy = e.y - s.y, L = Math.hypot(dx, dy) || 1, k = 6000 / L; return [s.x + dx * k, s.y + dy * k]; }
  fibLevels(g) { const z = g.pts; return g.type === 'fib' ? FIB.map(f => [f, z[1].p + (z[0].p - z[1].p) * f]) : FIBX.map(f => [f, z[2].p + (z[1].p - z[0].p) * f]); }
  segs(g) { // line segments used for hit-testing and drawing
    const a = g.pts.map(q => this.px(q)), [s, e, f] = a, W = this.PW;
    if (a.length < (TOOLS[g.type] || 2)) return a.slice(1).map((q, k) => [a[k].x, a[k].y, q.x, q.y]);
    switch (g.type) {
      case 'hline': return [[0, s.y, W, s.y]]; case 'vline': return [[s.x, 0, s.x, this.panes[0].h]];
      case 'ray': return [[s.x, s.y, ...this.far(s, e)]]; case 'xline': return [[...this.far(e, s), ...this.far(s, e)]];
      case 'text': return [[s.x, s.y - 8, s.x + (g.tw || 40), s.y - 8], [s.x, s.y + 8, s.x + (g.tw || 40), s.y + 8]];
      case 'brush': return a.slice(1).map((q, k) => [a[k].x, a[k].y, q.x, q.y]);
      case 'position': { const x2 = a[1].x; return [[s.x, s.y, x2, s.y], [s.x, a[1].y, x2, a[1].y], [s.x, a[2].y, x2, a[2].y]]; }
      case 'channel': { const dx = e.x - s.x, dy = e.y - s.y; return [[s.x, s.y, e.x, e.y], [f.x, f.y, f.x + dx, f.y + dy]]; }
      case 'pitchfork': { const m = { x: (e.x + f.x) / 2, y: (e.y + f.y) / 2 }, dx = m.x - s.x, dy = m.y - s.y, ext = q => { const k = 6000 / (Math.hypot(dx, dy) || 1); return [q.x, q.y, q.x + dx * k, q.y + dy * k]; }; return [ext(s), ext(e), ext(f), [e.x, e.y, f.x, f.y]]; }
      case 'fib': case 'fibext': { const x1 = g.type === 'fib' ? Math.min(s.x, e.x) : f.x, x2 = g.type === 'fib' ? Math.max(s.x, e.x) : f.x + Math.max(60, Math.abs(e.x - s.x)); return [...this.fibLevels(g).map(([, v]) => { const y = this.panes[0].yOf(v); return [x1, y, x2, y]; }), ...a.slice(1).map((q, k) => [a[k].x, a[k].y, q.x, q.y])]; }
      case 'rect': case 'measure': return [[s.x, s.y, e.x, s.y], [e.x, s.y, e.x, e.y], [e.x, e.y, s.x, e.y], [s.x, e.y, s.x, s.y]];
      default: return [[s.x, s.y, e.x, e.y]];
    }
  }
  hit(x, y) {
    if (y > this.panes[0].h || x > this.PW) return null; const L = this.list, tol = this.touch ? 14 : 7;
    for (let k = L.length - 1; k >= 0; k--) {
      const g = L[k]; if (g.hidden) continue;
      const hs = g.type === 'brush' ? -1 : g.pts.findIndex(q => { const a = this.px(q); return Math.hypot(a.x - x, a.y - y) < tol + 2; }); if (hs >= 0) return { g, h: hs };
      for (const [a, b, c, d] of this.segs(g)) { const l2 = (c - a) ** 2 + (d - b) ** 2, t = l2 ? clamp(((x - a) * (c - a) + (y - b) * (d - b)) / l2, 0, 1) : 0; if (Math.hypot(a + t * (c - a) - x, b + t * (d - b) - y) < tol) return { g, h: -1 }; }
    }
    return null;
  }
  drawings(p, th) {
    const c = this.ctx, all = this.draft ? [...this.list, this.draft] : this.list;
    for (const g of all) {
      if (g.hidden) continue;
      const a = g.pts.map(q => this.px(q)), [s, e, f] = a, col = g.color || th.accent, z = g.pts, w = g.width || 2, dash = g.dash ? [6, 4] : null, done = a.length >= (TOOLS[g.type] || 2); c.textAlign = 'left';
      const box = (x1, y1, x2, y2, cc, al) => { c.globalAlpha = al; c.fillStyle = cc; c.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)); c.globalAlpha = 1; };
      const label = (txt, x, y, bg) => { const tw = c.measureText(txt).width + 10; c.fillStyle = bg; c.fillRect(x, y - 9, tw, 18); c.fillStyle = th.onMark; c.fillText(txt, x + 5, y + 1); };
      const poly = (pts, cc, al) => { c.globalAlpha = al; c.fillStyle = cc; c.beginPath(); pts.forEach(([x, y], k) => c[k ? 'lineTo' : 'moveTo'](x, y)); c.fill(); c.globalAlpha = 1; };
      if (g.type === 'text') { c.font = '600 14px system-ui, "Noto Sans Sinhala", "Nirmala UI", sans-serif'; c.fillStyle = col; c.fillText(g.text, s.x, s.y); g.tw = c.measureText(g.text).width; c.font = '11px system-ui, "Segoe UI", sans-serif'; }
      else if ((g.type === 'fib' || g.type === 'fibext') && done) { for (const [k, v] of this.fibLevels(g)) { const y = p.yOf(v), x1 = g.type === 'fib' ? Math.min(s.x, e.x) : f.x, x2 = g.type === 'fib' ? Math.max(s.x, e.x) : f.x + Math.max(60, Math.abs(e.x - s.x)); this.line(x1, y, x2, y, col, 1.5, dash); c.fillStyle = th.text; c.fillText(`${k}  (${fmtP(v, this.prec)})`, x1 + 4, y - 8); } if (g.type === 'fib') box(s.x, s.y, e.x, e.y, col, .06); a.slice(1).forEach((q, k) => this.line(a[k].x, a[k].y, q.x, q.y, th.muted, 1, [3, 3])); }
      else if (g.type === 'measure' && done) { const up = z[1].p >= z[0].p, cc = up ? th.up : th.down; box(s.x, s.y, e.x, e.y, cc, .15); const df = z[1].p - z[0].p, bars = Math.round(this.indexOf(z[1].t) - this.indexOf(z[0].t)); label(`${df >= 0 ? '+' : ''}${fmtP(df, this.prec)}  (${(df / z[0].p * 100).toFixed(2)}%)  ${bars} bars`, Math.min(s.x, e.x), Math.min(s.y, e.y) - 12, cc); }
      else if (g.type === 'position' && a[2]) {
        const x2 = a[1].x, d = z[1].p > z[0].p ? 1 : -1, rw = Math.abs(z[1].p - z[0].p), rk = Math.abs(z[0].p - z[2].p); box(s.x, s.y, x2, a[1].y, th.up, .18); box(s.x, s.y, x2, a[2].y, th.down, .18); this.line(s.x, s.y, x2, s.y, th.text, 1.5);
        label(`Target ${fmtP(z[1].p, this.prec)} (${(rw / z[0].p * 100).toFixed(2)}%)`, s.x, a[1].y - 10 * d, th.up); label(`Stop ${fmtP(z[2].p, this.prec)} (${(rk / z[0].p * 100).toFixed(2)}%)`, s.x, a[2].y + 10 * d, th.down); label(`${d > 0 ? 'Long' : 'Short'}  R:R ${rk ? (rw / rk).toFixed(2) : '–'}`, s.x, s.y, th.axisStrong);
      } else {
        const sg = this.segs(g);
        if (done && g.type === 'rect') box(s.x, s.y, e.x, e.y, col, .08);
        if (done && g.type === 'channel') { const [[x1, y1, x2, y2], [x3, y3, x4, y4]] = sg; poly([[x1, y1], [x2, y2], [x4, y4], [x3, y3]], col, .08); this.line((x1 + x3) / 2, (y1 + y3) / 2, (x2 + x4) / 2, (y2 + y4) / 2, col, 1, [4, 4]); }
        for (const [x1, y1, x2, y2] of sg) this.line(x1, y1, x2, y2, col, w, dash);
        if (done && g.type === 'arrow') { const ang = Math.atan2(e.y - s.y, e.x - s.x), L = 10 + w * 2; c.fillStyle = col; c.beginPath(); c.moveTo(e.x, e.y); c.lineTo(e.x - L * Math.cos(ang - .45), e.y - L * Math.sin(ang - .45)); c.lineTo(e.x - L * Math.cos(ang + .45), e.y - L * Math.sin(ang + .45)); c.fill(); }
        if (g.type === 'hline') { c.fillStyle = col; c.fillText(fmtP(z[0].p, this.prec), 8, s.y - 8); }
      }
      if ((g === this.sel || g === this.draft) && g.type !== 'brush') for (const q of a) { c.fillStyle = th.bg; c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.arc(q.x, q.y, 5, 0, 7); c.fill(); c.stroke(); }
      if (g === this.sel && g.lock) { c.fillStyle = th.muted; c.fillText('🔒', a[0].x + 8, a[0].y - 12); }
    }
  }
  point(x, y) {
    const i = Math.round(this.iAt(x)), p = this.panes[0]; let v = p.vAt(clamp(y, 0, p.h));
    if (this.app.state.magnet && i >= 0 && i < this.n) { let best = 14; for (const k of ['o', 'h', 'l', 'c']) { const dy = Math.abs(p.yOf(this.d[k][i]) - y); if (dy < best) { best = dy; v = this.d[k][i]; } } }
    return { t: this.timeAt(this.iAt(x)), p: v };
  }
  finish() {
    const g = this.draft; this.draft = null; this.app.pushUndo(this.cfg.symbol);
    if (g.type === 'text') { this.app.askText('', txt => { if (txt) { g.text = txt; this.list.push(g); this.app.changedDrawings(); } }); this.app.setTool(null); return; }
    this.list.push(g); this.sel = g; if (!this.app.state.keepTool) this.app.setTool(null); this.app.changedDrawings();
  }

  // ---------- input ----------
  bind() {
    const cv = this.cv, at = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', e => {
      cv.focus({ preventScroll: true }); this.app.activate(this); if (e.button) return; this.touch = e.pointerType !== 'mouse';
      const q = at(e); cv.setPointerCapture(e.pointerId); this.ptrs.set(e.pointerId, q); if (!this.n) return;
      if (this.ptrs.size === 2) { const [a, b] = [...this.ptrs.values()]; this.draft = null; this.drag = { k: 'pinch', d: Math.abs(a.x - b.x) || 1, w: this.barW, i: this.iAt((a.x + b.x) / 2) }; return; }
      const sep = this.panes.findIndex((p, k) => k && Math.abs(q.y - p.y) < 5), tool = this.app.tool;
      if (sep > 0) this.drag = { k: 'sep', y: q.y, p: this.panes[sep], h: this.panes[sep].w, m: this.panes[0].h };
      else if (q.x > this.PW && q.y < this.panes[0].h) this.drag = { k: 'scale', y: q.y, r: [...this.range] };
      else if (this.replay && this.replay.pick) { this.setReplay(Math.round(this.iAt(q.x)) + 1); }
      else if (tool && q.y < this.panes[0].h) {
        const pt = this.point(q.x, q.y), need = TOOLS[tool], d = this.draft;
        if (d) { d.pts[d.pts.length - 1] = pt; if (d.pts.length >= need) this.finish(); else d.pts.push({ ...pt }); }
        else if (tool === 'brush') { this.draft = { type: 'brush', pts: [pt], color: this.app.state.drawColor, width: 2 }; this.drag = { k: 'brush', x: q.x, y: q.y }; }
        else {
          this.draft = { type: tool, pts: need >= 2 ? [pt, { ...pt }] : [pt], color: this.app.state.drawColor };
          if (tool === 'position') { const [lo, hi] = this.range, k = (hi - lo) * .12; this.draft.pts = [pt, { t: this.timeAt(this.iAt(q.x) + 140 / this.barW), p: pt.p + k * 1.6 }, { t: pt.t, p: pt.p - k }]; }
          if (need === 1) this.finish(); else this.drag = { k: 'draw', x: q.x, y: q.y };
        }
      } else {
        const h = this.hit(q.x, q.y); this.sel = h && h.g;
        this.drag = h && !h.g.lock ? { k: 'move', ...h, from: this.point(q.x, q.y), x: q.x, y: q.y, orig: JSON.parse(JSON.stringify(h.g.pts)) } : { k: 'pan', x: q.x, y: q.y, right: this.right, r: [...this.range], lo: this.panes[0].log };
      }
      this.redraw();
    });
    cv.addEventListener('pointermove', e => {
      const q = at(e); if (this.ptrs.has(e.pointerId)) this.ptrs.set(e.pointerId, q); const g = this.drag; if (!this.n) return;
      this.cross = q; this.app.syncT = q.x < this.PW ? this.timeAt(this.iAt(q.x)) : null; this.app.syncFrom = this; this.app.syncRedraw(this);
      if (g && g.k === 'pinch' && this.ptrs.size === 2) { const [a, b] = [...this.ptrs.values()]; this.barW = clamp(g.w * Math.abs(a.x - b.x) / g.d, .5, 80); this.right = g.i + (this.PW - (a.x + b.x) / 2) / this.barW; }
      else if (g && g.k === 'pan') {
        this.right = g.right - (q.x - g.x) / this.barW;
        if (!this.auto) { const p = this.panes[0], f = (q.y - g.y) / p.h; if (g.lo) { const k = (g.r[1] / g.r[0]) ** f; this.range = [g.r[0] * k, g.r[1] * k]; } else { const k = (g.r[1] - g.r[0]) * f; this.range = [g.r[0] + k, g.r[1] + k]; } }
      } else if (g && g.k === 'scale') { this.auto = false; const k = Math.exp((q.y - g.y) / 200); if (this.cfg.log) { const m = Math.sqrt(g.r[0] * g.r[1]), h = Math.sqrt(g.r[1] / g.r[0]) ** k; this.range = [m / h, m * h]; } else { const m = (g.r[0] + g.r[1]) / 2, h = (g.r[1] - g.r[0]) / 2 * k; this.range = [m - h, m + h]; } }
      else if (g && g.k === 'sep') { g.p.s.h = clamp(g.h - (q.y - g.y) / g.m, .1, 1.5); }
      else if (g && g.k === 'brush') { if (Math.hypot(q.x - g.x, q.y - g.y) > 3) { this.draft.pts.push(this.point(q.x, q.y)); g.x = q.x; g.y = q.y; } }
      else if (g && g.k === 'draw') this.draft.pts[this.draft.pts.length - 1] = this.point(q.x, q.y);
      else if (g && g.k === 'move') {
        if (!g.moved && Math.hypot(q.x - g.x, q.y - g.y) < 3) return; if (!g.moved) { this.app.pushUndo(this.cfg.symbol); g.moved = true; }
        const now = this.point(q.x, q.y), di = this.indexOf(now.t) - this.indexOf(g.from.t);
        if (g.h >= 0) { g.g.pts[g.h] = now; if (g.g.type === 'position' && g.h !== 1) { const o = g.h ? 0 : 2; g.g.pts[o].t = now.t; } }
        else g.g.pts = g.orig.map(o => ({ t: this.timeAt(this.indexOf(o.t) + di), p: o.p + now.p - g.from.p }));
      } else if (!g) {
        if (this.draft) this.draft.pts[this.draft.pts.length - 1] = this.point(q.x, q.y);
        const sep = this.panes.some((p, k) => k && Math.abs(q.y - p.y) < 5); cv.style.cursor = sep ? 'row-resize' : q.x > this.PW ? 'ns-resize' : !this.app.tool && this.hit(q.x, q.y) ? 'pointer' : 'crosshair';
      }
      this.redraw();
    });
    const up = e => {
      this.ptrs.delete(e.pointerId); const g = this.drag; this.drag = null;
      if (g && g.k === 'brush' && this.draft) { if (this.draft.pts.length > 1) this.finish(); else this.draft = null; }
      if (g && g.k === 'draw' && this.draft && this.ptrs.size === 0) { const q = at(e); if (Math.hypot(q.x - g.x, q.y - g.y) > 6) { if (this.draft.pts.length >= TOOLS[this.draft.type]) this.finish(); else this.draft.pts.push({ ...this.draft.pts[this.draft.pts.length - 1] }); } }
      if (g && g.k === 'move' && g.moved) this.app.changedDrawings(); if (g && g.k === 'sep') this.app.save();
      if (e.pointerType !== 'mouse') { this.cross = null; this.app.syncT = null; } this.redraw();
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => { if (this.drag) return; this.cross = null; this.app.syncT = null; this.app.syncRedraw(this); this.redraw(); });
    cv.addEventListener('dblclick', e => { const q = at(e); if (q.x > this.PW) { this.auto = true; this.redraw(); return; } const h = this.hit(q.x, q.y); if (h) this.app.drawingDlg(this, h.g); });
    cv.addEventListener('wheel', e => {
      e.preventDefault(); if (!this.n) return; const q = at(e), k = e.deltaMode === 1 ? 30 : 1;
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) this.right += (e.deltaX || e.deltaY) * k / this.barW;
      else this.zoom(Math.exp(-clamp(e.deltaY * k, -120, 120) * .0016), q.x);
      this.redraw();
    }, { passive: false });
    cv.addEventListener('contextmenu', e => { e.preventDefault(); this.app.activate(this); if (!this.n) return; const q = at(e), h = this.hit(q.x, q.y); if (h) this.sel = h.g; this.redraw(); this.app.menu(this, e.clientX, e.clientY, this.panes[0].vAt(clamp(q.y, 0, this.panes[0].h)), h && h.g, this.timeAt(this.iAt(q.x))); });
  }
  zoom(f, x = this.PW) { const i = this.iAt(x); this.barW = clamp(this.barW * f, .5, 80); this.right = i + (this.PW - x) / this.barW; this.redraw(); }
  reset() { this.auto = true; this.barW = 8; this.right = this.n + 6; this.redraw(); }
  goTo(t) { const i = this.indexOf(t); this.auto = true; this.right = i + this.PW / this.barW / 2; this.redraw(); }

  // ---------- replay ----------
  setReplay(n) { const s = Math.max(30, Math.min(n, this.d.t.length)); this.replay = { n: s, pick: false }; this.right = s + 6; this.runAll(); this.redraw(); this.app.onReplay(this); }
  step() { if (!this.replay || this.replay.pick) return false; if (this.replay.n >= this.d.t.length) return false; const st = this.right >= this.replay.n - 1; this.replay.n++; if (st) this.right++; this.runSoon(30); this.redraw(); return true; }
  stopReplay() { this.replay = null; this.right = this.d.t.length + 6; this.runAll(); this.redraw(); this.app.onReplay(this); }

  // ---------- legend ----------
  legend() {
    const T = this.app.tr, tp = this.transformed ? ` <span>${esc({ renko: 'Renko', range: 'Range', linebreak: 'Line break' }[this.cfg.type])}${this.cfg.type !== 'linebreak' && this.box ? ' ' + esc(fmtP(this.box, this.prec)) : ''}</span>` : '';
    this.lg.innerHTML = `<div class="lg-main"><b>${esc(this.cfg.symbol)}</b> <span>${esc(this.cfg.tf)}</span>${tp} <span class="ohlc"></span> <span class="fund"></span></div>` +
      [...this.cmp.keys()].map(s => `<div class="lg-row" data-cmp="${esc(s)}"><span class="lg-name"><u style="background:${esc((this.cfg.compare.find(x => x.symbol === s) || {}).color || '#888')}"></u>${esc(s)}</span><span class="vals"></span>${this.cmp.get(s).err ? `<span class="err">${esc(this.cmp.get(s).err)}</span>` : ''}${this.transformed ? `<span class="err">${esc(T('Compare works with time-based charts only'))}</span>` : ''}<span class="lg-btn"><button data-a="uncmp" title="${esc(T('Remove'))}" aria-label="${esc(T('Remove'))}">✕</button></span></div>`).join('') +
      this.cfg.scripts.map(s => {
        const r = this.results.get(s.uid), name = r && r.title || scriptMeta(this.app.source(s.sid)).title;
        return `<div class="lg-row${s.hidden ? ' off' : ''}" data-u="${esc(s.uid)}"><button data-a="set" class="lg-name" title="${esc(T('Settings'))}">${esc(name)}</button><span class="vals"></span>${r && r.error ? `<span class="err">${esc(r.error.message)}</span>` : ''}<span class="lg-btn"><button data-a="hide" title="${esc(T('Show / hide'))}" aria-label="${esc(T('Show / hide'))}">${s.hidden ? '◌' : '◉'}</button><button data-a="code" title="${esc(T('Open code'))}" aria-label="${esc(T('Open code'))}">{ }</button><button data-a="del" title="${esc(T('Remove'))}" aria-label="${esc(T('Remove'))}">✕</button></span></div>`;
      }).join('');
    this.lg.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; this.app.activate(this); if (b.dataset.a === 'uncmp') return this.app.removeCompare(this, b.closest('[data-cmp]').dataset.cmp); this.app.scriptAction(this, b.closest('[data-u]').dataset.u, b.dataset.a); };
    this.lgH = null; this.redraw();
  }
  legendValues(K, n) {
    const i = this.hi != null && this.hi >= 0 && this.hi < n ? this.hi : n - 1, el = this.lg.querySelector('.ohlc'); if (!el) return;
    const ch = i ? (this.d.c[i] / this.d.c[i - 1] - 1) * 100 : 0, f = x => fmtP(x, this.prec);
    const html = `<i>O</i> ${f(K.o[i])} <i>H</i> ${f(K.h[i])} <i>L</i> ${f(K.l[i])} <i>C</i> ${f(K.c[i])} <span class="${ch >= 0 ? 'up' : 'down'}">${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%</span> <i>Vol</i> ${compact(this.d.v[i])}`;
    if (this.lgH !== html) el.innerHTML = this.lgH = html;
    const fe = this.lg.querySelector('.fund');
    if (fe && this.fund) { let left = Math.max(0, Math.floor((this.fund.T - Date.now()) / 1000)); const s = `<i>Funding</i> <span class="${this.fund.r >= 0 ? 'up' : 'down'}">${(this.fund.r * 100).toFixed(4)}%</span> ${pad2(Math.floor(left / 3600))}:${pad2(Math.floor(left / 60) % 60)}:${pad2(left % 60)} <i>Mark</i> ${f(this.fund.p)}`; if (fe.innerHTML !== s) fe.innerHTML = s; }
    for (const row of this.lg.querySelectorAll('[data-cmp]')) { const c = this.cmp.get(row.dataset.cmp), v = row.querySelector('.vals'); if (!c) continue; const b = this.cmpAt(c, this.i0), x = this.cmpAt(c, i), s = b > 0 && x > 0 ? `${x} <span class="${x >= b ? 'up' : 'down'}">${x >= b ? '+' : ''}${((x / b - 1) * 100).toFixed(2)}%</span>` : ''; if (v.innerHTML !== s) v.innerHTML = s; }
    for (const row of this.lg.querySelectorAll('[data-u]')) {
      const r = this.results.get(row.dataset.u), v = row.querySelector('.vals'), s = this.cfg.scripts.find(z => z.uid === row.dataset.u);
      const p = this.panes.find(z => z.s === s), top = p ? p.y + 4 + 'px' : ''; if (row.style.top !== top) { row.style.top = top; row.classList.toggle('sub', !!p); }
      if (!r || r.error || !r.plots || s.hidden) { v.textContent = ''; continue; }
      v.innerHTML = r.plots.slice(0, 5).map(q => { const j = i - r.off - q.offset, x = q.data[j], c = Array.isArray(q.color) ? q.color[j] : q.color; return x === x && x != null ? `<span title="${esc(q.title)}"><u style="background:${esc(c)}"></u>${r.overlay ? f(x) : compact(x)}</span>` : ''; }).join('');
    }
  }
}
