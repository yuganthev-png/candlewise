/* Free public market data from Binance (spot and USDⓈ-M perpetual futures). No account or API key.
   Futures symbols carry a ".P" suffix, e.g. BTCUSDT.P */
'use strict';
const TF = { '1m': 6e4, '3m': 18e4, '5m': 3e5, '15m': 9e5, '30m': 18e5, '1h': 36e5, '2h': 72e5, '4h': 144e5, '6h': 216e5, '12h': 432e5, '1d': 864e5, '3d': 2592e5, '1w': 6048e5, '1M': 2592e6 };
const QUOTES = ['USDT', 'USDC', 'FDUSD', 'BTC', 'ETH', 'BNB', 'TRY', 'EUR'];
const isFut = s => /\.P$/.test(s);
const rawSym = s => s.replace(/\.P$/, '');

/* One combined-stream websocket with subscribe/unsubscribe batching and reconnect. */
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
  connect() {
    if (this.ws) return;
    const ws = this.ws = new WebSocket(this.urls[this.tries % this.urls.length]);
    this.onStatus && this.onStatus('connecting');
    ws.onopen = () => {
      const again = this.opened; this.opened = true; this.tries = 0; this.onStatus && this.onStatus('live');
      this.pend.UNSUBSCRIBE.clear(); this.pend.SUBSCRIBE = new Set(this.subs.keys()); this.flush();
      if (again) this.hooks.forEach(f => f());
    };
    ws.onmessage = e => { const m = JSON.parse(e.data), set = m.stream && this.subs.get(m.stream); if (set) set.forEach(f => f(m.data)); };
    ws.onclose = () => { this.ws = null; this.onStatus && this.onStatus('offline'); if (this.subs.size || this.tries < 1) setTimeout(() => this.connect(), Math.min(30000, 1000 * 2 ** this.tries++)); };
  }
}

const Feed = {
  hosts: { s: ['https://data-api.binance.vision', 'https://api.binance.com'], f: ['https://fapi.binance.com'] },
  onStatus: () => {},
  reconnectHooks: new Set(),
  init() {
    this.socks = {
      s: new Sock(['wss://data-stream.binance.vision/stream', 'wss://stream.binance.com:9443/stream'], s => this.onStatus(s)),
      fm: new Sock(['wss://fstream.binance.com/market/stream']),
      fp: new Sock(['wss://fstream.binance.com/public/stream']),
    };
    for (const k in this.socks) this.socks[k].hooks.add(() => this.reconnectHooks.forEach(f => f()));
  },
  async get(path, m = 's') {
    let err; const hosts = this.hosts[m];
    for (const h of [...hosts]) {
      try {
        const r = await fetch(h + path, { signal: AbortSignal.timeout(15000) });
        if (r.ok) { if (hosts[0] !== h) hosts.reverse(); return await r.json(); }
        const body = await r.json().catch(() => ({}));
        err = new Error(body.msg || 'HTTP ' + r.status);
        if (r.status === 400) break;
      } catch (e) { err = e; }
    }
    throw err;
  },
  async klines(symbol, tf, end, limit = 1000, start) {
    const f = isFut(symbol), q = `/${f ? 'fapi/v1' : 'api/v3'}/klines?symbol=${encodeURIComponent(rawSym(symbol))}&interval=${tf}&limit=${Math.min(f ? 1500 : 1000, limit)}` + (end ? `&endTime=${end}` : '') + (start ? `&startTime=${start}` : '');
    return this.get(q, f ? 'f' : 's');
  },
  /** Closes for [from, to] in pages, for compare lines and higher timeframes. */
  async range(symbol, tf, from, to) {
    let out = [], end = to;
    for (let k = 0; k < 25; k++) {
      const r = await this.klines(symbol, tf, end, 1000); if (!r.length) break;
      out = r.concat(out); if (r[0][0] <= from || r.length < 1000) break; end = r[0][0] - 1;
    }
    return out;
  },
  async symbols() {
    const [s, f] = await Promise.allSettled([this.get('/api/v3/ticker/24hr?type=MINI'), this.get('/fapi/v1/ticker/24hr', 'f')]), out = [];
    if (s.status === 'fulfilled') for (const x of s.value) {
      const quote = QUOTES.find(q => x.symbol.endsWith(q) && x.symbol.length > q.length);
      if (!quote || !+x.quoteVolume) continue;
      out.push({ s: x.symbol, base: x.symbol.slice(0, -quote.length), quote, p: +x.lastPrice, o: +x.openPrice, v: +x.quoteVolume, m: 'spot' });
    }
    if (f.status === 'fulfilled') for (const x of f.value) {
      const quote = ['USDT', 'USDC'].find(q => x.symbol.endsWith(q)); if (!quote || x.symbol.includes('_') || !+x.quoteVolume) continue;
      out.push({ s: x.symbol + '.P', base: x.symbol.slice(0, -quote.length), quote: quote + ' Perp', p: +x.lastPrice, o: +x.openPrice, v: +x.quoteVolume, m: 'fut' });
    }
    if (!out.length) throw (s.reason || f.reason);
    return out.sort((a, b) => (a.quote === 'USDT' ? 0 : 1) - (b.quote === 'USDT' ? 0 : 1) || b.v - a.v);
  },
  premium(symbol) { return this.get('/fapi/v1/premiumIndex?symbol=' + encodeURIComponent(rawSym(symbol)), 'f'); },
  /** kind: kline_1h | miniTicker | depth | aggTrade | markPrice */
  stream(symbol, kind, cb) {
    const f = isFut(symbol), name = rawSym(symbol).toLowerCase() + '@' + (kind === 'depth' ? 'depth20@100ms' : kind === 'markPrice' ? 'markPrice@1s' : kind);
    return this.socks[f ? (kind === 'depth' ? 'fp' : 'fm') : 's'].sub(name, cb);
  },
};
Feed.init();
