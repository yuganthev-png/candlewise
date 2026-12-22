/* App shell: toolbar, dialogs, watchlist, alerts, strategy tester, optimizer, script editor. */
'use strict';
const $ = id => document.getElementById(id), KEY = 'openchart.v1';
const uid = () => Math.random().toString(36).slice(2, 9);
const newChart = (symbol, tf = '1h') => ({ id: uid(), symbol, tf, type: 'candles', log: false, volume: true, profile: false, scripts: [], compare: [], box: 0, lines: 3 });
const CHART_TYPES = [['candles', 'Candles'], ['hollow', 'Hollow candles'], ['heikin', 'Heikin Ashi'], ['bars', 'Bars'], ['line', 'Line'], ['area', 'Area'], ['renko', 'Renko'], ['range', 'Range bars'], ['linebreak', 'Line break']];
const CMP_COLORS = ['#e76624', '#00a888', '#d28e05', '#e24d8b'];
const DEFAULTS = () => ({
  lang: /^si\b/i.test(navigator.language || '') ? 'si' : 'en', theme: 'dark', up: '#0aa88a', down: '#eb6263', layout: 'l1', active: 0,
  charts: [{ ...newChart('BTCUSDT'), scripts: [{ uid: uid(), sid: 'ma', params: {} }, { uid: uid(), sid: 'rsi', params: {} }] }, newChart('ETHUSDT'), newChart('SOLUSDT'), newChart('BNBUSDT')],
  watch: ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'LINKUSDT'], alerts: [], drawings: {}, scripts: [], draft: null,
  bt: { capital: 10000, fee: 0.1, slip: 0.05, size: 100, side: 'both', bars: 3000 }, magnet: false, drawColor: '#338ced', tab: null, side: innerWidth > 820, sideTab: 'watch',
  paper: Paper.fresh(), scan: { ex: 'binance', market: 'spot', top: 60, tf: '1h', sid: 'scan', filter: '' }, layouts: [], templates: [],
});
const ICON = {
  cursor: '<path d="M5 3l10 7-5 1-2 5z"/>', trend: '<path d="M4 16L16 4"/><circle cx="4" cy="16" r="1.5"/><circle cx="16" cy="4" r="1.5"/>', ray: '<path d="M4 16L18 2"/><circle cx="4" cy="16" r="1.5"/><circle cx="10" cy="10" r="1.5"/>',
  hline: '<path d="M2 10h16"/><circle cx="10" cy="10" r="1.5"/>', vline: '<path d="M10 2v16"/><circle cx="10" cy="10" r="1.5"/>', rect: '<path d="M3 5h14v10H3z"/>', fib: '<path d="M3 4h14M3 9h14M3 12h14M3 16h14"/>',
  measure: '<path d="M10 3v14M6 7l4-4 4 4M6 13l4 4 4-4"/>', position: '<path d="M3 3h14v8H3zM3 11h14v6H3z"/><path d="M10 8V5M8.500 6.500L10 5l1.500 1.500"/>', text: '<path d="M4 5V4h12v1M10 4v12M8 16h4"/>',
  xline: '<path d="M2 18L18 2"/><circle cx="7" cy="13" r="1.5"/><circle cx="13" cy="7" r="1.5"/>', arrow: '<path d="M4 16L15 5M9 5h6v6"/>', channel: '<path d="M2 12L12 4M8 18l10-8"/><circle cx="2" cy="12" r="1.2"/><circle cx="12" cy="4" r="1.2"/><circle cx="8" cy="18" r="1.2"/>',
  pitchfork: '<path d="M3 17L10 10M10 10l7-7M6 6l8 8M10 10l4 4"/><circle cx="3" cy="17" r="1.5"/>', fibext: '<path d="M3 4h14M3 8h14M3 12h14M3 16h14M2 17l4-6 3 3"/>', brush: '<path d="M3 15c3-1 3-6 6-6s2 5 5 4 3-6 3-6"/>',
  magnet: '<path d="M5 3v7a5 5 0 0010 0V3h-3v7a2 2 0 01-4 0V3zM5 6h3M12 6h3"/>', undo: '<path d="M7 4L3 8l4 4M3 8h8a5 5 0 010 9H8"/>', trash: '<path d="M3 5h14M8 5V3h4v2M5 5l1 12h8l1-12"/>',
};
const TOOLBAR = [['cursor', 'Cursor'], ['trend', 'Trend line'], ['ray', 'Ray'], ['xline', 'Extended line'], ['arrow', 'Arrow'], ['hline', 'Horizontal line'], ['vline', 'Vertical line'], ['channel', 'Parallel channel'], ['pitchfork', 'Pitchfork'], ['rect', 'Rectangle'], ['fib', 'Fibonacci'], ['fibext', 'Fib extension'], ['measure', 'Measure'], ['position', 'Long / short position'], ['text', 'Text'], ['brush', 'Brush']];

