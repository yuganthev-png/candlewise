/* Paper trading (pretend money, live prices) and the live order book / recent trades panel. */
'use strict';
const FEE = 0.001; // 0.1 % per fill, like a typical exchange taker fee

const Paper = {
  fresh: (cash = 10000) => ({ cash, start: cash, lev: 1, pos: {}, orders: [], hist: [], realized: 0 }),
  get s() { return app.state.paper; },
  price(sym) { const p = app.prices.get(sym); if (p) return p.p; const c = app.charts.find(c => c.cfg.symbol === sym && c.raw.t.length); return c ? c.raw.c[c.raw.c.length - 1] : null; },
  equity() { let e = this.s.cash; for (const [k, p] of Object.entries(this.s.pos)) e += p.qty * (this.price(k) ?? p.avg); return e; },
  exposure(extra = {}) { let x = 0; const all = { ...Object.fromEntries(Object.entries(this.s.pos).map(([k, p]) => [k, p.qty])) }; for (const k in extra) all[k] = (all[k] || 0) + extra[k]; for (const k in all) x += Math.abs(all[k] * (this.price(k) ?? 0)); return x; },
  /** Fill qty (positive = buy, negative = sell) at px. Returns an error message or null. */
  fill(sym, q, px, why, check = true) {
    const s = this.s, p = s.pos[sym] || { qty: 0, avg: 0 }, T = app.tr;
    if (check) { const after = Math.abs((p.qty + q) * px), before = Math.abs(p.qty * px); if (after > before && this.exposure({ [sym]: q }) > this.equity() * s.lev * 1.0001) return T('Not enough buying power'); }
    const fee = Math.abs(q) * px * FEE; let pnl = 0;
    if (p.qty && Math.sign(q) !== Math.sign(p.qty)) { const closed = Math.min(Math.abs(q), Math.abs(p.qty)); pnl = closed * (px - p.avg) * Math.sign(p.qty); }
    const nq = p.qty + q;
    if (Math.abs(nq) < 1e-12) delete s.pos[sym];
    else { const avg = !p.qty || Math.sign(nq) !== Math.sign(p.qty) ? px : Math.sign(q) === Math.sign(p.qty) ? (p.avg * Math.abs(p.qty) + px * Math.abs(q)) / Math.abs(nq) : p.avg; s.pos[sym] = { qty: nq, avg, t: p.t || Date.now() }; }
    s.cash -= q * px + fee; s.realized += pnl - fee;
    s.hist.unshift({ t: Date.now(), sym, q, px, fee, pnl, why }); s.hist.length = Math.min(s.hist.length, 200);
    if (!s.pos[sym]) s.orders = s.orders.filter(o => !(o.sym === sym && o.reduce));
    return null;
  },
  market(sym, q, why = 'market') { const px = this.price(sym); if (!px) return app.tr('No price yet'); return this.fill(sym, q, px, why); },
  place(o) {
    const px = this.price(o.sym); if (!px) return app.tr('No price yet');
    // a limit that is already marketable fills now at the market price
    if ((o.type === 'limit' && (o.q > 0 ? px <= o.price : px >= o.price)) || (o.type === 'stop' && (o.q > 0 ? px >= o.price : px <= o.price))) return this.fill(o.sym, o.q, px, o.type);
    this.s.orders.push({ id: uid(), ...o }); return null;
  },
  onPrice(sym, px) {
    const s = this.s; let hit = false;
    for (const o of [...s.orders]) {
      if (o.sym !== sym || !s.orders.includes(o)) continue;
      const go = o.type === 'limit' ? (o.q > 0 ? px <= o.price : px >= o.price) : (o.q > 0 ? px >= o.price : px <= o.price); if (!go) continue;
      let q = o.q; const p = s.pos[sym];
      if (o.reduce) { if (!p || Math.sign(p.qty) === Math.sign(q)) { s.orders = s.orders.filter(x => x !== o); continue; } q = Math.sign(q) * Math.min(Math.abs(q), Math.abs(p.qty)); }
      s.orders = s.orders.filter(x => x !== o && !(o.oco && x.oco === o.oco));
      // limit fills at its price or better; a stop becomes a market order, so a gap past it fills at the worse market price
      const fp = o.type === 'limit' ? (q > 0 ? Math.min(px, o.price) : Math.max(px, o.price)) : (q > 0 ? Math.max(px, o.price) : Math.min(px, o.price));
      const err = this.fill(sym, q, fp, o.why || o.type, !o.reduce); hit = true;
      app.notify(`${sym}: ${err ? err : (q > 0 ? 'BUY ' : 'SELL ') + fmtQ(Math.abs(q)) + ' @ ' + fmtQ(fp)}`);
    }
    if (this.equity() <= 0 && Object.keys(s.pos).length) { for (const k of Object.keys(s.pos)) this.fill(k, -s.pos[k].qty, this.price(k) ?? s.pos[k].avg, 'liquidated', false); app.notify(app.tr('Paper account liquidated')); hit = true; }
    if (hit) { app.save(); app.sideUI(); app.charts.forEach(c => c.redraw()); }
    else if (app.state.sideTab === 'trade' && (s.pos[sym] || sym === app.chart.cfg.symbol) && !this.rt) this.rt = setTimeout(() => { this.rt = 0; if (app.state.sideTab === 'trade') this.refreshNumbers(); }, 700);
  },
  lines(sym) {
    const out = [], p = this.s.pos[sym], px = this.price(sym);
    if (p) { const u = px ? (px - p.avg) * p.qty : 0; out.push({ price: p.avg, color: p.qty > 0 ? 'buy' : 'sell', text: `${p.qty > 0 ? 'Long' : 'Short'} ${fmtQ(Math.abs(p.qty))}  ${u >= 0 ? '+' : ''}${u.toFixed(2)}` }); }
    for (const o of this.s.orders) if (o.sym === sym) out.push({ price: o.price, color: o.q > 0 ? 'buy' : 'sell', dash: true, text: `${o.why ? o.why.toUpperCase() : (o.q > 0 ? 'Buy ' : 'Sell ') + o.type} ${fmtQ(Math.abs(o.q))}` });
    return out;
  },

  // ---------- side panel ----------
  ui(el) {
    const T = app.tr, s = this.s, sym = app.chart.cfg.symbol, px = this.price(sym), side = this.side || 'buy', type = this.type || 'market';
    el.innerHTML = `<div class="acct"></div>
      <form class="order"><div class="seg"><button type="button" data-side="buy" class="${side === 'buy' ? 'on buy' : ''}">${esc(T('Buy'))}</button><button type="button" data-side="sell" class="${side === 'sell' ? 'on sell' : ''}">${esc(T('Sell'))}</button></div>
      <b>${esc(sym)}</b> <span class="muted px">${px ? fmtQ(px) : ''}</span>
      <div class="seg small">${['market', 'limit', 'stop'].map(t => `<button type="button" data-type="${t}" class="${type === t ? 'on' : ''}">${esc(T({ market: 'Market', limit: 'Limit', stop: 'Stop order' }[t]))}</button>`).join('')}</div>
      ${type !== 'market' ? `<label class="field">${esc(T('Price'))}<input name="price" type="number" step="any" min="0" required value="${this.lastPrice || px || ''}"></label>` : ''}
      <label class="field">${esc(T('Amount (USDT)'))}<input name="amt" type="number" step="any" min="0" required value="${this.lastAmt || 1000}"></label>
      <div class="seg small pct">${[10, 25, 50, 100].map(k => `<button type="button" data-pct="${k}">${k}%</button>`).join('')}</div>
      <div class="row"><label class="field">${esc(T('Stop loss %'))}<input name="sl" type="number" step="any" min="0" placeholder="–"></label><label class="field">${esc(T('Take profit %'))}<input name="tp" type="number" step="any" min="0" placeholder="–"></label></div>
      <button class="primary ${side}">${esc(T(side === 'buy' ? 'Buy' : 'Sell'))} ${esc(sym)}</button><p class="note">${esc(T('Practice only: pretend money, real prices. Fee 0.1% per fill.'))}</p></form>
      <h3>${esc(T('Positions'))}</h3><div class="plist"></div><h3>${esc(T('Open orders'))}</h3><div class="olist"></div><h3>${esc(T('History'))}</h3><div class="hlist"></div>
      <div class="actions" style="justify-content:flex-start"><label class="muted">${esc(T('Leverage'))} <select name="lev">${[1, 2, 3, 5, 10].map(k => `<option${k === s.lev ? ' selected' : ''}>${k}</option>`).join('')}</select></label><button class="quiet" data-reset>${esc(T('Reset account'))}</button></div>`;
    const f = el.querySelector('form');
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.side) { this.side = d.side; this.keep(f); this.ui(el); } else if (d.type) { this.type = d.type; this.keep(f); this.ui(el); }
      else if (d.pct) { f.amt.value = Math.floor(this.equity() * s.lev * d.pct / 100 * 0.995); }
      else if (d.close) { const p = s.pos[d.close]; if (p) { const err = this.market(d.close, -p.qty, 'close'); if (err) app.toast(err); app.save(); app.sideUI(); app.charts.forEach(c => c.redraw()); } }
      else if (d.cancel) { s.orders = s.orders.filter(o => o.id !== d.cancel); app.save(); app.sideUI(); app.charts.forEach(c => c.redraw()); }
      else if (d.go) app.setSymbol(d.go);
      else if ('reset' in d) app.confirm(T('Reset account'), T('Start again with 10,000 pretend USDT? Positions, orders and history are cleared.'), T('Reset account'), () => { app.state.paper = this.fresh(); app.save(); app.sideUI(); app.charts.forEach(c => c.redraw()); });
    };
    el.querySelector('[name=lev]').onchange = e => { s.lev = +e.target.value; app.save(); this.refreshNumbers(); };
    f.onsubmit = e => {
      e.preventDefault(); this.keep(f); const p = this.price(sym), amt = +f.amt.value, lim = f.price ? +f.price.value : p; if (!p) return app.toast(T('No price yet'));
      if (!(amt > 0) || !(lim > 0)) return; const q = amt / lim * (side === 'buy' ? 1 : -1), sl = +f.sl.value, tp = +f.tp.value;
      const err = type === 'market' ? this.market(sym, q) : this.place({ sym, q, type, price: lim }); if (err) return app.toast(err);
      if (sl > 0 || tp > 0) { const oco = uid(), entry = type === 'market' ? p : lim, dir = Math.sign(q); if (sl > 0) s.orders.push({ id: uid(), sym, q: -q, type: 'stop', price: +(entry * (1 - dir * sl / 100)).toPrecision(8), reduce: true, oco, why: 'stop loss' }); if (tp > 0) s.orders.push({ id: uid(), sym, q: -q, type: 'limit', price: +(entry * (1 + dir * tp / 100)).toPrecision(8), reduce: true, oco, why: 'take profit' }); }
      app.toast(`${T(side === 'buy' ? 'Buy' : 'Sell')} ${sym}: ${T(type === 'market' ? 'Filled' : 'Order placed')}`); app.watchSubs(); app.save(); app.sideUI(); app.charts.forEach(c => c.redraw());
    };
    this.refreshNumbers();
  },
  keep(f) { if (f.amt) this.lastAmt = f.amt.value; if (f.price) this.lastPrice = f.price.value; },
  refreshNumbers() {
    const el = $('side').querySelector('.acct'); if (!el) return; const s = this.s, T = app.tr, eq = this.equity(), u = eq - s.cash - Object.values(s.pos).reduce((a, p) => a + 0, 0);
    let unreal = 0; for (const [k, p] of Object.entries(s.pos)) unreal += ((this.price(k) ?? p.avg) - p.avg) * p.qty;
    const tot = eq - s.start, c = x => x >= 0 ? 'up' : 'down', m = x => (x >= 0 ? '+' : '') + x.toFixed(2);
    el.innerHTML = `<div><span>${esc(T('Equity'))}</span><b>${fmtQ(eq)}</b></div><div><span>${esc(T('Total P&L'))}</span><b class="${c(tot)}">${m(tot)} (${m(tot / s.start * 100)}%)</b></div><div><span>${esc(T('Open P&L'))}</span><b class="${c(unreal)}">${m(unreal)}</b></div><div><span>${esc(T('Cash'))}</span><b>${fmtQ(s.cash)}</b></div>`;
    const sym = app.chart.cfg.symbol, pxEl = $('side').querySelector('.order .px'), px = this.price(sym); if (pxEl && px) pxEl.textContent = fmtQ(px);
    $('side').querySelector('.plist').innerHTML = Object.entries(s.pos).map(([k, p]) => { const q = this.price(k) ?? p.avg, pl = (q - p.avg) * p.qty; return `<div class="li"><button data-go="${esc(k)}"><b>${esc(k)}</b> <span class="${p.qty > 0 ? 'up' : 'down'}">${p.qty > 0 ? 'Long' : 'Short'} ${fmtQ(Math.abs(p.qty))}</span><br><span class="muted">${esc(T('Entry'))} ${fmtQ(p.avg)} → ${fmtQ(q)}</span></button><span class="num ${c(pl)}">${m(pl)}<br>${m((q / p.avg - 1) * 100 * Math.sign(p.qty))}%</span><button data-close="${esc(k)}">${esc(T('Close'))}</button></div>`; }).join('') || `<p class="empty">${esc(T('No open positions'))}</p>`;
    $('side').querySelector('.olist').innerHTML = s.orders.map(o => `<div class="li"><span><b>${esc(o.sym)}</b> <span class="${o.q > 0 ? 'up' : 'down'}">${esc(o.why || (o.q > 0 ? 'Buy ' : 'Sell ') + o.type)}</span><br><span class="muted">${fmtQ(Math.abs(o.q))} @ ${o.price}</span></span><span></span><button data-cancel="${esc(o.id)}">${esc(T('Cancel'))}</button></div>`).join('') || `<p class="empty">${esc(T('No open orders'))}</p>`;
    $('side').querySelector('.hlist').innerHTML = s.hist.slice(0, 30).map(h => `<div class="li"><span><b>${esc(h.sym)}</b> <span class="${h.q > 0 ? 'up' : 'down'}">${h.q > 0 ? 'BUY' : 'SELL'}</span> ${fmtQ(Math.abs(h.q))} @ ${fmtQ(h.px)}<br><span class="muted">${fmtTime(h.t, 6e4)} · ${esc(T(h.why))}</span></span><span class="num ${h.pnl ? c(h.pnl - h.fee) : ''}">${h.pnl ? m(h.pnl - h.fee) : ''}</span><span></span></div>`).join('') || `<p class="empty">–</p>`;
  },
};
const fmtQ = x => x == null || x !== x ? '–' : Math.abs(x) >= 1000 ? x.toLocaleString('en-US', { maximumFractionDigits: 2 }) : Math.abs(x) >= 1 ? +x.toFixed(4) + '' : +x.toPrecision(5) + '';

