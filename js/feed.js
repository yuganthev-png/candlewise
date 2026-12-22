/* Free public market data from Binance, Bybit and OKX (spot and USDT perpetual futures). No account or API key.
   Symbols: BTCUSDT (Binance), BYBIT:BTCUSDT, OKX:BTCUSDT. Futures carry a ".P" suffix, e.g. BYBIT:BTCUSDT.P
   Every exchange is translated to Binance's data shapes, so the rest of the app needs no exchange-specific code. */
'use strict';
const TF = { '1m': 6e4, '3m': 18e4, '5m': 3e5, '15m': 9e5, '30m': 18e5, '1h': 36e5, '2h': 72e5, '4h': 144e5, '6h': 216e5, '12h': 432e5, '1d': 864e5, '3d': 2592e5, '1w': 6048e5, '1M': 2592e6 };
const QUOTES = ['USDT', 'USDC', 'FDUSD', 'BTC', 'ETH', 'BNB', 'TRY', 'EUR'];
const EXCHANGES = [['binance', 'Binance'], ['bybit', 'Bybit'], ['okx', 'OKX']];
const EX_PREFIX = { binance: '', bybit: 'BYBIT:', okx: 'OKX:' };
const exOf = s => /^BYBIT:/.test(s) ? 'bybit' : /^OKX:/.test(s) ? 'okx' : 'binance';
const isFut = s => /\.P$/.test(s);
const rawSym = s => s.replace(/^[A-Z]+:/, '').replace(/\.P$/, '');
const quoteOf = (sym, list) => list.find(q => sym.endsWith(q) && sym.length > q.length);

/* Binance: one combined-stream websocket with subscribe/unsubscribe batching and reconnect. */
class Sock {
  constructor(urls, onStatus) { Object.assign(this, { urls, onStatus, subs: new Map(), pend: { SUBSCRIBE: new Set(), UNSUBSCRIBE: new Set() }, ws: null, tries: 0, id: 1, hooks: new Set() }); }
  sub(stream, cb) {
    let set = this.subs.get(stream);
    if (!set) { this.subs.set(stream, set = new Set()); this.pend.UNSUBSCRIBE.delete(stream); this.pend.SUBSCRIBE.add(stream); }
    set.add(cb); this.connect(); this.soon();
    return () => {
      set.delete(cb);
      if (!set.size && this.subs.get(stream) === set) { this.subs.delete(stream); if (!this.pend.SUBSCRIBE.delete(stream)) this.pend.UNSUBSCRIBE.add(stream); this.soon(); }
    };
  }
  soon() { if (!this.t) this.t = setTimeout(() => { this.t = 0; this.flush(); }, 250); }
  flush() {
    if (!this.ws || this.ws.readyState !== 1) return;
    for (const method of ['UNSUBSCRIBE', 'SUBSCRIBE']) {
      const p = [...this.pend[method]]; this.pend[method].clear();
      for (let i = 0; i < p.length; i += 150) this.ws.send(JSON.stringify({ method, params: p.slice(i, i + 150), id: this.id++ }));
    }
  }
  status(s) { this.state = s; this.onStatus && this.onStatus(); }
  connect() {
    if (this.ws) return;
    const ws = this.ws = new WebSocket(this.urls[this.tries % this.urls.length]);
    this.status('connecting');
    ws.onopen = () => {
      const again = this.opened; this.opened = true; this.tries = 0; this.status('live');
      this.pend.UNSUBSCRIBE.clear(); this.pend.SUBSCRIBE = new Set(this.subs.keys()); this.flush();
      if (again) this.hooks.forEach(f => f());
    };
    ws.onmessage = e => { const m = JSON.parse(e.data), set = m.stream && this.subs.get(m.stream); if (set) set.forEach(f => f(m.data)); };
    ws.onclose = () => { this.ws = null; this.status('offline'); if (this.subs.size || this.tries < 1) setTimeout(() => this.connect(), Math.min(30000, 1000 * 2 ** this.tries++)); };
  }
}

/* Bybit and OKX: topic websocket. `proto` builds subscribe messages, finds a message's topic and turns raw
   messages into one value per topic (`reduce`, which also keeps order-book state between updates). */