const app = {
  engine: new Engine(), opt: new Engine(), charts: [], tool: null, undo: [], prices: new Map(), syncT: null,
  tr(s) { return app.state.lang === 'si' && SI[s] || s; },

  // ---------- state ----------
  load() {
    let s = null; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    this.state = this.clean(s) || DEFAULTS();
  },
  clean(s) { // accept only the expected shape, so an old or damaged file cannot break the app
    if (!s || typeof s !== 'object' || !Array.isArray(s.charts)) return null;
    const d = DEFAULTS(), pick = (v, list, def) => list.includes(v) ? v : def, str = v => typeof v === 'string', col = (v, def) => /^#[0-9a-f]{6}$/i.test(v) ? v : def, arr = v => Array.isArray(v) ? v : [];
    const num = (v, def, a, b) => Number.isFinite(v) ? clamp(v, a, b) : def, o = { ...d };
    o.lang = pick(s.lang, ['si', 'en'], d.lang); o.theme = pick(s.theme, ['dark', 'light'], 'dark'); o.up = col(s.up, d.up); o.down = col(s.down, d.down); o.drawColor = col(s.drawColor, d.drawColor);
    o.layout = pick(s.layout, ['l1', 'l2', 'l2h', 'l4'], 'l1'); o.magnet = !!s.magnet; o.side = s.side !== false; o.sideTab = pick(s.sideTab, ['watch', 'analysis', 'alerts', 'trade', 'book', 'objects'], 'watch'); o.anLevels = !!s.anLevels; o.tab = pick(s.tab, ['test', 'opt', 'code', 'scan'], null);
    o.scripts = arr(s.scripts).filter(x => x && str(x.id) && str(x.src)).map(x => ({ id: x.id, src: x.src }));
    const chart = (x, c) => (!x || !str(x.symbol) || !TF[x.tf]) ? c : { id: uid(), symbol: x.symbol, tf: x.tf, type: pick(x.type, CHART_TYPES.map(t => t[0]), 'candles'), log: !!x.log, volume: x.volume !== false, profile: !!x.profile, box: num(x.box, 0, 0, 1e9), lines: num(x.lines, 3, 1, 10) | 0,
      compare: arr(x.compare).filter(z => z && str(z.symbol)).slice(0, 4).map((z, k) => ({ symbol: z.symbol, color: col(z.color, CMP_COLORS[k]) })),
      scripts: arr(x.scripts).filter(z => z && str(z.sid)).map(z => ({ uid: uid(), sid: z.sid, params: z.params && typeof z.params === 'object' ? z.params : {}, h: num(z.h, 0.28, .1, 1.5), hidden: !!z.hidden, alert: !!z.alert })) };
    this.cleanChart = chart;
    o.charts = d.charts.map((c, i) => chart(s.charts[i], c));
    o.layouts = arr(s.layouts).filter(l => l && str(l.name) && Array.isArray(l.charts)).slice(0, 50).map(l => ({ name: l.name.slice(0, 60), layout: pick(l.layout, ['l1', 'l2', 'l2h', 'l4'], 'l1'), charts: d.charts.map((c, i) => chart(l.charts[i], c)) }));
    o.templates = arr(s.templates).filter(t => t && str(t.name) && Array.isArray(t.scripts)).slice(0, 50).map(t => ({ name: t.name.slice(0, 60), scripts: t.scripts.filter(z => z && str(z.sid)).map(z => ({ sid: z.sid, params: z.params && typeof z.params === 'object' ? z.params : {} })) }));
    const sc = s.scan || {}; o.scan = { ex: pick(sc.ex, EXCHANGES.map(e => e[0]), 'binance'), market: pick(sc.market, ['spot', 'fut'], 'spot'), top: pick(sc.top, [30, 60, 100, 200], 60), tf: pick(sc.tf, ['15m', '1h', '4h', '1d', '1w'], '1h'), sid: str(sc.sid) ? sc.sid : 'scan', filter: str(sc.filter) ? sc.filter.slice(0, 60) : '' };
    const pp = s.paper || {}, fin = (v, def) => Number.isFinite(v) ? v : def;
    o.paper = { cash: fin(pp.cash, 10000), start: num(pp.start, 10000, 1, 1e12), lev: pick(pp.lev, [1, 2, 3, 5, 10], 1), realized: fin(pp.realized, 0), pos: {},
      orders: arr(pp.orders).filter(x => x && str(x.sym) && Number.isFinite(x.q) && x.price > 0 && ['limit', 'stop'].includes(x.type)).map(x => ({ id: uid(), sym: x.sym, q: x.q, price: x.price, type: x.type, reduce: !!x.reduce, oco: str(x.oco) ? x.oco : undefined, why: str(x.why) ? x.why : undefined })),
      hist: arr(pp.hist).filter(h => h && str(h.sym) && Number.isFinite(h.q) && Number.isFinite(h.px)).slice(0, 200).map(h => ({ t: fin(h.t, 0), sym: h.sym, q: h.q, px: h.px, fee: fin(h.fee, 0), pnl: fin(h.pnl, 0), why: str(h.why) ? h.why : '' })) };
    for (const k in pp.pos || {}) { const p = pp.pos[k]; if (k !== '__proto__' && p && Number.isFinite(p.qty) && p.qty && p.avg > 0) o.paper.pos[k] = { qty: p.qty, avg: p.avg, t: fin(p.t, 0) }; }
    o.active = num(s.active, 0, 0, 3) | 0; o.watch = arr(s.watch).filter(str); o.draft = s.draft && str(s.draft.src) ? { id: str(s.draft.id) ? s.draft.id : null, src: s.draft.src } : null;
    o.alerts = arr(s.alerts).filter(a => a && str(a.symbol) && a.price > 0).map(a => ({ id: uid(), symbol: a.symbol, price: +a.price, on: !!a.on }));
    o.drawings = {}; for (const k in s.drawings || {}) if (k !== '__proto__') o.drawings[k] = arr(s.drawings[k]).filter(g => g && Object.hasOwn(TOOLS, String(g.type)) && arr(g.pts).length >= (g.type === 'position' ? 3 : Math.max(TOOLS[g.type], g.type === 'brush' ? 2 : 1)) && g.pts.length <= 5000 && g.pts.every(p => p && Number.isFinite(p.t) && Number.isFinite(p.p))).map(g => ({ type: g.type, color: col(g.color, d.drawColor), text: String(g.text || '').slice(0, 200), width: num(g.width, 2, 1, 4), dash: !!g.dash, lock: !!g.lock, hidden: !!g.hidden, pts: g.pts.map(p => ({ t: p.t, p: p.p })) }));
    const b = s.bt || {}; o.bt = { capital: num(b.capital, 10000, 1, 1e12), fee: num(b.fee, .1, 0, 10), slip: num(b.slip, .05, 0, 10), size: num(b.size, 100, 1, 100), side: pick(b.side, ['both', 'long', 'short'], 'both'), bars: pick(b.bars, [1000, 3000, 5000, 10000, 20000], 3000) };
    return o;
  },
  save() { clearTimeout(this.saveT); this.saveT = setTimeout(() => this.saveNow(), 300); },
  saveNow() { try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (e) { this.toast(this.tr('Could not save: browser storage is full.')); } },
  source(id) { const s = this.state.scripts.find(x => x.id === id) || BUILTINS.find(x => x.id === id); return s ? s.src : null; },
  get chart() { return this.charts[Math.min(this.state.active, this.charts.length - 1)]; },

  // ---------- frame ----------
  start() {
    this.load(); this.applyTheme(); this.build(); this.layout();
    Feed.onStatus = s => { this.conn = s; this.connUI(); };
    addEventListener('keydown', e => this.key(e)); addEventListener('pagehide', () => this.saveNow());
    addEventListener('pointerdown', e => { if (!$('menu').contains(e.target)) $('menu').hidden = true; }, true);
    $('dlg').addEventListener('click', e => { if (e.target === $('dlg')) $('dlg').close(); });
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  },
  build() { document.documentElement.lang = this.state.lang; this.topUI(); this.toolsUI(); this.sideUI(); this.panelUI(); this.watchSubs(); this.connUI(); },
  applyTheme() {
    const r = document.documentElement; r.dataset.theme = this.state.theme; r.style.setProperty('--up', this.state.up); r.style.setProperty('--down', this.state.down);
    const c = getComputedStyle(r), v = k => c.getPropertyValue('--' + k).trim(), light = this.state.theme === 'light';
    this.theme = { bg: v('bg'), grid: light ? '#eceff0' : '#212628', axis: v('line'), axisStrong: light ? '#5d666a' : '#59646a', text: v('text'), muted: v('muted'), accent: v('accent'), up: this.state.up, down: this.state.down, warn: v('warn'), tag: light ? '#3a4246' : '#454e53', tagText: '#fff', onMark: '#fff', buy: light ? '#2370cd' : '#519ced', sell: light ? '#b8501a' : '#f18a59' };
    this.charts.forEach(c => c.redraw());
  },
  connUI() { const e = $('conn'); if (e) { e.className = this.conn || 'connecting'; e.textContent = this.tr(this.conn || 'connecting'); } },
  topUI() {
    const T = this.tr, s = this.state, c = s.charts[s.active], opt = (v, t, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(T(t))}</option>`, quick = ['5m', '15m', '1h', '4h', '1d'];
    $('top').innerHTML = `<span class="brand"><img src="icon.svg" alt="" width="18" height="18">Candlewise</span><button class="sym" data-a="symbol">${esc(c.symbol)} ⌕</button><span class="sep"></span>
      ${quick.map(t => `<button data-tf="${t}" class="${t === c.tf ? 'on' : ''}">${t}</button>`).join('')}
      <select data-s="tf" title="${esc(T('More timeframes'))}" aria-label="${esc(T('More timeframes'))}">${Object.keys(TF).map(t => `<option${t === c.tf ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <select data-s="type" aria-label="Chart type">${CHART_TYPES.map(([v, t]) => opt(v, t, c.type)).join('')}</select><span class="sep"></span>
      <button data-a="indicators">ƒ ${esc(T('Indicators'))}</button><button data-a="strategies">⇅ ${esc(T('Strategies'))}</button><button data-a="compare">± ${esc(T('Compare'))}</button><button data-a="replay">⏪ ${esc(T('Replay'))}</button><button data-a="alert">⏰ ${esc(T('Alert'))}</button><button data-a="layouts">⧉ ${esc(T('Layouts'))}</button><span class="sep"></span>
      <button data-t="volume" class="${c.volume ? 'on' : ''}">Vol</button><button data-t="profile" class="${c.profile ? 'on' : ''}" title="${esc(T('Volume profile'))}">VP</button><button data-t="log" class="${c.log ? 'on' : ''}" title="${esc(T('Log scale'))}">Log</button>
      <select data-s="layout" aria-label="Layout">${[['l1', '1 chart'], ['l2', '2 side by side'], ['l2h', '2 stacked'], ['l4', '4 charts']].map(([v, t]) => opt(v, t, s.layout)).join('')}</select>
      <span class="grow"></span><span id="conn"></span><button data-a="image">${esc(T('Image'))}</button><button data-a="lang">${s.lang === 'si' ? 'English' : 'සිංහල'}</button><button data-a="settings">⚙ ${esc(T('Settings'))}</button><button data-a="side" class="${s.side ? 'on' : ''}" title="${esc(T('Side panel'))}" aria-label="${esc(T('Side panel'))}">☰</button>`;
    $('top').onclick = e => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.tf) return this.setCfg({ tf: d.tf }, true); if (d.t) return this.setCfg({ [d.t]: !this.chart.cfg[d.t] }, false);
      ({ symbol: () => this.symbolDlg(), compare: () => this.symbolDlg('', true), layouts: () => this.layoutsDlg(), indicators: () => this.scriptDlg('indicator'), strategies: () => this.scriptDlg('strategy'), replay: () => this.startReplay(), alert: () => this.alertDlg(), image: () => this.image(), lang: () => { s.lang = s.lang === 'si' ? 'en' : 'si'; this.refreshText(); }, settings: () => this.settingsDlg(), side: () => { s.side = !s.side; this.sideUI(); this.topUI(); this.save(); } })[d.a]();
    };
    $('top').onchange = e => { const k = e.target.dataset.s, v = e.target.value; if (k === 'layout') { s.layout = v; this.layout(); this.save(); } else if (k) this.setCfg({ [k]: v }, k === 'tf'); };
    this.connUI();
  },
  refreshText() { this.build(); this.charts.forEach(c => { c.legend(); this.onReplay(c); }); this.save(); },
  setCfg(p, reload) {
    const c = this.chart; Object.assign(c.cfg, p);
    if (reload) { if ('symbol' in p) c.cfg.compare = c.cfg.compare.filter(x => x.symbol !== p.symbol); c.load(); }
    else if ('type' in p || 'box' in p || 'lines' in p) c.retype();
    else { if ('log' in p) c.auto = true; c.redraw(); }
    this.topUI(); this.sideUI(); this.save();
  },
  addCompare(sym) {
    const c = this.chart, l = c.cfg.compare; if (sym === c.cfg.symbol || l.some(x => x.symbol === sym)) return;
    if (l.length >= 4) return this.toast(this.tr('Up to 4 symbols can be compared'));
    l.push({ symbol: sym, color: CMP_COLORS.find(k => !l.some(x => x.color === k)) || CMP_COLORS[0] }); c.loadCompare(); this.save();
  },
  removeCompare(c, sym) { c.cfg.compare = c.cfg.compare.filter(x => x.symbol !== sym); c.loadCompare(); c.redraw(); this.save(); },
  chartLines(sym) { const T = this.tr; return [...this.state.alerts.filter(a => a.on && a.symbol === sym).map(a => ({ price: a.price, color: 'warn', dash: true, text: '⏰ ' + a.price })), ...Paper.lines(sym), ...Analysis.lines(sym)]; },
  setSymbol(s) { if (this.chart.cfg.symbol !== s) this.setCfg({ symbol: s }, true); },
  layout() {
    const n = { l1: 1, l2: 2, l2h: 2, l4: 4 }[this.state.layout]; $('grid').className = this.state.layout; this.stopPlay();
    if (this.state.active >= n) { const s = this.state; if (n === 1) { [s.charts[0], s.charts[s.active]] = [s.charts[s.active], s.charts[0]]; while (this.charts.length) this.charts.pop().destroy(); } s.active = 0; }
    while (this.charts.length > n) this.charts.pop().destroy();
    while (this.charts.length < n) { const el = document.createElement('div'); el.className = 'cell'; $('grid').append(el); this.charts.push(new Chart(el, this.state.charts[this.charts.length], this)); }
    this.markActive(); this.topUI(); this.renderTest();
  },
  markActive() { this.charts.forEach((c, i) => c.root.classList.toggle('active', i === this.state.active)); },
  activate(c) { const i = this.charts.indexOf(c); if (i < 0 || i === this.state.active) return; this.state.active = i; this.markActive(); this.topUI(); this.sideUI(); this.renderPanel(); this.replayUI(); this.save(); },
  syncRedraw(from) { if (this.charts.length > 1) this.charts.forEach(c => c !== from && c.redraw()); },
  toolsUI() {
    const T = this.tr, b = (k, t, on) => `<button data-k="${k}" class="${on ? 'on' : ''}" title="${esc(T(t))}" aria-label="${esc(T(t))}"><svg viewBox="0 0 20 20">${ICON[k]}</svg></button>`;
    $('tools').innerHTML = TOOLBAR.map(([k, t]) => b(k, t, (this.tool || 'cursor') === k)).join('') + b('magnet', 'Magnet', this.state.magnet) + `<input type="color" value="${esc(this.state.drawColor)}" title="${esc(T('Drawing colour'))}" aria-label="${esc(T('Drawing colour'))}">` + b('undo', 'Undo') + b('trash', 'Delete all drawings');
    $('tools').onclick = e => {
      const k = e.target.closest('button')?.dataset.k; if (!k) return; const sym = this.chart.cfg.symbol;
      if (k === 'magnet') { this.state.magnet = !this.state.magnet; this.toolsUI(); this.save(); } else if (k === 'undo') this.doUndo();
      else if (k === 'trash') { if (this.chart.list.length) { this.pushUndo(sym); this.state.drawings[sym] = []; this.changedDrawings(); } } else this.setTool(k === 'cursor' ? null : k);
    };
    $('tools').querySelector('input').oninput = e => { this.state.drawColor = e.target.value; const s = this.chart.sel; if (s) { s.color = e.target.value; this.changedDrawings(); } this.save(); };
  },
  setTool(t) { this.tool = t; this.charts.forEach(c => { c.draft = null; c.redraw(); }); this.toolsUI(); },
  pushUndo(sym) { this.undo.push([sym, JSON.stringify(this.state.drawings[sym] || [])]); if (this.undo.length > 50) this.undo.shift(); },
  doUndo() { const u = this.undo.pop(); if (!u) return; this.state.drawings[u[0]] = JSON.parse(u[1]); this.charts.forEach(c => c.sel = null); this.changedDrawings(); },
  changedDrawings() { this.charts.forEach(c => c.redraw()); this.save(); },
  removeDrawing(c) { if (!c.sel) return; this.pushUndo(c.cfg.symbol); this.state.drawings[c.cfg.symbol] = c.list.filter(g => g !== c.sel); c.sel = null; this.changedDrawings(); },
  key(e) {
    if ($('dlg').open || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const c = this.chart, k = e.key;
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); return this.doUndo(); } if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'Escape') { $('menu').hidden = true; if (c.draft || this.tool) this.setTool(null); c.sel = null; c.redraw(); }
    else if (k === 'Delete' || k === 'Backspace') this.removeDrawing(c);
    else if (k === 'ArrowRight' && c.replay) c.step(); else if (k === 'ArrowLeft') { c.right -= 5; c.redraw(); } else if (k === 'ArrowRight') { c.right += 5; c.redraw(); }
    else if (k === '+' || k === '=') c.zoom(1.2); else if (k === '-') c.zoom(1 / 1.2);
    else if (/^[a-z]$/i.test(k)) { e.preventDefault(); this.symbolDlg(k.toUpperCase()); }
  },
  menu(c, x, y, price, g, t) {
    const T = this.tr, m = $('menu'), items = [];
    if (g) { items.push(['Delete drawing', () => this.removeDrawing(c)]); if (g.type === 'text') items.push(['Edit text', () => this.askText(g.text, s => { if (s) { this.pushUndo(c.cfg.symbol); g.text = s; this.changedDrawings(); } })]); }
    if (g) items.push(['Drawing settings', () => this.drawingDlg(c, g)]);
    const px = +price.toFixed(c.prec), last = Paper.price(c.cfg.symbol);
    if (last) { const buyType = px < last ? 'limit' : 'stop', sellType = px > last ? 'limit' : 'stop'; items.push([`${T('Paper buy')} ${buyType} @ ${fmtP(px, c.prec)}`, () => this.paperAt(c.cfg.symbol, 1, buyType, px)], [`${T('Paper sell')} ${sellType} @ ${fmtP(px, c.prec)}`, () => this.paperAt(c.cfg.symbol, -1, sellType, px)]); }
    items.push([`${T('Alert at')} ${fmtP(price, c.prec)}`, () => this.addAlert(c.cfg.symbol, price)], ['Draw horizontal line here', () => { this.pushUndo(c.cfg.symbol); c.list.push({ type: 'hline', color: this.state.drawColor, pts: [{ t, p: price }] }); this.changedDrawings(); }], ['Replay from here', () => { this.stopPlay(); c.setReplay(Math.round(c.indexOf(t)) + 1); }], ['Reset view', () => c.reset()]);
    m.innerHTML = ''; for (const [l, f] of items) { const b = document.createElement('button'); b.textContent = T(l); b.role = 'menuitem'; b.onclick = () => { m.hidden = true; f(); }; m.append(b); }
    m.hidden = false; m.style.left = Math.min(x, innerWidth - m.offsetWidth - 8) + 'px'; m.style.top = Math.min(y, innerHeight - m.offsetHeight - 8) + 'px';
  },
  toast(s) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = s; $('toasts').append(d); setTimeout(() => d.remove(), 6000); },
  dialog(title, html) {
    const d = $('dlg'); d.innerHTML = `<header><h2>${esc(title)}</h2><button aria-label="${esc(this.tr('Close'))}">✕</button></header><div class="body">${html}</div>`;
    d.querySelector('header button').onclick = () => d.close(); if (!d.open) d.showModal(); return d.querySelector('.body');
  },
  askText(v, cb) { const b = this.dialog(this.tr('Text'), `<form><input class="search" maxlength="200"><div class="actions"><button class="primary">${esc(this.tr('Done'))}</button></div></form>`), i = b.querySelector('input'); i.value = v; i.focus(); b.firstChild.onsubmit = e => { e.preventDefault(); $('dlg').close(); cb(i.value.trim()); }; },
  confirm(title, text, yes, cb) { const b = this.dialog(title, `<p>${esc(text)}</p><div class="actions"><button class="quiet">${esc(this.tr('Cancel'))}</button><button class="primary">${esc(yes)}</button></div>`), [n, y] = b.querySelectorAll('button'); n.onclick = () => $('dlg').close(); y.onclick = () => { $('dlg').close(); cb(); }; },
  download(name, data, type) { const a = document.createElement('a'); a.href = data instanceof Blob ? URL.createObjectURL(data) : URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); },
  image() { const c = this.chart, o = document.createElement('canvas'); c.cross = null; c.draw(); o.width = c.cv.width; o.height = c.cv.height; const x = o.getContext('2d'); x.drawImage(c.cv, 0, 0); x.scale(c.dpr, c.dpr); x.fillStyle = this.theme.text; x.font = '600 14px system-ui'; x.fillText(`${c.cfg.symbol}  ${c.cfg.tf}  ${fmtP(c.d.c[c.n - 1], c.prec)}`, 10, 20); o.toBlob(b => this.download(`${c.cfg.symbol}-${c.cfg.tf}.png`, b)); },

  // ---------- symbols, watchlist, alerts ----------
  paperAt(sym, dir, type, price) {
    const amt = +(Paper.lastAmt || 1000), err = Paper.place({ sym, q: dir * amt / price, type, price });
    this.toast(err || `${this.tr(dir > 0 ? 'Buy' : 'Sell')} ${type} ${sym} @ ${price}: ${this.tr('Order placed')} (${amt} USDT)`); this.watchSubs(); this.save(); this.sideUI(); this.charts.forEach(c => c.redraw());
  },
  async symbolDlg(q = '', compare = false) {
    const T = this.tr, mk = this.mkt || 'all', ex = this.exch = this.exch || exOf(this.chart ? this.chart.cfg.symbol : ''), b = this.dialog(T(compare ? 'Compare with' : 'Search coins'), `<input class="search" placeholder="BTC, ETH, SOL…" aria-label="${esc(T('Search'))}"><div class="row" style="gap:8px;margin:6px 0"><div class="seg small exs">${EXCHANGES.map(([k, t]) => `<button data-ex="${k}" class="${k === ex ? 'on' : ''}">${esc(t)}</button>`).join('')}</div><div class="seg small mk">${[['all', 'All'], ['spot', 'Spot'], ['fut', 'Futures']].map(([k, t]) => `<button data-mk="${k}" class="${k === mk ? 'on' : ''}">${esc(T(t))}</button>`).join('')}</div></div><div class="list">${esc(T('Loading…'))}</div>`), inp = b.querySelector('input'), list = b.querySelector('.list'); inp.value = q; inp.focus();
    let first = null;
    const show = () => {
      if (!this.symbols) return; const m = this.mkt || 'all', s = inp.value.trim().toUpperCase().replace('/', '').replace(/^[A-Z]+:/, '').replace(/\.P$/, ''), r = this.symbols.filter(x => (m === 'all' || x.m === m) && rawSym(x.s).includes(s)); if (s) r.sort((a, z) => (z.base === s) - (a.base === s) || rawSym(z.s).startsWith(s) - rawSym(a.s).startsWith(s)); first = r[0];
      list.innerHTML = r.slice(0, 80).map(x => { const c = (x.p / x.o - 1) * 100, w = this.state.watch.includes(x.s); return `<div class="item"><button data-s="${esc(x.s)}"><b>${esc(x.base)}</b><span class="muted">${esc(x.quote)}</span><span class="grow"></span><span>${x.p}</span><span class="${c >= 0 ? 'up' : 'down'}">${c >= 0 ? '+' : ''}${c.toFixed(2)}%</span><span class="muted">${compact(x.v)}</span></button><button data-w="${esc(x.s)}" title="${esc(T('Add to watchlist'))}" aria-label="${esc(T('Add to watchlist'))}">${w ? '★' : '☆'}</button></div>`; }).join('') || `<p class="empty">${esc(T('No matches'))}</p>`;
    };
    const go = s => { $('dlg').close(); compare ? this.addCompare(s) : this.setSymbol(s); }; inp.oninput = show; inp.onkeydown = e => { if (e.key === 'Enter' && first) go(first.s); };
    b.querySelector('.mk').onclick = e => { const x = e.target.closest('[data-mk]'); if (!x) return; this.mkt = x.dataset.mk; b.querySelectorAll('[data-mk]').forEach(y => y.classList.toggle('on', y === x)); show(); };
    const load = async () => {
      const want = this.exch; this.symbols = null; list.textContent = T('Loading…');
      try { const v = await Feed.symbols(want); if (want === this.exch) this.symbols = v; } catch (e) { if (want === this.exch) list.textContent = T('Could not load data') + ': ' + e.message; return; }
      if (list.isConnected) show();
    };
    b.querySelector('.exs').onclick = e => { const x = e.target.closest('[data-ex]'); if (!x) return; this.exch = x.dataset.ex; b.querySelectorAll('[data-ex]').forEach(y => y.classList.toggle('on', y === x)); load(); };
    list.onclick = e => { const x = e.target.closest('button'); if (!x) return; if (x.dataset.s) go(x.dataset.s); else { this.toggleWatch(x.dataset.w); show(); } };
    load();
  },
  toggleWatch(s) { const w = this.state.watch, i = w.indexOf(s); i < 0 ? w.push(s) : w.splice(i, 1); this.sideUI(); this.watchSubs(); this.save(); },
  watchSubs() {
    const ps = this.state.paper, want = new Set([...this.state.watch, ...this.state.alerts.filter(a => a.on).map(a => a.symbol), ...Object.keys(ps.pos), ...ps.orders.map(o => o.sym), ...this.charts.map(c => c.cfg.symbol)]); this.ws = this.ws || new Map();
    for (const [s, off] of this.ws) if (!want.has(s)) { off(); this.ws.delete(s); }
    for (const s of want) if (!this.ws.has(s)) this.ws.set(s, Feed.stream(s, 'miniTicker', m => this.price(s, +m.c, +m.o)));
  },
  price(s, p, o) {
    const old = this.prices.get(s); this.prices.set(s, { p, o }); Paper.onPrice(s, p);
    const el = [...$('side').querySelectorAll('.wl')].find(e => e.dataset.s === s); if (el) this.wlFill(el, p, o);
    if (old) for (const a of this.state.alerts) if (a.on && a.symbol === s && (old.p - a.price) * (p - a.price) <= 0) { a.on = false; this.notify(`${s}: ${this.tr('Reached')} ${a.price}`); this.sideUI(); this.save(); this.charts.forEach(c => c.redraw()); }
  },
  wlFill(el, p, o) { const c = (p / o - 1) * 100; el.children[1].textContent = p >= 1 ? p.toLocaleString('en-US', { maximumFractionDigits: 2 }) : p; el.children[2].textContent = (c >= 0 ? '+' : '') + c.toFixed(2) + '%'; el.children[2].className = 'num ' + (c >= 0 ? 'up' : 'down'); },
  sideUI() {
    const s = this.state, T = this.tr, el = $('side'); el.hidden = !s.side; const tab = s.sideTab, cur = this.charts.length ? this.chart.cfg.symbol : null;
    if (tab !== 'book') Book.close();
    const tabs = [['watch', 'Watchlist'], ['analysis', 'Analysis'], ['alerts', 'Alerts'], ['trade', 'Trade'], ['book', 'Book'], ['objects', 'Objects']];
    el.innerHTML = `<div class="tabs">${tabs.map(([k, t]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${esc(T(t))}</button>`).join('')}<span class="grow"></span>${tab === 'watch' || tab === 'alerts' ? `<button data-add title="${esc(T(tab === 'watch' ? 'Search coins' : 'Add alert'))}" aria-label="${esc(T(tab === 'watch' ? 'Search coins' : 'Add alert'))}">＋</button>` : ''}</div><div class="body"></div>`;
    const body = el.querySelector('.body');
    el.querySelector('.tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.tab) { s.sideTab = b.dataset.tab; this.sideUI(); this.save(); } else if ('add' in b.dataset) tab === 'watch' ? this.symbolDlg() : this.alertDlg(); };
    if (!s.side || !cur) return;
    if (tab === 'trade') return Paper.ui(body);
    if (tab === 'analysis') return Analysis.ui(body);
    if (tab === 'book') { if (Book.sym !== cur || !Book.offs) Book.open(body, cur); else { body.replaceWith(Book.el); Book.el.classList.add('body'); } return; }
    if (tab === 'objects') return this.objectsUI(body);
    body.innerHTML = tab === 'watch' ? s.watch.map(x => `<div class="wl${x === cur ? ' on' : ''}" data-s="${esc(x)}"><button>${esc(x)}</button><span class="num"></span><span class="num"></span><button class="x" title="${esc(T('Remove'))}" aria-label="${esc(T('Remove'))} ${esc(x)}">✕</button></div>`).join('')
      : (s.alerts.length ? s.alerts.map(a => `<div class="al"><b>${esc(a.symbol)}</b><span class="num">${a.price}</span><button data-del="${a.id}" aria-label="${esc(T('Remove'))}">✕</button><span class="muted">${esc(T(a.on ? 'waiting' : 'done'))}</span></div>`).join('') : `<p class="empty">${esc(T('No alerts yet. Right-click the chart at a price to add one.'))}</p>`) + `<p class="empty">${esc(T('Alerts work while this page is open.'))}</p>`;
    body.querySelectorAll('.wl').forEach(e => { const p = this.prices.get(e.dataset.s); if (p) this.wlFill(e, p.p, p.o); });
    body.onclick = e => { const b = e.target.closest('button'), r = e.target.closest('.wl'); if (b && b.dataset.del) { s.alerts = s.alerts.filter(a => a.id !== b.dataset.del); this.watchSubs(); this.sideUI(); this.save(); this.charts.forEach(c => c.redraw()); } else if (r) b && b.className === 'x' ? this.toggleWatch(r.dataset.s) : this.setSymbol(r.dataset.s); };
  },
  objectsUI(body) {
    const T = this.tr, c = this.chart, L = c.list, name = g => T(({ trend: 'Trend line', ray: 'Ray', xline: 'Extended line', arrow: 'Arrow', hline: 'Horizontal line', vline: 'Vertical line', rect: 'Rectangle', channel: 'Parallel channel', pitchfork: 'Pitchfork', fib: 'Fibonacci', fibext: 'Fib extension', measure: 'Measure', position: 'Long / short position', text: 'Text', brush: 'Brush' })[g.type] || g.type);
    body.innerHTML = `<p class="muted" style="margin:4px 0 8px">${esc(c.cfg.symbol)} · ${esc(T('Drawings'))} (${L.length})</p>` + (L.length ? L.map((g, k) => `<div class="li obj${g === c.sel ? ' on' : ''}" data-k="${k}"><button data-a="sel"><u style="background:${esc(g.color || this.theme.accent)}"></u> ${esc(name(g))}${g.type === 'text' ? ': ' + esc(g.text.slice(0, 20)) : g.type === 'hline' ? ' ' + fmtP(g.pts[0].p, c.prec) : ''}</button><span></span><span class="btns"><button data-a="hide" title="${esc(T('Show / hide'))}" aria-label="${esc(T('Show / hide'))}">${g.hidden ? '◌' : '◉'}</button><button data-a="lock" title="${esc(T('Lock'))}" aria-label="${esc(T('Lock'))}" class="${g.lock ? 'on' : ''}">${g.lock ? '🔒' : '🔓'}</button><button data-a="set" title="${esc(T('Settings'))}" aria-label="${esc(T('Settings'))}">⚙</button><button data-a="del" title="${esc(T('Delete'))}" aria-label="${esc(T('Delete'))}">✕</button></span></div>`).reverse().join('') : `<p class="empty">${esc(T('No drawings on this coin yet. Pick a tool on the left.'))}</p>`);
    body.onclick = e => {
      const b = e.target.closest('[data-a]'); if (!b) return; const g = L[+b.closest('[data-k]').dataset.k]; if (!g) return; const a = b.dataset.a;
      if (a === 'sel') { c.sel = g; c.goTo(g.pts[0].t); } else if (a === 'set') return this.drawingDlg(c, g);
      else { this.pushUndo(c.cfg.symbol); if (a === 'hide') g.hidden = !g.hidden; else if (a === 'lock') g.lock = !g.lock; else if (a === 'del') { this.state.drawings[c.cfg.symbol] = L.filter(x => x !== g); if (c.sel === g) c.sel = null; } this.changedDrawings(); }
      this.objectsUI(body);
    };
  },
  drawingDlg(c, g) {
    const T = this.tr, b = this.dialog(T('Drawing settings'), `<div class="form"><label for="dc">${esc(T('Colour'))}</label><input id="dc" type="color" value="${esc(g.color || this.state.drawColor)}"><label for="dw">${esc(T('Line width'))}</label><select id="dw">${[1, 2, 3, 4].map(k => `<option${k === (g.width || 2) ? ' selected' : ''}>${k}</option>`).join('')}</select><label for="dd">${esc(T('Dashed'))}</label><input id="dd" type="checkbox"${g.dash ? ' checked' : ''}><label for="dl">${esc(T('Lock'))}</label><input id="dl" type="checkbox"${g.lock ? ' checked' : ''}><label for="dh">${esc(T('Hide'))}</label><input id="dh" type="checkbox"${g.hidden ? ' checked' : ''}>${g.type === 'text' ? `<label for="dt">${esc(T('Text'))}</label><input id="dt" maxlength="200" value="${esc(g.text)}">` : ''}</div><div class="actions"><button class="quiet" data-del>${esc(T('Delete drawing'))}</button><button class="primary" data-ok>${esc(T('Done'))}</button></div>`);
    this.pushUndo(c.cfg.symbol);
    b.oninput = b.onchange = e => { const t = e.target; if (t.id === 'dc') g.color = t.value; else if (t.id === 'dw') g.width = +t.value; else if (t.id === 'dd') g.dash = t.checked; else if (t.id === 'dl') g.lock = t.checked; else if (t.id === 'dh') g.hidden = t.checked; else if (t.id === 'dt' && t.value.trim()) g.text = t.value.trim(); this.changedDrawings(); if (this.state.sideTab === 'objects') this.sideUI(); };
    b.querySelector('[data-ok]').onclick = () => $('dlg').close(); b.querySelector('[data-del]').onclick = () => { $('dlg').close(); c.sel = g; this.removeDrawing(c); if (this.state.sideTab === 'objects') this.sideUI(); };
  },
  layoutsDlg() {
    const T = this.tr, s = this.state, c = this.chart, snap = () => JSON.parse(JSON.stringify(s.charts.map(x => ({ ...x, scripts: x.scripts.map(z => ({ sid: z.sid, params: z.params, h: z.h, hidden: z.hidden, alert: z.alert })) }))));
    const b = this.dialog(T('Layouts and templates'), `<h3>${esc(T('Chart layouts'))}</h3><p class="note">${esc(T('Saves all charts: coins, timeframes, chart types, indicators and the grid.'))}</p><form class="row" data-f="l"><input class="search" name="n" maxlength="60" placeholder="${esc(T('Name, e.g. Morning scan'))}" required style="flex:1"><button class="primary">${esc(T('Save current'))}</button></form><div class="list" data-l="l">${s.layouts.map((l, k) => `<div class="item"><button data-load="${k}"><b>${esc(l.name)}</b><span class="grow"></span><span class="muted">${esc(l.charts.slice(0, { l1: 1, l2: 2, l2h: 2, l4: 4 }[l.layout]).map(x => x.symbol + ' ' + x.tf).join(' · '))}</span></button><button data-dl="${k}" aria-label="${esc(T('Delete'))}">✕</button></div>`).join('') || `<p class="empty">–</p>`}</div>
      <h3>${esc(T('Indicator templates'))}</h3><p class="note">${esc(T('Saves the indicators on the active chart, with their settings, to add to any chart later.'))}</p><form class="row" data-f="t"><input class="search" name="n" maxlength="60" placeholder="${esc(T('Name, e.g. Trend set'))}" required style="flex:1"><button class="primary">${esc(T('Save current'))}</button></form><div class="list">${s.templates.map((t, k) => `<div class="item"><button data-apply="${k}"><b>${esc(t.name)}</b><span class="grow"></span><span class="muted">${esc(t.scripts.map(z => scriptMeta(this.source(z.sid) || '').title).join(', '))}</span></button><button data-dt="${k}" aria-label="${esc(T('Delete'))}">✕</button></div>`).join('') || `<p class="empty">–</p>`}</div>`);
    b.onsubmit = e => {
      e.preventDefault(); const f = e.target, n = f.n.value.trim(); if (!n) return;
      if (f.dataset.f === 'l') { s.layouts = s.layouts.filter(l => l.name !== n); s.layouts.unshift({ name: n, layout: s.layout, charts: snap() }); }
      else { const sc = c.cfg.scripts.filter(z => scriptMeta(this.source(z.sid) || '').kind === 'indicator').map(z => ({ sid: z.sid, params: { ...z.params } })); if (!sc.length) return this.toast(T('The active chart has no indicators.')); s.templates = s.templates.filter(t => t.name !== n); s.templates.unshift({ name: n, scripts: sc }); }
      this.save(); this.toast(`${T('Saved')}: ${n}`); this.layoutsDlg();
    };
    b.onclick = e => {
      const x = e.target.closest('button'); if (!x) return; const d = x.dataset;
      if (d.load) { const l = s.layouts[+d.load]; $('dlg').close(); while (this.charts.length) this.charts.pop().destroy(); s.charts = l.charts.map((z, i) => this.cleanChart(JSON.parse(JSON.stringify(z)), newChart('BTCUSDT'))); s.layout = l.layout; s.active = 0; this.layout(); this.sideUI(); this.watchSubs(); this.save(); this.toast(`${T('Loaded')}: ${l.name}`); }
      else if (d.apply) { const t = s.templates[+d.apply]; $('dlg').close(); const keepStrat = c.cfg.scripts.filter(z => scriptMeta(this.source(z.sid) || '').kind === 'strategy'); c.cfg.scripts = [...t.scripts.map(z => ({ uid: uid(), sid: z.sid, params: { ...z.params }, h: .28 })), ...keepStrat]; c.results.clear(); c.legend(); c.runAll(); this.save(); this.toast(`${T('Applied')}: ${t.name}`); }
      else if (d.dl) { s.layouts.splice(+d.dl, 1); this.save(); this.layoutsDlg(); }
      else if (d.dt) { s.templates.splice(+d.dt, 1); this.save(); this.layoutsDlg(); }
    };
  },  alertDlg() { const c = this.chart; if (!c.n) return; const T = this.tr, b = this.dialog(`${T('Alert')}: ${c.cfg.symbol}`, `<form><label class="field">${esc(T('Alert price'))}<input type="number" step="any" min="0" required></label><p class="note">${esc(T('Alerts work while this page is open.'))}</p><div class="actions"><button class="primary">${esc(T('Add alert'))}</button></div></form>`), i = b.querySelector('input'); i.value = c.d.c[c.d.c.length - 1]; i.select(); b.firstChild.onsubmit = e => { e.preventDefault(); if (+i.value > 0) { $('dlg').close(); this.addAlert(c.cfg.symbol, +i.value); } }; },
  addAlert(symbol, price) { price = +price.toFixed(this.chart.prec); this.askNotify(); this.state.alerts.unshift({ id: uid(), symbol, price, on: true }); this.watchSubs(); this.sideUI(); this.save(); this.charts.forEach(c => c.redraw()); this.toast(`${this.tr('Alert set')}: ${symbol} ${price}`); },
  askNotify() { try { if (Notification.permission === 'default') Notification.requestPermission(); this.audio = this.audio || new AudioContext(); this.audio.resume(); } catch (e) {} },
  notify(s) {
    this.toast('⏰ ' + s); try { if (Notification.permission === 'granted') new Notification('Candlewise', { body: s }); } catch (e) {}
    try { const a = this.audio || new AudioContext(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(.15, a.currentTime); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + .8); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + .8); } catch (e) {}
  },
  onSignal(c, s, r) { const g = r.signal, last = s.lastT; if (last == null || !s.alert) { Object.defineProperty(s, 'lastT', { value: g.t, writable: true, configurable: true, enumerable: false }); return; } if (g.t <= last) return; s.lastT = g.t; const k = [g.long && 'LONG', g.short && 'SHORT', g.exit && 'EXIT'].filter(Boolean); if (k.length) this.notify(`${r.title}: ${k.join(' / ')} · ${c.cfg.symbol} ${c.cfg.tf}`); },

  // ---------- scripts ----------
  scriptDlg(kind) {
    const T = this.tr, b = this.dialog(T(kind === 'strategy' ? 'Strategies' : 'Indicators'), `<input class="search" placeholder="${esc(T('Search'))}" aria-label="${esc(T('Search'))}"><button class="quiet" data-new>＋ ${esc(T('New script'))}</button><div class="list"></div>`), inp = b.querySelector('input'), list = b.querySelector('.list'); if (matchMedia('(hover: hover)').matches) inp.focus();
    const all = [...this.state.scripts.map(s => ({ ...s, cat: T('My scripts'), mine: true })), ...BUILTINS].map(s => ({ ...s, ...scriptMeta(s.src) })).filter(s => s.kind === kind);
    const show = () => { const q = inp.value.trim().toLowerCase(), g = {}; all.filter(s => s.title.toLowerCase().includes(q)).forEach(s => (g[s.cat] = g[s.cat] || []).push(s)); list.innerHTML = Object.entries(g).map(([c, a]) => `<div class="cat">${esc(c)}</div>` + a.map(s => `<div class="item"><button data-add="${esc(s.id)}">${esc(s.title)}</button><button data-code="${esc(s.id)}" title="${esc(T('Open code'))}" aria-label="${esc(T('Open code'))}">{ }</button>${s.mine ? `<button data-del="${esc(s.id)}" title="${esc(T('Delete'))}" aria-label="${esc(T('Delete'))}">✕</button>` : ''}</div>`).join('')).join('') || `<p class="empty">${esc(T('No matches'))}</p>`; };
    inp.oninput = show; show(); b.querySelector('[data-new]').onclick = () => { $('dlg').close(); this.edit(null, kind === 'strategy' ? SCRIPT_TEMPLATE : BUILTINS[0].src.replace('Moving Average', 'My indicator')); };
    list.onclick = e => { const x = e.target.closest('button'); if (!x) return; const d = x.dataset; if (d.add) { this.addScript(d.add); if (kind === 'strategy') $('dlg').close(); else this.toast(`${T('Added')}: ${x.textContent}`); } else if (d.code) { $('dlg').close(); this.edit(d.code, this.source(d.code)); } else if (d.del) this.confirm(T('Delete this script?'), scriptMeta(this.source(d.del)).title, T('Delete'), () => { this.state.scripts = this.state.scripts.filter(s => s.id !== d.del); this.state.charts.forEach(c => c.scripts = c.scripts.filter(s => s.sid !== d.del)); this.charts.forEach(c => { c.legend(); c.runAll(); }); this.save(); }); };
  },
  addScript(sid) { const c = this.chart, s = { uid: uid(), sid, params: {}, h: .28 }; if (scriptMeta(this.source(sid)).kind === 'strategy') { c.cfg.scripts = c.cfg.scripts.filter(x => scriptMeta(this.source(x.sid)).kind !== 'strategy'); this.optRows = null; this.openTab('test'); } c.cfg.scripts.push(s); c.legend(); c.runAll(); this.save(); },
  scriptAction(c, u, a) {
    const s = c.cfg.scripts.find(x => x.uid === u); if (!s) return;
    if (a === 'del') { c.cfg.scripts = c.cfg.scripts.filter(x => x !== s); c.results.delete(u); this.renderPanel(); } else if (a === 'hide') s.hidden = !s.hidden; else if (a === 'code') return this.edit(s.sid, this.source(s.sid)); else return this.paramsDlg(c, s);
    c.legend(); this.save();
  },
  paramsDlg(c, s) {
    const T = this.tr, r = c.results.get(s.uid); if (!r || !r.inputs) return this.edit(s.sid, this.source(s.sid)); const strat = r.kind === 'strategy';
    const b = this.dialog(r.title, (r.inputs.length ? `<div class="form">${r.inputs.map((x, i) => `<label for="p${i}">${esc(x.name)}</label>` + this.inputHTML(x, i)).join('')}</div>` : `<p class="note">${esc(T('This indicator has no settings.'))}</p>`) + (strat ? `<p><label><input type="checkbox" id="sigAlert"${s.alert ? ' checked' : ''}> ${esc(T('Notify me when this strategy gives a signal'))}</label></p><p class="note">${esc(T('Alerts work while this page is open.'))}</p>` : '') + `<div class="actions"><button class="quiet" data-r>${esc(T('Reset'))}</button><button class="primary" data-ok>${esc(T('Done'))}</button></div>`);
    b.onchange = e => { if (e.target.id === 'sigAlert') { s.alert = e.target.checked; if (s.alert) this.askNotify(); return this.save(); } const x = r.inputs[+e.target.id.slice(1)]; if (!x) return; const v = typeof x.def === 'boolean' ? e.target.checked : typeof x.def === 'number' ? parseFloat(e.target.value) : e.target.value; if (v !== v) return; s.params[x.name] = v; c.runAll(); this.save(); };
    b.querySelector('[data-r]').onclick = () => { s.params = {}; c.runAll(); this.save(); $('dlg').close(); }; b.querySelector('[data-ok]').onclick = () => $('dlg').close();
  },
  inputHTML(x, i) { if (typeof x.def === 'boolean') return `<input id="p${i}" type="checkbox"${x.value ? ' checked' : ''}>`; if (x.options) return `<select id="p${i}">${x.options.map(o => `<option${o === x.value ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`; if (typeof x.def === 'number') return `<input id="p${i}" type="number" step="any" value="${x.value}"${x.min != null ? ` min="${+x.min}"` : ''}>`; return `<input id="p${i}" type="${/^#[0-9a-f]{6}$/i.test(x.def) ? 'color' : 'text'}" value="${esc(x.value)}">`; },

  // ---------- bottom panel ----------
  openTab(t) { this.state.tab = t; this.panelUI(); this.save(); },
  panelUI() {
    const T = this.tr, s = this.state; $('panel').innerHTML = `<div class="tabs">${[['test', 'Strategy tester'], ['opt', 'Optimizer'], ['scan', 'Screener'], ['code', 'Script editor']].map(([k, t]) => `<button data-tab="${k}" class="${s.tab === k ? 'on' : ''}">${esc(T(t))}</button>`).join('')}<span class="grow"></span>${s.tab ? `<button data-x aria-label="${esc(T('Close'))}">✕</button>` : ''}</div>${s.tab ? '<div class="body"></div>' : ''}`;
    $('panel').firstChild.onclick = e => { const b = e.target.closest('button'); if (!b) return; this.openTab('x' in b.dataset || b.dataset.tab === s.tab ? null : b.dataset.tab); }; this.renderPanel();
  },
  renderPanel() { if (!this.charts.length) return; const t = this.state.tab; if (t === 'test') this.renderTest(true); else if (t === 'opt') this.renderOpt(); else if (t === 'code') this.renderCode(); else if (t === 'scan') { const b = $('panel').querySelector('.body'); if (b && !b.querySelector('.sres')) Screener.ui(b); } },
  strat() { const c = this.chart; if (!c) return null; for (const s of c.cfg.scripts) { const r = c.results.get(s.uid); if (scriptMeta(this.source(s.sid)).kind === 'strategy') return { c, s, r }; } return null; },
  noStrat(b) { const T = this.tr; b.innerHTML = `<p>${esc(T('Add a strategy to see how it would have performed.'))}</p><button class="primary">${esc(T('Choose a strategy'))}</button> <button class="quiet">${esc(T('Write my own'))}</button>`; const [x, y] = b.querySelectorAll('button'); x.onclick = () => this.scriptDlg('strategy'); y.onclick = () => this.edit(null, SCRIPT_TEMPLATE); },
  onResults(c) { if (c !== this.chart) return; if (this.state.tab === 'test') this.renderTest(); else if (this.state.tab === 'opt' && !$('panel').querySelector('.opt')) this.renderOpt(); },
  onLoaded(c) { if (c === this.chart && this.state.sideTab !== 'book') this.sideUI(); this.watchSubs(); },
  renderTest(full) {
    const b = $('panel').querySelector('.body'); if (this.state.tab !== 'test' || !b) return; const z = this.strat(), T = this.tr, bt = this.state.bt; if (!z) return this.noStrat(b);
    if (full || !b.querySelector('.res')) {
      const n = (k, t, st) => `<label class="field">${esc(T(t))}<input type="number" min="0" step="${st}" data-b="${k}" value="${bt[k]}"></label>`;
      b.innerHTML = `<div class="row">${n('capital', 'Capital', 100)}${n('size', 'Position size %', 1)}${n('fee', 'Fee % per side', .01)}${n('slip', 'Slippage %', .01)}<label class="field">${esc(T('Direction'))}<select data-b="side">${[['both', 'Long and short'], ['long', 'Long only'], ['short', 'Short only']].map(([v, t]) => `<option value="${v}"${v === bt.side ? ' selected' : ''}>${esc(T(t))}</option>`).join('')}</select></label><label class="field">${esc(T('History (bars)'))}<select data-b="bars">${[1000, 3000, 5000, 10000, 20000].map(v => `<option${v === bt.bars ? ' selected' : ''}>${v}</option>`).join('')}</select></label><button class="quiet" data-set>${esc(T('Settings'))}</button></div><div class="res"></div>`;
      b.querySelector('[data-set]').onclick = () => { const q = this.strat(); if (q) this.paramsDlg(q.c, q.s); };
      b.querySelector('.row').onchange = e => { const k = e.target.dataset.b; let v = e.target.value; if (k !== 'side') { v = +v; if (!Number.isFinite(v)) return; } this.state.bt = this.clean({ ...this.state, bt: { ...bt, [k]: v } }).bt; e.target.value = this.state.bt[k]; Object.assign(bt, this.state.bt); this.state.bt = bt; this.save(); this.charts.forEach(async c => { if (k === 'bars') await c.need(bt.bars); c.runAll(); }); };
    }
    const el = b.querySelector('.res'), r = z.r; if (!r) { el.textContent = T('Loading…'); return; } if (r.error) { el.innerHTML = `<p class="down">${esc(r.error.message)}</p>`; return; }
    const s = r.test.stats, pct = x => x === x ? (x >= 0 ? '+' : '') + x.toFixed(2) + '%' : '–', cls = x => x >= 0 ? 'up' : 'down', f = (x, d = 2) => x === Infinity ? '∞' : x === x ? x.toFixed(d) : '–', sc = el.querySelector('.scroll')?.scrollTop || 0, dec = z.c.prec;
    const st = (t, v, c = '') => `<div><span>${esc(T(t))}</span><b class="${c}">${v}</b></div>`, op = r.test.open;
    el.innerHTML = `<div class="stats">${st('Net profit', pct(s.netPct), cls(s.netPct))}${st('Buy and hold', pct(s.bhPct), cls(s.bhPct))}${st('Max drawdown', '−' + f(s.maxDD) + '%')}${st('Win rate', s.winRate === s.winRate ? f(s.winRate, 1) + '%' : '–')}${st('Profit factor', f(s.pf))}${st('Trades', s.trades)}${st('Sharpe', f(s.sharpe))}${st('Time in market', f(s.exposure, 0) + '%')}</div>
      ${s.trades < 30 ? `<p class="note warn">⚠ ${esc(T('Fewer than 30 trades: too few to trust the result.'))}</p>` : ''}
      <div class="split"><div class="eq"><div class="key"></div><canvas></canvas></div><div class="scroll"><table><thead><tr><th>${esc(T('Side'))}</th><th>${esc(T('Entry'))}</th><th class="num">${esc(T('Exit'))}</th><th class="num">${esc(T('Result'))}</th><th>${esc(T('Reason'))}</th></tr></thead><tbody>${(op ? [{ ...op, pct: op.pnl / 1, isOpen: true }] : []).concat(r.test.trades.slice(-300).reverse()).map(t => `<tr data-t="${t.t1}"><td>${t.dir > 0 ? 'Long' : 'Short'}</td><td>${fmtTime(t.t1, z.c.ms)}</td><td class="num">${t.isOpen ? '–' : fmtP(t.p2, dec)}</td><td class="num ${cls(t.pnl)}">${t.isOpen ? (t.pnl >= 0 ? '+' : '') + f(t.pnl) : pct(t.pct)}</td><td>${esc(T(t.isOpen ? 'open' : t.why))}</td></tr>`).join('')}</tbody></table></div></div>
      <p class="note">${fmtTime(s.from, z.c.ms, true)} → ${fmtTime(s.to, z.c.ms, true)}. ${esc(T('Past results do not predict future results. Signals fill at the next bar open, with fees and slippage included. Funding costs are not included.'))}</p>`;
    el.querySelector('.scroll').scrollTop = sc; el.querySelector('tbody').onclick = e => { const t = e.target.closest('tr'); if (t) z.c.goTo(+t.dataset.t); }; this.equity(el.querySelector('.eq'), z.c, r);
  },
  equity(box, c, r) {
    const cv = box.querySelector('canvas'), key = box.querySelector('.key'), th = this.theme, T = this.tr, E = r.test.equity, n = E.length, off = r.off, cap = this.state.bt.capital, c0 = c.d.c[off], bh = i => cap * c.d.c[i + off] / c0; if (n < 2) return;
    const W = cv.clientWidth, H = 190, dp = devicePixelRatio || 1; cv.width = W * dp; cv.height = H * dp; const x = cv.getContext('2d'), R = W - 64, B = H - 20; let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { lo = Math.min(lo, E[i], bh(i)); hi = Math.max(hi, E[i], bh(i)); } const k = (hi - lo) * .06 || 1; lo -= k; hi += k;
    const X = i => i / (n - 1) * R, Y = v => 6 + (1 - (v - lo) / (hi - lo)) * (B - 6), grey = th.muted;
    const draw = h => {
      x.setTransform(dp, 0, 0, dp, 0, 0); x.clearRect(0, 0, W, H); x.font = '11px system-ui'; x.textBaseline = 'middle'; const s = niceStep((hi - lo) / 4); x.lineWidth = 1;
      for (let v = Math.ceil(lo / s) * s; v <= hi; v += s) { x.strokeStyle = th.grid; x.beginPath(); x.moveTo(0, Y(v)); x.lineTo(R, Y(v)); x.stroke(); x.fillStyle = th.muted; x.textAlign = 'left'; x.fillText(compact(v), R + 6, Y(v)); }
      x.textAlign = 'left'; x.fillText(fmtTime(c.d.t[off], c.ms, true), 0, H - 7); x.textAlign = 'right'; x.fillText(fmtTime(c.d.t[off + n - 1], c.ms, true), R, H - 7);
      const st = Math.max(1, Math.floor(n / R / 2)); for (const [f, col, w] of [[bh, grey, 1.5], [i => E[i], th.accent, 2]]) { x.beginPath(); for (let i = 0; i < n; i += st) x[i ? 'lineTo' : 'moveTo'](X(i), Y(f(i))); x.lineTo(X(n - 1), Y(f(n - 1))); x.strokeStyle = col; x.lineWidth = w; x.stroke(); }
      if (h != null) { x.strokeStyle = th.muted; x.lineWidth = 1; x.beginPath(); x.moveTo(X(h), 0); x.lineTo(X(h), B); x.stroke(); }
      const i = h == null ? n - 1 : h; key.innerHTML = `<span><u style="background:${th.accent}"></u>${esc(T('Strategy'))} ${fmtP(E[i], 0)}</span><span><u style="background:${grey}"></u>${esc(T('Buy and hold'))} ${fmtP(bh(i), 0)}</span><span>${h == null ? '' : fmtTime(c.d.t[i + off], c.ms, true)}</span>`;
    }; draw(null); cv.onpointermove = e => draw(clamp(Math.round(e.offsetX / R * (n - 1)), 0, n - 1)); cv.onpointerleave = () => draw(null);
  },
  renderOpt() {
    const b = $('panel').querySelector('.body'); if (!b) return; const z = this.strat(), T = this.tr; if (!z) return this.noStrat(b); if (!z.r || z.r.error) { b.textContent = z.r ? z.r.error.message : T('Loading…'); return; }
    const nums = z.r.inputs.filter(x => typeof x.def === 'number'), row = (x, i) => { const v = x.value || x.def, int = Number.isInteger(x.def) && !x.step, r = q => int ? Math.max(x.min ?? -1e9, Math.round(q)) : +q.toFixed(3), a = v ? r(v * .5) : 0, e = v ? r(v * 1.5) : 10, s = r((e - a) / 5) || (int ? 1 : .1); return `<tr data-i="${i}"><td><label><input type="checkbox"${i < 2 ? ' checked' : ''}> ${esc(x.name)}</label></td>${[a, e, s].map(q => `<td><input type="number" step="any" value="${q}"></td>`).join('')}</tr>`; };
    b.innerHTML = `<div class="opt split"><div><p class="note" style="margin-top:0">${esc(T('Tests every combination on the first 70% of history, then checks it on the unseen last 30%. Trust only settings that do well in both.'))}</p><table><thead><tr><th>${esc(z.r.title)}</th><th>${esc(T('From'))}</th><th>${esc(T('To'))}</th><th>${esc(T('Step'))}</th></tr></thead><tbody>${nums.map(row).join('')}</tbody></table><p class="row" style="align-items:center"><button class="primary" data-run>${esc(T('Run'))}</button><button class="quiet" data-stop hidden>${esc(T('Stop'))}</button><span class="cnt muted"></span></p></div><div class="ores"></div></div>`;
    const sets = () => { let o = [{}]; for (const tr of b.querySelectorAll('tr[data-i]')) { const [ck, a, e, s] = tr.querySelectorAll('input'); if (!ck.checked) continue; const x = nums[tr.dataset.i], A = +a.value, E = +e.value, S = Math.abs(+s.value), v = []; if (S > 0) for (let k = 0; A + k * S <= E + 1e-9 && k <= 2000; k++) v.push(+(A + k * S).toFixed(6)); if (!v.length) v.push(A); if (o.length * v.length > 2000) return null; o = o.flatMap(p => v.map(q => ({ ...p, [x.name]: q }))); } return o; };
    const cnt = b.querySelector('.cnt'), run = b.querySelector('[data-run]'), stop = b.querySelector('[data-stop]'), upd = () => { const s = sets(); cnt.textContent = s ? `${s.length} ${T('combinations')}` : T('Too many combinations (limit 2000).'); run.disabled = !s; }; b.oninput = upd; upd();
    const show = R => {
      const el = b.querySelector('.ores'), key = this.optKey || 'netPct', names = Object.keys(R.rows[0].p), v = x => x !== x ? -Infinity : x, rows = R.rows.slice().sort((a, q) => v(q.a[key]) - v(a.a[key])).slice(0, 100), p = x => (x >= 0 ? '+' : '') + x.toFixed(1) + '%', c = x => x >= 0 ? 'up' : 'down';
      el.innerHTML = `<div class="row" style="align-items:center"><label class="muted">${esc(T('Sort by'))} <select>${[['netPct', 'Net profit'], ['sharpe', 'Sharpe'], ['pf', 'Profit factor']].map(([k, t]) => `<option value="${k}"${k === key ? ' selected' : ''}>${esc(T(t))}</option>`).join('')}</select></label><span class="muted">${esc(T('Click a row to use its settings.'))}</span></div><div class="scroll"><table><thead><tr>${names.map(k => `<th>${esc(k)}</th>`).join('')}<th class="num">${esc(T('First 70%'))}</th><th class="num">${esc(T('Last 30%'))}</th><th class="num">${esc(T('Max drawdown'))}</th><th class="num">${esc(T('Trades'))}</th></tr></thead><tbody>${rows.map((r, k) => `<tr data-k="${k}">${names.map(m => `<td>${r.p[m]}</td>`).join('')}<td class="num ${c(r.a.netPct)}">${p(r.a.netPct)}</td><td class="num ${c(r.b.netPct)}">${p(r.b.netPct)}</td><td class="num">${Math.max(r.a.maxDD, r.b.maxDD).toFixed(1)}%</td><td class="num">${r.a.trades} + ${r.b.trades}</td></tr>`).join('')}</tbody></table></div>`;
      el.querySelector('select').onchange = e => { this.optKey = e.target.value; show(R); }; el.querySelector('tbody').onclick = e => { const t = e.target.closest('tr'); if (!t) return; Object.assign(z.s.params, rows[t.dataset.k].p); z.c.runAll(); this.save(); this.toast(T('Settings applied')); };
    };
    run.onclick = async () => { const s = sets(); if (!s) return; run.disabled = true; stop.hidden = false; const r = await this.opt.run('opt', { type: 'optimize', src: this.source(z.s.sid), params: z.s.params, sets: s, bars: z.c.bars(), cfg: this.state.bt }, { timeout: 20000, onProgress: p => cnt.textContent = Math.round(p * 100) + '%' }); run.disabled = false; stop.hidden = true; upd(); if (!r) return; if (r.error) cnt.textContent = r.error.message; else { this.optRows = { key: z.s.uid, r }; show(r); } };
    stop.onclick = () => this.opt.cancel(); if (this.optRows && this.optRows.key === z.s.uid) show(this.optRows.r);
  },
  edit(id, src) { this.state.draft = { id, src }; this.openTab('code'); },
  renderCode() {
    const b = $('panel').querySelector('.body'), T = this.tr, s = this.state; if (!b) return; const d = s.draft || (s.draft = { id: null, src: SCRIPT_TEMPLATE });
    b.innerHTML = `<div class="editor"><div class="left"><textarea spellcheck="false" autocapitalize="off" aria-label="${esc(T('Script editor'))}"></textarea><div class="row" style="align-items:center"><button class="primary">${esc(T('Save and add to chart'))}</button><button class="quiet">${esc(T('New script'))}</button><span id="out" role="status">${BUILTINS.some(x => x.id === d.id) ? esc(T('This is a built-in script. Saving makes your own copy.')) : ''}</span></div></div><div class="help">${HELP[s.lang]}</div></div>`;
    const ta = b.querySelector('textarea'), out = b.querySelector('#out'), [save, nw] = b.querySelectorAll('button'); ta.value = d.src;
    ta.oninput = () => { d.src = ta.value; this.save(); }; nw.onclick = () => this.edit(null, SCRIPT_TEMPLATE);
    const go = async () => {
      const c = this.chart; if (!c.n) return; save.disabled = true; const r = await this.engine.run('editor', { type: 'run', src: d.src, params: {}, bars: c.bars(), cfg: s.bt }); save.disabled = false; if (!r) return;
      out.className = r.error ? 'down' : ''; if (r.error) { out.textContent = `${T('Error')}${r.error.line ? ` (${T('line')} ${r.error.line})` : ''}: ${r.error.message}`; return; }
      let mine = s.scripts.find(x => x.id === d.id); if (mine) mine.src = d.src; else { mine = { id: 'u' + uid(), src: d.src }; s.scripts.push(mine); d.id = mine.id; }
      out.textContent = `${T('Saved')}: ${r.title}` + (r.logs.length ? '\n' + r.logs.join('\n') : '');
      if (!c.cfg.scripts.some(x => x.sid === mine.id)) { if (r.kind === 'strategy') c.cfg.scripts = c.cfg.scripts.filter(x => scriptMeta(this.source(x.sid)).kind !== 'strategy'); c.cfg.scripts.push({ uid: uid(), sid: mine.id, params: {}, h: .28 }); }
      this.charts.forEach(x => { x.legend(); x.runAll(); }); this.save();
    }; save.onclick = go;
    ta.onkeydown = e => { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); ta.oninput(); } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } };
  },

  // ---------- replay ----------
  startReplay() { const c = this.chart; if (!c.n) return; this.stopPlay(); if (c.replay) return c.stopReplay(); c.replay = { n: c.d.t.length, pick: true }; this.onReplay(c); },
  onReplay(c) { if (c === this.chart || !this.charts.length) this.replayUI(); if (!c.replay && this.playing === c) this.stopPlay(); },
  stopPlay() { clearInterval(this.playT); this.playing = null; this.replayUI(); },
  replayUI() {
    const el = $('replay'), c = this.chart, T = this.tr; if (!c || !c.replay) { el.hidden = true; return; } el.hidden = false; const p = this.playing === c;
    el.innerHTML = c.replay.pick ? `<span>${esc(T('Click a bar to start the replay'))}</span><button data-a="exit" aria-label="${esc(T('Exit replay'))}">✕</button>` : `<button data-a="play">${p ? '❚❚ ' + esc(T('Pause')) : '▶ ' + esc(T('Play'))}</button><button data-a="step">${esc(T('Next bar'))} →</button><select aria-label="Speed">${[[1000, '1x'], [500, '2x'], [200, '5x'], [80, '12x']].map(([v, t]) => `<option value="${v}"${v === (this.speed || 500) ? ' selected' : ''}>${t}</option>`).join('')}</select><button data-a="exit">${esc(T('Exit replay'))} ✕</button>`;
    const play = () => { clearInterval(this.playT); this.playing = c; this.playT = setInterval(() => { if (!c.step()) this.stopPlay(); }, this.speed || 500); this.replayUI(); };
    el.onclick = e => { const a = e.target.closest('button')?.dataset.a; if (a === 'play') this.playing === c ? this.stopPlay() : play(); else if (a === 'step') c.step(); else if (a === 'exit') { this.stopPlay(); c.stopReplay(); } };
    el.onchange = e => { this.speed = +e.target.value; if (this.playing === c) play(); };
  },

  // ---------- settings ----------
  settingsDlg() {
    const T = this.tr, s = this.state, b = this.dialog(T('Settings'), `<div class="form"><label for="sl">${esc(T('Language'))}</label><select id="sl"><option value="si"${s.lang === 'si' ? ' selected' : ''}>සිංහල</option><option value="en"${s.lang === 'en' ? ' selected' : ''}>English</option></select><label for="st">${esc(T('Theme'))}</label><select id="st"><option value="dark"${s.theme === 'dark' ? ' selected' : ''}>${esc(T('Dark'))}</option><option value="light"${s.theme === 'light' ? ' selected' : ''}>${esc(T('Light'))}</option></select><label for="su">${esc(T('Rising colour'))}</label><input id="su" type="color" value="${s.up}"><label for="sd">${esc(T('Falling colour'))}</label><input id="sd" type="color" value="${s.down}"><label for="sb">${esc(T('Renko / range box size (0 = auto)'))}</label><input id="sb" type="number" min="0" step="any" value="${this.chart.cfg.box}"><label for="sn">${esc(T('Line break lines'))}</label><input id="sn" type="number" min="1" max="10" step="1" value="${this.chart.cfg.lines}"></div><p class="note">${esc(T('Everything is stored only in this browser.'))}</p><p class="note">${esc(T('Candlewise is free and open source (MIT). Market data from Binance, Bybit and OKX. Not financial advice. Not affiliated with TradingView or any exchange.'))} <a href="https://github.com/yuganthev-png/candlewise" target="_blank" rel="noopener">GitHub</a></p><div class="actions" style="justify-content:flex-start"><button class="quiet" data-e>${esc(T('Export workspace'))}</button><button class="quiet" data-i>${esc(T('Import workspace'))}</button><button class="quiet" data-c>${esc(T('Export chart data (CSV)'))}</button><input type="file" accept=".json,application/json" hidden></div>`), f = b.querySelector('[type=file]');
    b.onchange = async e => {
      const v = e.target.value; if (e.target === f) { let o = null; try { o = this.clean(JSON.parse(await f.files[0].text())); } catch (x) {} if (!o) return this.toast(T('That file is not a valid workspace.')); return this.confirm(T('Import workspace'), T('This replaces your current charts, scripts, drawings and alerts.'), T('Replace'), () => { this.state = o; while (this.charts.length) this.charts.pop().destroy(); this.undo = []; this.applyTheme(); this.build(); this.layout(); this.save(); }); }
      if (e.target.id === 'sb' || e.target.id === 'sn') { const x = +v; if (Number.isFinite(x) && x >= 0) this.setCfg(e.target.id === 'sb' ? { box: x } : { lines: clamp(Math.round(x) || 3, 1, 10) }); return; } if (e.target.id === 'sl') { s.lang = v; this.refreshText(); return this.settingsDlg(); } if (e.target.id === 'st') s.theme = v; if (e.target.id === 'su') s.up = v; if (e.target.id === 'sd') s.down = v; this.applyTheme(); this.renderPanel(); this.save();
    };
    b.querySelector('[data-e]').onclick = () => this.download('candlewise-workspace.json', JSON.stringify(s, null, 1), 'application/json'); b.querySelector('[data-i]').onclick = () => f.click();
    b.querySelector('[data-c]').onclick = () => { const c = this.chart, d = c.d; this.download(`${c.cfg.symbol}-${c.cfg.tf}.csv`, 'time,open,high,low,close,volume\n' + d.t.map((t, i) => [new Date(t).toISOString(), d.o[i], d.h[i], d.l[i], d.c[i], d.v[i]].join(',')).join('\n'), 'text/csv'); };
  },
};
app.start();