const Book = {
  open(el, sym) {
    this.close(); this.el = el; this.sym = sym; this.bids = []; this.asks = []; this.trades = [];
    el.innerHTML = `<div class="book"><div class="bh"><span>${esc(app.tr('Price'))}</span><span>${esc(app.tr('Amount'))}</span><span>${esc(app.tr('Total'))}</span></div><div class="asks"></div><div class="spread"></div><div class="bids"></div></div><h3>${esc(app.tr('Recent trades'))}</h3><div class="trades"></div>`;
    this.offs = [
      Feed.stream(sym, 'depth', m => { this.bids = m.bids || m.b || []; this.asks = m.asks || m.a || []; this.soon(); }),
      Feed.stream(sym, 'aggTrade', m => { this.trades.unshift([+m.p, +m.q, m.m, m.T]); this.trades.length = Math.min(this.trades.length, 40); this.soon(); }),
    ];
    el.onclick = e => { const r = e.target.closest('[data-p]'); if (r) { Paper.lastPrice = r.dataset.p; Paper.type = Paper.type && Paper.type !== 'market' ? Paper.type : 'limit'; app.state.sideTab = 'trade'; app.sideUI(); } };
  },
  close() { (this.offs || []).forEach(f => f()); this.offs = null; this.el = null; },
  soon() { if (!this.t) this.t = setTimeout(() => { this.t = 0; this.render(); }, 200); },
  render() {
    if (!this.el || !this.el.isConnected) return this.close();
    const rows = 12, a = this.asks.slice(0, rows).map(x => [+x[0], +x[1]]), b = this.bids.slice(0, rows).map(x => [+x[0], +x[1]]);
    let ca = 0, cb = 0; const A = a.map(([p, q]) => [p, q, ca += p * q]), Bq = b.map(([p, q]) => [p, q, cb += p * q]), mx = Math.max(ca, cb) || 1;
    const row = ([p, q, c], cls) => `<div class="br ${cls}" data-p="${p}" style="--w:${(c / mx * 100).toFixed(1)}%"><span>${fmtQ(p)}</span><span>${fmtQ(q)}</span><span>${compact(c)}</span></div>`;
    this.el.querySelector('.asks').innerHTML = A.reverse().map(x => row(x, 'down')).join('');
    this.el.querySelector('.bids').innerHTML = Bq.map(x => row(x, 'up')).join('');
    if (a.length && b.length) this.el.querySelector('.spread').textContent = `${app.tr('Spread')} ${fmtQ(a[0][0] - b[0][0])} (${((a[0][0] / b[0][0] - 1) * 100).toFixed(3)}%)`;
    this.el.querySelector('.trades').innerHTML = this.trades.map(([p, q, m, t]) => { const d = new Date(t); return `<div class="br"><span class="${m ? 'down' : 'up'}">${fmtQ(p)}</span><span>${fmtQ(q)}</span><span class="muted">${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}</span></div>`; }).join('');
  },
};