class TopicSock {
  constructor(url, proto, onStatus) { Object.assign(this, { url, proto, onStatus, subs: new Map(), ws: null, tries: 0, hooks: new Set(), add: new Set(), del: new Set() }); }
  sub(topic, cb) {
    let e = this.subs.get(topic);
    if (!e) { this.subs.set(topic, e = { cbs: new Set(), st: {} }); this.del.delete(topic); this.add.add(topic); }
    e.cbs.add(cb); this.connect(); this.soon();
    return () => {
      e.cbs.delete(cb);
      if (!e.cbs.size && this.subs.get(topic) === e) { this.subs.delete(topic); if (!this.add.delete(topic)) this.del.add(topic); this.soon(); }
    };
  }
  soon() { if (!this.t) this.t = setTimeout(() => { this.t = 0; this.flush(); }, 250); }
  flush() {
    if (!this.ws || this.ws.readyState !== 1) return;
    for (const [op, set] of [['unsubscribe', this.del], ['subscribe', this.add]]) {
      const p = [...set]; set.clear();
      for (let i = 0; i < p.length; i += this.proto.batch) this.ws.send(this.proto.msg(op, p.slice(i, i + this.proto.batch)));
    }
  }
  status(s) { this.state = s; this.onStatus && this.onStatus(); }
  connect() {
    if (this.ws) return;
    const ws = this.ws = new WebSocket(this.url);
    this.status('connecting');
    ws.onopen = () => {
      const again = this.opened; this.opened = true; this.tries = 0; this.status('live');
      this.del.clear(); this.add = new Set(this.subs.keys()); this.subs.forEach(e => { e.st = {}; }); this.flush();
      clearInterval(this.pinger); this.pinger = setInterval(() => ws.readyState === 1 && ws.send(this.proto.ping), this.proto.every);
      if (again) this.hooks.forEach(f => f());
    };
    ws.onmessage = ev => {
      if (ev.data === 'pong') return;
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      const k = this.proto.key(m), e = k && this.subs.get(k); if (!e) return;
      const out = this.proto.reduce(k, e.st, m); if (out !== undefined) e.cbs.forEach(f => f(out));
    };
    ws.onclose = () => { clearInterval(this.pinger); this.ws = null; this.status('offline'); if (this.subs.size || this.tries < 1) setTimeout(() => this.connect(), Math.min(30000, 1000 * 2 ** this.tries++)); };
  }
}

/* Order book kept as price→size maps; `snap` replaces it, otherwise rows are updates (size 0 removes). */
function bookApply(st, snap, bids, asks) {
  if (snap || !st.b) { st.b = new Map(); st.a = new Map(); }
  for (const [m, rows] of [[st.b, bids], [st.a, asks]]) for (const r of rows || []) +r[1] ? m.set(r[0], r[1]) : m.delete(r[0]);
  const top = (m, d) => [...m].sort((x, y) => (x[0] - y[0]) * d).slice(0, 20);
  return { bids: top(st.b, -1), asks: top(st.a, 1) };
}

