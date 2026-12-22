/* Canvas chart: candles, panes, indicators, drawings, trade markers, replay. No dependencies. */
'use strict';
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pad2 = x => String(x).padStart(2, '0');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function compact(x) {
  if (x == null || x !== x) return '–';
  const a = Math.abs(x);
  if (a >= 1e12) return (x / 1e12).toFixed(2) + 'T'; if (a >= 1e9) return (x / 1e9).toFixed(2) + 'B'; if (a >= 1e6) return (x / 1e6).toFixed(2) + 'M'; if (a >= 1e4) return (x / 1e3).toFixed(2) + 'K';
  return a >= 1 || a === 0 ? x.toFixed(2) : x.toPrecision(3).replace(/e.*/, m => m);
}
const fmtP = (x, d) => x == null || x !== x ? '–' : x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
function fmtTime(t, ms, full) {
  const d = new Date(t), day = `${pad2(d.getDate())} ${MON[d.getMonth()]}` + (full || ms >= 864e5 ? ` ${d.getFullYear()}` : '');
  return ms >= 864e5 ? day : `${day} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function niceStep(raw) { const p = 10 ** Math.floor(Math.log10(raw)), m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; }

const TOOLS = { // number of points each drawing needs
  trend: 2, ray: 2, hline: 1, vline: 1, rect: 2, fib: 2, measure: 2, position: 1, text: 1,
};
const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

class Chart {
  constructor(root, cfg, app) {
    Object.assign(this, { root, cfg, app, barW: 8, right: 0, auto: true, range: null, cross: null, sel: null, draft: null, ptrs: new Map(), results: new Map(), replay: null, prec: 2, loading: false, noMore: false, token: 0 });
    this.d = { t: [], o: [], h: [], l: [], c: [], v: [] };
    root.innerHTML = '<canvas tabindex="0"></canvas><div class="legend"></div><div class="msg"></div>';
    [this.cv, this.lg, this.msg] = root.children; this.ctx = this.cv.getContext('2d');
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(root);
    this.bind(); this.resize(); this.load();
    this.offRe = () => this.catchUp(); Feed.reconnectHooks.add(this.offRe);
    this.clock = setInterval(() => this.redraw(), 1000);
  }
  destroy() { this.token++; this.unsub && this.unsub(); this.ro.disconnect(); clearInterval(this.clock); clearTimeout(this.runT); Feed.reconnectHooks.delete(this.offRe); this.dead = true; this.root.remove(); }

  // ---------- data ----------
  get n() { return this.replay ? Math.min(this.replay.n, this.d.t.length) : this.d.t.length; }
  get ms() { return TF[this.cfg.tf]; }
  async load() {
    const tk = ++this.token; this.unsub && this.unsub(); this.unsub = null;
    this.d = { t: [], o: [], h: [], l: [], c: [], v: [] }; this.results.clear(); this.replay = null; this.noMore = false; this.loading = true; this.auto = true; this.sel = this.draft = null;
    this.app.onReplay(this); this.legend(); this.setMsg(this.app.tr('Loading…'));
    const { symbol, tf } = this.cfg;
    try {
      const rows = await Feed.klines(symbol, tf); if (tk !== this.token) return;
      this.append(rows); this.loading = false; this.right = this.d.t.length + 6; this.setMsg('');
      let dec = 0; for (const r of rows.slice(-60)) for (let i = 1; i < 5; i++) dec = Math.max(dec, (r[i].replace(/0+$/, '').split('.')[1] || '').length);
      this.prec = Math.max(dec, 2);
      this.unsub = Feed.sub(`${symbol.toLowerCase()}@kline_${tf}`, m => this.tick(m.k));
      this.runAll(); this.redraw(); this.app.onLoaded(this);
      await this.need(this.app.state.bt.bars);
    } catch (e) { if (tk === this.token) { this.loading = false; this.setMsg(this.app.tr('Could not load data') + ': ' + e.message, true); } }
  }
  setMsg(s, retry) { this.msg.textContent = s; if (retry) { const b = document.createElement('button'); b.textContent = this.app.tr('Try again'); b.onclick = () => this.load(); this.msg.append(b); } }
  append(rows) {
    const d = this.d;
    for (const r of rows) {
      let i = d.t.length; if (i && r[0] < d.t[i - 1]) continue; if (i && r[0] === d.t[i - 1]) i--;
      d.t[i] = +r[0]; d.o[i] = +r[1]; d.h[i] = +r[2]; d.l[i] = +r[3]; d.c[i] = +r[4]; d.v[i] = +r[5];
    }
    this.ha = null;
  }
  tick(k) {
    const d = this.d, n0 = d.t.length, stick = this.right >= n0 - 1;
    if (n0 && k.t > d.t[n0 - 1] + this.ms * 1.5 && this.ms < 2592e6) return this.catchUp();
    this.append([[k.t, k.o, k.h, k.l, k.c, k.v]]);
    if (d.t.length > n0) { if (stick && !this.replay) this.right++; this.runSoon(50); } else if (!this.replay) this.runSoon(1500);
    this.redraw();
  }
  async catchUp() {
    if (!this.d.t.length || this.catching) return; this.catching = true;
    const tk = this.token;
    try { const rows = await Feed.klines(this.cfg.symbol, this.cfg.tf); if (tk !== this.token) return; if (rows[0][0] > this.d.t[this.d.t.length - 1]) return this.load(); const a = this.d.t.length; this.append(rows); if (this.right >= a - 1) this.right += this.d.t.length - a; this.runSoon(50); this.redraw(); }
    catch (e) {} finally { this.catching = false; }
  }
  async older() {
    if (this.loading || this.noMore || !this.d.t.length) return false;
    this.loading = true; const tk = this.token;
    try {
      const rows = await Feed.klines(this.cfg.symbol, this.cfg.tf, this.d.t[0] - 1); if (tk !== this.token) return false;
      if (rows.length < 1000) this.noMore = true;
      if (!rows.length) return false;
      const cur = this.d; this.d = { t: [], o: [], h: [], l: [], c: [], v: [] }; this.append(rows);
      const k = this.d.t.length; for (const f in cur) this.d[f] = this.d[f].concat(cur[f]);
      this.ha = null; this.right += k; if (this.replay) this.replay.n += k; this.shift = (this.shift || 0) + k;
      this.results.forEach(r => { r.off = (r.off || 0) + k; });
      this.runSoon(100); this.redraw(); return true;
    } catch (e) { return false; } finally { if (tk === this.token) this.loading = false; }
  }
  async need(bars) { const tk = this.token; while (tk === this.token && !this.dead && this.d.t.length < bars && await this.older()); }

  // ---------- scripts ----------
  bars() { const n = this.n, d = this.d, f = k => Float64Array.from(n === d.t.length ? d[k] : d[k].slice(0, n)); return { time: f('t'), open: f('o'), high: f('h'), low: f('l'), close: f('c'), volume: f('v') }; }
  runSoon(ms) { if (this.runT && ms >= this.runWait) return; clearTimeout(this.runT); this.runWait = ms; this.runT = setTimeout(() => { this.runT = 0; this.runAll(); }, ms); }
  async runAll() {
    if (!this.n || !this.cfg.scripts.length) { this.app.onResults(this); return; }
    const bars = this.bars(), tk = this.token, base = this.shift || 0;
    await Promise.all(this.cfg.scripts.map(async s => {
      const src = this.app.source(s.sid);
      const r = src == null ? { error: { message: 'Script not found' } } : await this.app.engine.run(this.cfg.id + s.uid, { type: 'run', src, params: s.params, bars, cfg: this.app.state.bt });
      if (!r || tk !== this.token || this.dead) return;
      const old = this.results.get(s.uid);
      if (r.error && old && old.plots) r.inputs = old.inputs;
      r.off = (this.shift || 0) - base; this.results.set(s.uid, r);
      if (!old || old.title !== r.title || !!old.error !== !!r.error || (r.error && old.error.message !== r.error.message)) this.legend();
      if (r.signal && !this.replay) this.app.onSignal(this, s, r);
    }));
    if (tk === this.token) { this.app.onResults(this); this.redraw(); }
  }
  visibleScripts() { return this.cfg.scripts.filter(s => !s.hidden).map(s => ({ s, r: this.results.get(s.uid) })).filter(x => x.r && !x.r.error); }

  // ---------- geometry ----------
  resize() {
    const r = this.root.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; if (!r.width) return;
    this.W = r.width; this.H = r.height; this.cv.width = Math.round(r.width * dpr); this.cv.height = Math.round(r.height * dpr); this.dpr = dpr; this.draw();
  }
  redraw() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }
  x(i) { return this.PW - (this.right - i) * this.barW; }
  iAt(x) { return this.right - (this.PW - x) / this.barW; }
  timeAt(i) { const t = this.d.t, n = t.length, k = Math.round(i); return k < 0 ? t[0] + k * this.ms : k >= n ? t[n - 1] + (k - n + 1) * this.ms : t[k]; }
  indexOf(t) {
    const a = this.d.t, n = a.length; if (!n) return 0;
    if (t >= a[n - 1]) return n - 1 + (t - a[n - 1]) / this.ms; if (t <= a[0]) return (t - a[0]) / this.ms;
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; a[m] <= t ? lo = m : hi = m; }
    return lo + (t - a[lo]) / (a[hi] - a[lo]);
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

    if (this.auto || !this.range) {
      let lo = Infinity, hi = -Infinity;
      for (let i = i0; i <= i1; i++) { if (K.l[i] < lo) lo = K.l[i]; if (K.h[i] > hi) hi = K.h[i]; }
      const span0 = hi - lo;
      for (const { r } of vis) if (r.overlay) for (const p of r.plots) for (let i = i0; i <= i1; i++) { const v = p.data[i - p.offset - r.off]; if (v > hi && v < hi + span0) hi = v; if (v < lo && v > lo - span0) lo = v; }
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
        for (const { r } of vis) if (r.overlay) this.plots(p, r);
        for (const { r } of vis) { this.marks(p, r); if (r.test) this.trades(p, r, th); }
        this.drawings(p, th); this.alertLines(p, th);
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
  priceTicks(p) {
    const out = [], cnt = Math.max(2, p.h / 46);
    if (p.log && p.hi / p.lo > 1.5) { for (let y = p.y + 20; y < p.y + p.h - 8; y += 46) { const v = p.vAt(y), s = niceStep(Math.abs(p.vAt(y - 23) - v)); const r = Math.round(v / s) * s; if (r > 0) out.push(r); } return out; }
    const st = niceStep((p.hi - p.lo) / cnt); for (let v = Math.ceil(p.lo / st) * st; v <= p.hi; v += st) out.push(v); return out;
  }
  timeTicks() {
    const H = 36e5, D = 864e5, steps = [6e4, 3e5, 9e5, 18e5, H, 3 * H, 6 * H, 12 * H, D, 2 * D, 4 * D, 7 * D, 14 * D, 'M', 'Q', 'Y'], ms = this.ms, out = [];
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
    const { ctx, i0, i1 } = this, w = Math.max(1, Math.floor(this.barW * 0.72)), base = p.y + p.h;
    if (type === 'line' || type === 'area') {
      ctx.beginPath(); for (let i = i0; i <= i1; i++) ctx[i === i0 ? 'moveTo' : 'lineTo'](this.x(i), p.yOf(K.c[i]));
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
      if (type === 'area') { ctx.lineTo(this.x(i1), base); ctx.lineTo(this.x(i0), base); ctx.globalAlpha = .1; ctx.fillStyle = th.accent; ctx.fill(); ctx.globalAlpha = 1; }
      return;
    }
    for (let i = i0; i <= i1; i++) {
      const up = K.c[i] >= K.o[i], col = up ? th.up : th.down, x = Math.round(this.x(i)), yo = p.yOf(K.o[i]), yc = p.yOf(K.c[i]), yh = p.yOf(K.h[i]), yl = p.yOf(K.l[i]);
      ctx.fillStyle = col;
      if (type === 'bars') { ctx.fillRect(x, yh, 1, Math.max(1, yl - yh)); if (w > 2) { ctx.fillRect(x - w / 2, yo, w / 2, 1); ctx.fillRect(x, yc, w / 2, 1); } continue; }
      const top = Math.min(yo, yc), h = Math.max(1, Math.abs(yc - yo)), l = x - Math.floor(w / 2);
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
    for (const p of this.panes) { if (!p.main) this.line(PW, p.y + .5, W, p.y + .5, th.axis); c.fillStyle = th.muted; for (const v of p.ticks) { const y = p.yOf(v); if (y > p.y + 7 && y < p.y + p.h - 6) c.fillText(p.main ? fmtP(v, this.prec) : compact(Math.abs(v) < 1e-12 ? 0 : v), PW + 6, y); } }
    c.textAlign = 'center'; for (const [x, s] of this.tt) c.fillText(s, x, PH + 13);
    const p = this.panes[0], v = d.c[n - 1], y = p.yOf(v);
    for (const q of this.panes.slice(1)) for (const z of q.r.plots) { const val = z.data[z.data.length - 1], yy = q.yOf(val); if (val === val && z.style !== 'histogram' && yy > q.y && yy < q.y + q.h) { c.fillStyle = Array.isArray(z.color) ? z.color[z.color.length - 1] : z.color; c.fillRect(PW, yy - 1.5, 5, 3); } }
    if (y > 0 && y < p.h) {
      const col = v >= d.o[n - 1] ? th.up : th.down; this.line(0, Math.round(y) + .5, PW, Math.round(y) + .5, col, 1, [2, 3]); let s = fmtP(v, this.prec), left = d.t[n - 1] + this.ms - Date.now();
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
    if (y != null && y < this.PH) { this.line(0, Math.round(y) + .5, this.PW, Math.round(y) + .5, th.muted, 1, [3, 3]); const p = this.paneAt(y), v = p.vAt(y); this.tag(y, p.main ? fmtP(v, this.prec) : compact(v), th.tag, th.tagText); }
  }
  paneAt(y) { return this.panes.find(p => y >= p.y && y < p.y + p.h) || this.panes[0]; }
  alertLines(p, th) { for (const a of this.app.state.alerts) if (a.on && a.symbol === this.cfg.symbol) { const y = p.yOf(a.price); this.line(0, y, this.PW, y, th.warn, 1, [6, 3]); this.ctx.fillStyle = th.warn; this.ctx.textAlign = 'right'; this.ctx.fillText('⏰ ' + fmtP(a.price, this.prec), this.PW - 6, y - 8); } }

  // ---------- drawings ----------
  get list() { return this.app.state.drawings[this.cfg.symbol] || (this.app.state.drawings[this.cfg.symbol] = []); }
  px(q) { const p = this.panes[0]; return { x: this.x(this.indexOf(q.t)), y: p.yOf(q.p) }; }
  segs(g) { // line segments used for hit-testing
    const a = g.pts.map(q => this.px(q)), [s, e] = a, W = this.PW;
    switch (g.type) {
      case 'hline': return [[0, s.y, W, s.y]]; case 'vline': return [[s.x, 0, s.x, this.panes[0].h]];
      case 'ray': return [[s.x, s.y, ...this.far(s, e)]]; case 'text': return [[s.x, s.y, s.x + (g.tw || 40), s.y]];
      case 'position': { const x2 = a[1].x; return [[s.x, s.y, x2, s.y], [s.x, a[1].y, x2, a[1].y], [s.x, a[2].y, x2, a[2].y]]; }
      case 'fib': return [...FIB.map(f => { const y = this.px({ t: g.pts[0].t, p: g.pts[1].p + (g.pts[0].p - g.pts[1].p) * f }).y; return [Math.min(s.x, e.x), y, Math.max(s.x, e.x), y]; }), [s.x, s.y, e.x, e.y]];
      case 'rect': case 'measure': return [[s.x, s.y, e.x, s.y], [e.x, s.y, e.x, e.y], [e.x, e.y, s.x, e.y], [s.x, e.y, s.x, s.y]];
      default: return [[s.x, s.y, e.x, e.y]];
    }
  }
  far(s, e) { const dx = e.x - s.x, dy = e.y - s.y, L = Math.hypot(dx, dy) || 1, k = 6000 / L; return [s.x + dx * k, s.y + dy * k]; }
  hit(x, y) {
    if (y > this.panes[0].h || x > this.PW) return null; const L = this.list, tol = this.touch ? 14 : 7;
    for (let k = L.length - 1; k >= 0; k--) {
      const g = L[k], hs = g.pts.findIndex(q => { const a = this.px(q); return Math.hypot(a.x - x, a.y - y) < tol + 2; }); if (hs >= 0) return { g, h: hs };
      for (const [a, b, c, d] of this.segs(g)) { const l2 = (c - a) ** 2 + (d - b) ** 2, t = l2 ? clamp(((x - a) * (c - a) + (y - b) * (d - b)) / l2, 0, 1) : 0; if (Math.hypot(a + t * (c - a) - x, b + t * (d - b) - y) < tol) return { g, h: -1 }; }
    }
    return null;
  }
  drawings(p, th) {
    const c = this.ctx, all = this.draft ? [...this.list, this.draft] : this.list;
    for (const g of all) {
      const a = g.pts.map(q => this.px(q)), [s, e] = a, col = g.color || th.accent, z = g.pts; c.textAlign = 'left';
      const box = (x1, y1, x2, y2, cc, al) => { c.globalAlpha = al; c.fillStyle = cc; c.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)); c.globalAlpha = 1; };
      const label = (txt, x, y, bg) => { const w = c.measureText(txt).width + 10; c.fillStyle = bg; c.fillRect(x, y - 9, w, 18); c.fillStyle = th.onMark; c.fillText(txt, x + 5, y + 1); };
      if (g.type === 'text') { c.font = '600 14px system-ui, "Noto Sans Sinhala", "Nirmala UI", sans-serif'; c.fillStyle = col; c.fillText(g.text, s.x, s.y); g.tw = c.measureText(g.text).width; c.font = '11px system-ui, "Segoe UI", sans-serif'; }
      else if (g.type === 'fib' && e) { for (const f of FIB) { const v = z[1].p + (z[0].p - z[1].p) * f, y = p.yOf(v), x1 = Math.min(s.x, e.x), x2 = Math.max(s.x, e.x); this.line(x1, y, x2, y, col, 1.5); c.fillStyle = th.text; c.fillText(`${f}  (${fmtP(v, this.prec)})`, x1 + 4, y - 8); } box(s.x, s.y, e.x, e.y, col, .06); this.line(s.x, s.y, e.x, e.y, th.muted, 1, [3, 3]); }
      else if (g.type === 'measure' && e) { const up = z[1].p >= z[0].p, cc = up ? th.up : th.down; box(s.x, s.y, e.x, e.y, cc, .15); const df = z[1].p - z[0].p, bars = Math.round(this.indexOf(z[1].t) - this.indexOf(z[0].t)); label(`${df >= 0 ? '+' : ''}${fmtP(df, this.prec)}  (${(df / z[0].p * 100).toFixed(2)}%)  ${bars} bars`, Math.min(s.x, e.x), Math.min(s.y, e.y) - 12, cc); }
      else if (g.type === 'position' && a[2]) {
        const x2 = a[1].x, d = z[1].p > z[0].p ? 1 : -1, rw = Math.abs(z[1].p - z[0].p), rk = Math.abs(z[0].p - z[2].p); box(s.x, s.y, x2, a[1].y, th.up, .18); box(s.x, s.y, x2, a[2].y, th.down, .18); this.line(s.x, s.y, x2, s.y, th.text, 1.5);
        label(`Target ${fmtP(z[1].p, this.prec)} (${(rw / z[0].p * 100).toFixed(2)}%)`, s.x, a[1].y - 10 * d, th.up); label(`Stop ${fmtP(z[2].p, this.prec)} (${(rk / z[0].p * 100).toFixed(2)}%)`, s.x, a[2].y + 10 * d, th.down); label(`${d > 0 ? 'Long' : 'Short'}  R:R ${rk ? (rw / rk).toFixed(2) : '–'}`, s.x, s.y, th.axisStrong);
      } else for (const [x1, y1, x2, y2] of e || a.length === 1 ? this.segs(g) : []) { if (g.type === 'rect') box(s.x, s.y, e.x, e.y, col, .03); this.line(x1, y1, x2, y2, col, 2); if (g.type === 'hline') { c.fillStyle = col; c.fillText(fmtP(z[0].p, this.prec), 8, y1 - 8); } }
      if (g === this.sel || g === this.draft) for (const q of a) { c.fillStyle = th.bg; c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.arc(q.x, q.y, 5, 0, 7); c.fill(); c.stroke(); }
    }
  }
  point(x, y) {
    const i = Math.round(this.iAt(x)), p = this.panes[0]; let v = p.vAt(clamp(y, 0, p.h));
    if (this.app.state.magnet && i >= 0 && i < this.n) { let best = 14; for (const k of ['o', 'h', 'l', 'c']) { const dy = Math.abs(p.yOf(this.d[k][i]) - y); if (dy < best) { best = dy; v = this.d[k][i]; } } }
    return { t: this.timeAt(i), p: v };
  }
  finish() {
    const g = this.draft; this.draft = null; this.app.pushUndo(this.cfg.symbol);
    if (g.type === 'text') { this.app.askText('', txt => { if (txt) { g.text = txt; this.list.push(g); this.app.changedDrawings(); } }); this.app.setTool(null); return; }
    this.list.push(g); this.sel = g; this.app.setTool(null); this.app.changedDrawings();
  }

  // ---------- input ----------
  bind() {
    const cv = this.cv, at = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', e => {
      cv.focus({ preventScroll: true }); this.app.activate(this); if (e.button) return; this.touch = e.pointerType !== 'mouse';
      const q = at(e); cv.setPointerCapture(e.pointerId); this.ptrs.set(e.pointerId, q); if (!this.n) return;
      if (this.ptrs.size === 2) { const [a, b] = [...this.ptrs.values()]; this.drag = { k: 'pinch', d: Math.abs(a.x - b.x) || 1, w: this.barW, i: this.iAt((a.x + b.x) / 2) }; return; }
      const sep = this.panes.findIndex((p, k) => k && Math.abs(q.y - p.y) < 5), tool = this.app.tool;
      if (sep > 0) this.drag = { k: 'sep', y: q.y, p: this.panes[sep], h: this.panes[sep].w, m: this.panes[0].h };
      else if (q.x > this.PW && q.y < this.panes[0].h) this.drag = { k: 'scale', y: q.y, r: [...this.range] };
      else if (this.replay && this.replay.pick) { this.setReplay(Math.round(this.iAt(q.x)) + 1); }
      else if (tool && q.y < this.panes[0].h) {
        const pt = this.point(q.x, q.y);
        if (this.draft) { this.draft.pts[1] = pt; this.finish(); }
        else {
          this.draft = { type: tool, pts: TOOLS[tool] === 2 ? [pt, { ...pt }] : [pt], color: this.app.state.drawColor };
          if (tool === 'position') { const [lo, hi] = this.range, k = (hi - lo) * .12; this.draft.pts = [pt, { t: this.timeAt(this.iAt(q.x) + 140 / this.barW), p: pt.p + k * 1.6 }, { t: pt.t, p: pt.p - k }]; }
          if (TOOLS[tool] === 1) this.finish(); else this.drag = { k: 'draw', x: q.x, y: q.y };
        }
      } else {
        const h = this.hit(q.x, q.y); this.sel = h && h.g;
        this.drag = h ? { k: 'move', ...h, from: this.point(q.x, q.y), x: q.x, y: q.y, orig: JSON.parse(JSON.stringify(h.g.pts)) } : { k: 'pan', x: q.x, y: q.y, right: this.right, r: [...this.range], lo: this.panes[0].log };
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
      else if (g && g.k === 'draw') this.draft.pts[1] = this.point(q.x, q.y);
      else if (g && g.k === 'move') {
        if (!g.moved && Math.hypot(q.x - g.x, q.y - g.y) < 3) return; if (!g.moved) { this.app.pushUndo(this.cfg.symbol); g.moved = true; }
        const now = this.point(q.x, q.y), di = this.indexOf(now.t) - this.indexOf(g.from.t);
        if (g.h >= 0) { g.g.pts[g.h] = now; if (g.g.type === 'position' && g.h !== 1) { const o = g.h ? 0 : 2; g.g.pts[o].t = now.t; } }
        else g.g.pts = g.orig.map(o => ({ t: this.timeAt(this.indexOf(o.t) + di), p: o.p + now.p - g.from.p }));
      } else if (!g) {
        if (this.draft) this.draft.pts[1] = this.point(q.x, q.y);
        const sep = this.panes.some((p, k) => k && Math.abs(q.y - p.y) < 5); cv.style.cursor = sep ? 'row-resize' : q.x > this.PW ? 'ns-resize' : !this.app.tool && this.hit(q.x, q.y) ? 'pointer' : 'crosshair';
      }
      this.redraw();
    });
    const up = e => {
      this.ptrs.delete(e.pointerId); const g = this.drag; this.drag = null;
      if (g && g.k === 'draw' && this.draft && this.ptrs.size === 0) { const q = at(e); if (Math.hypot(q.x - g.x, q.y - g.y) > 6) this.finish(); }
      if (g && g.k === 'move' && g.moved) this.app.changedDrawings(); if (g && g.k === 'sep') this.app.save();
      if (e.pointerType !== 'mouse') { this.cross = null; this.app.syncT = null; } this.redraw();
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => { if (this.drag) return; this.cross = null; this.app.syncT = null; this.app.syncRedraw(this); this.redraw(); });
    cv.addEventListener('dblclick', e => { const q = at(e); if (q.x > this.PW) { this.auto = true; this.redraw(); } });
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
    const T = this.app.tr;
    this.lg.innerHTML = `<div class="lg-main"><b>${esc(this.cfg.symbol)}</b> <span>${esc(this.cfg.tf)}</span> <span class="ohlc"></span></div>` + this.cfg.scripts.map(s => {
      const r = this.results.get(s.uid), name = r && r.title || scriptMeta(this.app.source(s.sid)).title;
      return `<div class="lg-row${s.hidden ? ' off' : ''}" data-u="${esc(s.uid)}"><button data-a="set" class="lg-name" title="${esc(T('Settings'))}">${esc(name)}</button><span class="vals"></span>${r && r.error ? `<span class="err">${esc(r.error.message)}</span>` : ''}<span class="lg-btn"><button data-a="hide" title="${esc(T('Show / hide'))}" aria-label="${esc(T('Show / hide'))}">${s.hidden ? '◌' : '◉'}</button><button data-a="code" title="${esc(T('Open code'))}" aria-label="${esc(T('Open code'))}">{ }</button><button data-a="del" title="${esc(T('Remove'))}" aria-label="${esc(T('Remove'))}">✕</button></span></div>`;
    }).join('');
    this.lg.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; this.app.activate(this); this.app.scriptAction(this, b.closest('[data-u]').dataset.u, b.dataset.a); };
    this.redraw();
  }
  legendValues(K, n) {
    const i = this.hi != null && this.hi >= 0 && this.hi < n ? this.hi : n - 1, el = this.lg.querySelector('.ohlc'); if (!el) return;
    const ch = i ? (this.d.c[i] / this.d.c[i - 1] - 1) * 100 : 0, f = x => fmtP(x, this.prec);
    const html = `<i>O</i> ${f(K.o[i])} <i>H</i> ${f(K.h[i])} <i>L</i> ${f(K.l[i])} <i>C</i> ${f(K.c[i])} <span class="${ch >= 0 ? 'up' : 'down'}">${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%</span> <i>Vol</i> ${compact(this.d.v[i])}`;
    if (this.lgH !== html) el.innerHTML = this.lgH = html; else if (!el.innerHTML) el.innerHTML = html;
    for (const row of this.lg.querySelectorAll('[data-u]')) {
      const r = this.results.get(row.dataset.u), v = row.querySelector('.vals'), s = this.cfg.scripts.find(z => z.uid === row.dataset.u);
      const p = this.panes.find(z => z.s === s), top = p ? p.y + 4 + 'px' : ''; if (row.style.top !== top) { row.style.top = top; row.classList.toggle('sub', !!p); }
      if (!r || r.error || s.hidden) { v.textContent = ''; continue; }
      v.innerHTML = r.plots.slice(0, 5).map(q => { const j = i - r.off - q.offset, x = q.data[j], c = Array.isArray(q.color) ? q.color[j] : q.color; return x === x && x != null ? `<span title="${esc(q.title)}"><u style="background:${esc(c)}"></u>${r.overlay ? f(x) : compact(x)}</span>` : ''; }).join('');
    }
  }
}
