/* Screener: runs any indicator script over many coins and lists the newest value of each plot. */
'use strict';
BUILTINS.push({ id: 'scan', cat: 'Screener', src: `indicator('Screener basics', {overlay: false});
const e50 = ta.ema(close, 50), e200 = ta.ema(close, 200), a = ta.atr(14);
plot(ta.rsi(close, input('RSI length', 14, {min: 1})), {title: 'RSI'});
plot(i => (close[i] / close[i - 20] - 1) * 100, {title: 'Change 20 bars %'});
plot(i => (close[i] / e50[i] - 1) * 100, {title: 'vs EMA50 %'});
plot(i => e50[i] > e200[i] ? 1 : -1, {title: 'Trend (EMA50>200)'});
plot(i => a[i] / close[i] * 100, {title: 'ATR %'});
const v = ta.sma(volume, 20);
plot(i => volume[i] / v[i], {title: 'Rel. volume'});` });

const STABLE = /^(USDC|USD1|FDUSD|TUSD|USDP|DAI|BUSD|USDE|PYUSD|RLUSD|BFUSD|XUSD|USDS|EUR|EURI|AEUR|GBP|TRY|BRL|U)$/;
const Screener = {
  engine: null, rows: [], sortK: null, sortD: -1,
  ui(b) {
    const T = app.tr, s = app.state.scan, ind = [...app.state.scripts, ...BUILTINS].map(x => ({ id: x.id, ...scriptMeta(x.src) })).filter(x => x.kind === 'indicator' && x.id !== 'pivots' && !x.id.startsWith('mtf'));
    b.innerHTML = `<div class="row"><label class="field">${esc(T('Exchange'))}<select data-k="ex">${EXCHANGES.map(([k, t]) => `<option value="${k}"${k === (s.ex || 'binance') ? ' selected' : ''}>${t}</option>`).join('')}</select></label><label class="field">${esc(T('Market'))}<select data-k="market"><option value="spot"${s.market === 'spot' ? ' selected' : ''}>Spot USDT</option><option value="fut"${s.market === 'fut' ? ' selected' : ''}>Futures USDT</option></select></label>
      <label class="field">${esc(T('Coins'))}<select data-k="top">${[30, 60, 100, 200].map(k => `<option${k === s.top ? ' selected' : ''}>${k}</option>`).join('')}</select></label>
      <label class="field">${esc(T('Timeframe'))}<select data-k="tf">${['15m', '1h', '4h', '1d', '1w'].map(k => `<option${k === s.tf ? ' selected' : ''}>${k}</option>`).join('')}</select></label>
      <label class="field">${esc(T('Indicator'))}<select data-k="sid">${ind.map(x => `<option value="${esc(x.id)}"${x.id === s.sid ? ' selected' : ''}>${esc(x.title)}</option>`).join('')}</select></label>
      <label class="field">${esc(T('Filter'))}<input data-k="filter" placeholder="RSI < 30" value="${esc(s.filter || '')}" style="width:150px"></label>
      <button class="primary" data-run>${esc(T('Scan'))}</button><button class="quiet" data-stop hidden>${esc(T('Stop'))}</button><span class="muted cnt"></span></div><div class="sres"></div>`;
    b.onchange = e => { const k = e.target.dataset.k; if (!k) return; s[k] = k === 'top' ? +e.target.value : e.target.value; app.save(); if (k === 'filter') this.table(); };
    b.querySelector('[data-k=filter]').oninput = e => { s.filter = e.target.value; this.table(); };
    b.querySelector('[data-run]').onclick = () => this.run(b); b.querySelector('[data-stop]').onclick = () => this.stop();
    if (this.rows.length) this.table();
  },
  stop() { this.cancel = true; this.engine && this.engine.cancel(); },
  async run(b) {
    const T = app.tr, s = app.state.scan, src = app.source(s.sid), cnt = b.querySelector('.cnt'), run = b.querySelector('[data-run]'), stop = b.querySelector('[data-stop]');
    if (!src) return; this.engine = this.engine || new Engine(); this.cancel = false; run.disabled = true; stop.hidden = false; cnt.textContent = T('Loading…');
    try {
      const list = (await Feed.symbols(s.ex || 'binance')).filter(x => x.m === s.market && x.quote.startsWith('USDT') && !STABLE.test(x.base)).slice(0, s.top), out = []; let done = 0, k = 0;
      this.rows = out; this.cols = null;
      const worker = async () => {
        while (k < list.length && !this.cancel) {
          const x = list[k++];
          try {
            const rows = await Feed.klines(x.s, s.tf, undefined, 300); if (this.cancel) return;
            const F = j => Float64Array.from(rows, r => +r[j]), bars = { time: F(0), open: F(1), high: F(2), low: F(3), close: F(4), volume: F(5), ms: TF[s.tf], htf: {} };
            const r = await this.engine.run('scan' + x.s, { type: 'last', src, params: {}, bars });
            if (r && r.error) throw new Error(r.error.message); if (!r) continue;
            if (!this.cols) this.cols = r.cols.map(c => c.title || 'Value');
            out.push({ s: x.s, p: x.p, ch: (x.p / x.o - 1) * 100, v: x.v, vals: r.cols.map(c => c.v) });
          } catch (e) { out.push({ s: x.s, p: x.p, ch: (x.p / x.o - 1) * 100, v: x.v, vals: [], err: e.message }); }
          done++; cnt.textContent = `${done} / ${list.length}`; if (done % 10 === 0) this.table();
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      cnt.textContent = `${out.length} ${T('coins')}`; this.table();
    } catch (e) { cnt.textContent = T('Could not load data') + ': ' + e.message; }
    finally { run.disabled = false; stop.hidden = true; }
  },
  table() {
    const el = $('panel').querySelector('.sres'); if (!el) return; const T = app.tr, cols = this.cols || [], s = app.state.scan;
    let rows = this.rows.slice(), fl = /^\s*(.+?)\s*(<=|>=|<|>|=)\s*(-?[\d.]+)\s*$/.exec(s.filter || ''), bad = false;
    if (fl) { const name = fl[1].toLowerCase(), j = cols.findIndex(c => c.toLowerCase() === name || c.toLowerCase().startsWith(name)), v = +fl[3], op = fl[2], key = ['price', '24h %', 'volume'].indexOf(name); if (j < 0 && key < 0) bad = true; else rows = rows.filter(r => { const x = j >= 0 ? r.vals[j] : [r.p, r.ch, r.v][key]; return op === '<' ? x < v : op === '>' ? x > v : op === '<=' ? x <= v : op === '>=' ? x >= v : Math.abs(x - v) < 1e-9; }); }
    const k = this.sortK; if (k != null) rows.sort((a, b) => { const x = k < 0 ? [a.p, a.ch, a.v][-k - 1] : a.vals[k], y = k < 0 ? [b.p, b.ch, b.v][-k - 1] : b.vals[k]; return ((x ?? -Infinity) - (y ?? -Infinity)) * this.sortD || 0; });
    const head = [['Price', -1], ['24h %', -2], ['Volume', -3], ...cols.map((c, j) => [c, j])], arrow = j => this.sortK === j ? (this.sortD > 0 ? ' ▲' : ' ▼') : '';
    const f = x => x == null || x !== x ? '–' : Math.abs(x) >= 1e4 ? compact(x) : (+x.toFixed(Math.abs(x) >= 100 ? 1 : 2)).toString();
    el.innerHTML = (bad ? `<p class="note warn">${esc(T('Unknown column in filter'))}</p>` : '') + `<div class="scroll" style="max-height:none"><table><thead><tr><th>${esc(T('Coin'))}</th>${head.map(([h, j]) => `<th class="num"><button class="sort" data-s="${j}">${esc(T(h))}${arrow(j)}</button></th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr data-sym="${esc(r.s)}"><td><b>${esc(r.s)}</b>${r.err ? ` <span class="down" title="${esc(r.err)}">!</span>` : ''}</td><td class="num">${fmtQ(r.p)}</td><td class="num ${r.ch >= 0 ? 'up' : 'down'}">${r.ch >= 0 ? '+' : ''}${r.ch.toFixed(2)}%</td><td class="num">${compact(r.v)}</td>${cols.map((c, j) => `<td class="num">${f(r.vals[j])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    el.onclick = e => { const b = e.target.closest('[data-s]'); if (b) { const j = +b.dataset.s; this.sortD = this.sortK === j ? -this.sortD : -1; this.sortK = j; return this.table(); } const r = e.target.closest('tr[data-sym]'); if (r) app.setSymbol(r.dataset.sym); };
  },
};