const BYBIT_TF = { '1m': '1', '3m': '3', '5m': '5', '15m': '15', '30m': '30', '1h': '60', '2h': '120', '4h': '240', '6h': '360', '12h': '720', '1d': 'D', '1w': 'W', '1M': 'M' };
const OKX_TF = { '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '2h': '2H', '4h': '4H', '6h': '6Hutc', '12h': '12Hutc', '1d': '1Dutc', '3d': '3Dutc', '1w': '1Wutc', '1M': '1Mutc' };
const OKX_QUOTES = ['USDT', 'USDC', 'BTC', 'ETH', 'EUR'];
const okxInst = s => { const r = rawSym(s), q = quoteOf(r, OKX_QUOTES); if (!q) throw new Error('Unknown OKX pair: ' + s); return r.slice(0, -q.length) + '-' + q + (isFut(s) ? '-SWAP' : ''); };
const noTF = (ex, tf) => new Error(`${ex} has no ${tf} candles`);

const BYBIT = {
  batch: 10, every: 20000, ping: JSON.stringify({ op: 'ping' }),
  msg: (op, topics) => JSON.stringify({ op, args: topics }),
  key: m => m.topic || null,
  reduce(k, st, m) {
    const d = m.data;
    if (k.startsWith('kline.')) { const x = d[d.length - 1]; return x && { k: { t: +x.start, o: x.open, h: x.high, l: x.low, c: x.close, v: x.volume } }; }
    if (k.startsWith('tickers.')) { st.d = m.type === 'delta' ? Object.assign(st.d || {}, d) : { ...d }; return st.d; }
    if (k.startsWith('orderbook.')) { if (m.type !== 'snapshot' && !st.b) return; return bookApply(st, m.type === 'snapshot', d.b, d.a); }
    if (k.startsWith('publicTrade.')) return d.map(t => ({ p: t.p, q: t.v, m: t.S === 'Sell', T: +t.T }));
  },
};
const OKX = {
  batch: 50, every: 25000, ping: 'ping',
  msg: (op, topics) => JSON.stringify({ op, args: topics.map(t => { const [channel, instId] = t.split(':'); return { channel, instId }; }) }),
  key: m => m.arg && m.data ? m.arg.channel + ':' + m.arg.instId : null,
  reduce(k, st, m) {
    const ch = m.arg.channel, d = m.data;
    if (ch.startsWith('candle')) { const x = d[0], sw = m.arg.instId.endsWith('-SWAP'); return x && { k: { t: +x[0], o: x[1], h: x[2], l: x[3], c: x[4], v: sw ? x[6] : x[5] } }; }
    if (ch === 'tickers') return d[0];
    if (ch === 'books') { if (m.action !== 'snapshot' && !st.b) return; return bookApply(st, m.action === 'snapshot', d[0].bids, d[0].asks); }
    if (ch === 'trades') return d.map(t => ({ p: t.px, q: t.sz, m: t.side === 'sell', T: +t.ts }));
    if (ch === 'mark-price' || ch === 'funding-rate') return d[0];
  },
};

const Feed = {
  hosts: { s: ['https://data-api.binance.vision', 'https://api.binance.com'], f: ['https://fapi.binance.com'], bybit: ['https://api.bybit.com'], okx: ['https://www.okx.com'] },
  onStatus: () => {},
  reconnectHooks: new Set(),
  cache: new Map(),
  init() {
    const st = () => this.status();
    this.socks = {
      s: new Sock(['wss://data-stream.binance.vision/stream', 'wss://stream.binance.com:9443/stream'], st),
      fm: new Sock(['wss://fstream.binance.com/market/stream'], st),
      fp: new Sock(['wss://fstream.binance.com/public/stream'], st),
      bs: new TopicSock('wss://stream.bybit.com/v5/public/spot', BYBIT, st),
      bl: new TopicSock('wss://stream.bybit.com/v5/public/linear', BYBIT, st),
      op: new TopicSock('wss://ws.okx.com/ws/v5/public', OKX, st),
      ob: new TopicSock('wss://ws.okx.com/ws/v5/business', OKX, st),
    };
    for (const k in this.socks) this.socks[k].hooks.add(() => this.reconnectHooks.forEach(f => f()));
  },
  /** Worst state among sockets that are in use: offline > connecting > live. */
  status() {
    const used = Object.values(this.socks).filter(s => s.subs.size || s.ws);
    const s = used.some(x => x.state === 'offline') ? 'offline' : used.some(x => x.state === 'connecting') ? 'connecting' : used.length ? 'live' : 'connecting';
    if (s !== this.last) { this.last = s; this.onStatus(s); }
  },
  /** GET JSON, trying each host; waits and retries when the exchange says it is busy (rate limit). */
  async get(path, m = 's') {
    let err; const hosts = this.hosts[m];
    for (let attempt = 0; attempt < 3; attempt++) {
      let busy = false;
      for (const h of [...hosts]) {
        let r, body;
        try { r = await fetch(h + path, { signal: AbortSignal.timeout(15000) }); body = await r.json().catch(() => ({})); } catch (e) { err = e; continue; }
        if (r.status === 429 || body.code === '50011' || body.retCode === 10006) { busy = true; err = new Error('Too many requests'); continue; }
        if (r.ok && m === 'bybit' && body.retCode !== 0) throw new Error(body.retMsg || 'Bybit error');
        if (r.ok && m === 'okx' && body.code !== '0') throw new Error(body.msg || 'OKX error');
        if (r.ok) { if (hosts[0] !== h) hosts.reverse(); return body; }
        err = new Error(body.msg || body.retMsg || 'HTTP ' + r.status);
        if (r.status === 400) throw err;
      }
      if (!busy) break;
      await new Promise(res => setTimeout(res, 700 * (attempt + 1)));
    }
    throw err;
  },
  /** Candles as Binance rows [openTime, open, high, low, close, volume] (strings), oldest first, ending at `end` (inclusive). */
  async klines(symbol, tf, end, limit = 1000, start) {
    const ex = exOf(symbol), f = isFut(symbol), sym = rawSym(symbol);
    if (ex === 'bybit') {
      const iv = BYBIT_TF[tf]; if (!iv) throw noTF('Bybit', tf);
      const r = await this.get(`/v5/market/kline?category=${f ? 'linear' : 'spot'}&symbol=${encodeURIComponent(sym)}&interval=${iv}&limit=${Math.min(1000, limit)}` + (end ? `&end=${end}` : '') + (start ? `&start=${start}` : ''), 'bybit');
      return r.result.list.reverse().map(x => x.slice(0, 6));
    }
    if (ex === 'okx') {
      const bar = OKX_TF[tf]; if (!bar) throw noTF('OKX', tf);
      const inst = okxInst(symbol); let out = [], before = end ? end + 1 : 0;
      while (out.length < limit) {
        const n = Math.min(300, limit - out.length);
        const r = await this.get(before ? `/api/v5/market/history-candles?instId=${inst}&bar=${bar}&limit=${n}&after=${before}` : `/api/v5/market/candles?instId=${inst}&bar=${bar}&limit=${n}`, 'okx');
        const rows = r.data; if (!rows.length) break;
        out = out.concat(rows.map(x => [x[0], x[1], x[2], x[3], x[4], f ? x[6] : x[5]]));
        before = +rows[rows.length - 1][0]; if (start && before <= start) break;
        if (rows.length < n) break;
      }
      return out.reverse().filter(x => !start || +x[0] >= start);
    }
    const q = `/${f ? 'fapi/v1' : 'api/v3'}/klines?symbol=${encodeURIComponent(sym)}&interval=${tf}&limit=${Math.min(f ? 1500 : 1000, limit)}` + (end ? `&endTime=${end}` : '') + (start ? `&startTime=${start}` : '');
    return this.get(q, f ? 'f' : 's');
  },
  /** Candles for [from, to] in pages, for compare lines and higher timeframes. */
  async range(symbol, tf, from, to) {
    let out = [], end = to;
    for (let k = 0; k < 25; k++) {
      const r = await this.klines(symbol, tf, end, 1000); if (!r.length) break;
      out = r.concat(out); if (+r[0][0] <= from || r.length < 1000) break; end = +r[0][0] - 1;
    }
    return out;
  },
  /** Tradable pairs of one exchange with 24h price change and quote volume. Cached for a minute. */
  async symbols(ex = 'binance') {
    const c = this.cache.get(ex); if (c && Date.now() - c.t < 6e4) return c.v;
    const out = [], P = EX_PREFIX[ex], add = (s, base, quote, p, o, v, m) => { if (+v && +p) out.push({ s: P + s, base, quote, p: +p, o: +o || +p, v: +v, m, ex }); };
    let a, b;
    if (ex === 'bybit') {
      [a, b] = await Promise.allSettled([this.get('/v5/market/tickers?category=spot', 'bybit'), this.get('/v5/market/tickers?category=linear', 'bybit')]);
      if (a.status === 'fulfilled') for (const x of a.value.result.list) { const q = quoteOf(x.symbol, QUOTES); if (q) add(x.symbol, x.symbol.slice(0, -q.length), q, x.lastPrice, x.prevPrice24h, x.turnover24h, 'spot'); }
      if (b.status === 'fulfilled') for (const x of b.value.result.list) if (/^[A-Z0-9]+USDT$/.test(x.symbol)) add(x.symbol + '.P', x.symbol.slice(0, -4), 'USDT Perp', x.lastPrice, x.prevPrice24h, x.turnover24h, 'fut');
    } else if (ex === 'okx') {
      [a, b] = await Promise.allSettled([this.get('/api/v5/market/tickers?instType=SPOT', 'okx'), this.get('/api/v5/market/tickers?instType=SWAP', 'okx')]);
      if (a.status === 'fulfilled') for (const x of a.value.data) { const [base, q] = x.instId.split('-'); if (OKX_QUOTES.includes(q)) add(base + q, base, q, x.last, x.open24h, x.volCcy24h, 'spot'); }
      if (b.status === 'fulfilled') for (const x of b.value.data) { const [base, q] = x.instId.split('-'); if (q === 'USDT' || q === 'USDC') add(base + q + '.P', base, q + ' Perp', x.last, x.open24h, x.volCcy24h * x.last, 'fut'); }
    } else {
      [a, b] = await Promise.allSettled([this.get('/api/v3/ticker/24hr?type=MINI'), this.get('/fapi/v1/ticker/24hr', 'f')]);
      if (a.status === 'fulfilled') for (const x of a.value) { const q = quoteOf(x.symbol, QUOTES); if (q) add(x.symbol, x.symbol.slice(0, -q.length), q, x.lastPrice, x.openPrice, x.quoteVolume, 'spot'); }
      if (b.status === 'fulfilled') for (const x of b.value) { const q = ['USDT', 'USDC'].find(z => x.symbol.endsWith(z)); if (q && !x.symbol.includes('_')) add(x.symbol + '.P', x.symbol.slice(0, -q.length), q + ' Perp', x.lastPrice, x.openPrice, x.quoteVolume, 'fut'); }
    }
    if (!out.length) throw (a.reason || b.reason || new Error('No data'));
    out.sort((x, y) => (x.quote === 'USDT' ? 0 : 1) - (y.quote === 'USDT' ? 0 : 1) || y.v - x.v);
    this.cache.set(ex, { t: Date.now(), v: out }); return out;
  },
  /** Loads OKX futures contract sizes (coins per contract) once. */
  okxCt() {
    if (!this.okxCtP) this.okxCtP = this.get('/api/v5/public/instruments?instType=SWAP', 'okx').then(r => { this.okxCtMap = new Map(r.data.map(x => [x.instId, +x.ctVal])); }).catch(() => { this.okxCtP = null; });
    return this.okxCtP;
  },
  /**
   * Live updates in Binance shapes. kind: kline_<tf> → {k:{t,o,h,l,c,v}} | miniTicker → {c,o} |
   * depth → {bids,asks} | aggTrade → {p,q,m,T} | markPrice → {r,T,p}. Returns an unsubscribe function.
   */
  stream(symbol, kind, cb) {
    const ex = exOf(symbol), f = isFut(symbol), sym = rawSym(symbol);
    if (ex === 'bybit') {
      const s = this.socks[f ? 'bl' : 'bs'];
      if (kind.startsWith('kline_')) { const iv = BYBIT_TF[kind.slice(6)]; return iv ? s.sub(`kline.${iv}.${sym}`, cb) : () => {}; }
      if (kind === 'miniTicker') return s.sub('tickers.' + sym, d => d.lastPrice && cb({ c: d.lastPrice, o: d.prevPrice24h || d.lastPrice }));
      if (kind === 'markPrice') return s.sub('tickers.' + sym, d => d.markPrice && cb({ r: d.fundingRate, T: d.nextFundingTime, p: d.markPrice }));
      if (kind === 'depth') return s.sub('orderbook.50.' + sym, cb);
      if (kind === 'aggTrade') return s.sub('publicTrade.' + sym, list => list.forEach(cb));
    } else if (ex === 'okx') {
      const inst = okxInst(symbol), pub = this.socks.op;
      // Futures sizes come in contracts; ct() turns them into coins once the contract sizes are loaded.
      const ct = f ? (this.okxCt(), q => { const k = this.okxCtMap && this.okxCtMap.get(inst); return k ? String(+q * k) : null; }) : q => q;
      if (kind.startsWith('kline_')) { const bar = OKX_TF[kind.slice(6)]; return bar ? this.socks.ob.sub(`candle${bar}:${inst}`, cb) : () => {}; }
      if (kind === 'miniTicker') return pub.sub('tickers:' + inst, d => cb({ c: d.last, o: d.open24h }));
      if (kind === 'depth') return pub.sub('books:' + inst, d => { const z = rows => rows.map(r => [r[0], ct(r[1])]); const out = { bids: z(d.bids), asks: z(d.asks) }; if (!out.bids.some(r => r[1] === null)) cb(out); });
      if (kind === 'aggTrade') return pub.sub('trades:' + inst, list => list.forEach(t => { const q = ct(t.q); if (q !== null) cb({ ...t, q }); }));
      if (kind === 'markPrice') {
        const v = {}, send = () => v.p && v.T && cb({ ...v });
        const a = pub.sub('mark-price:' + inst, d => { v.p = d.markPx; send(); }), b = pub.sub('funding-rate:' + inst, d => { v.r = d.fundingRate; v.T = d.fundingTime; send(); });
        return () => { a(); b(); };
      }
    } else {
      const name = sym.toLowerCase() + '@' + (kind === 'depth' ? 'depth20@100ms' : kind === 'markPrice' ? 'markPrice@1s' : kind);
      return this.socks[f ? (kind === 'depth' ? 'fp' : 'fm') : 's'].sub(name, cb);
    }
    return () => {};
  },
};
Feed.init();
