/* Free public market data from Binance. No account or API key. */
'use strict';
const TF = { '1m': 6e4, '3m': 18e4, '5m': 3e5, '15m': 9e5, '30m': 18e5, '1h': 36e5, '2h': 72e5, '4h': 144e5, '6h': 216e5, '12h': 432e5, '1d': 864e5, '3d': 2592e5, '1w': 6048e5, '1M': 2592e6 };
const QUOTES = ['USDT', 'USDC', 'FDUSD', 'BTC', 'ETH', 'BNB', 'TRY', 'EUR'];

const Feed = {
  hosts: ['https://data-api.binance.vision', 'https://api.binance.com'],
  sockets: ['wss://data-stream.binance.vision/stream', 'wss://stream.binance.com:9443/stream'],
  subs: new Map(), pending: { SUBSCRIBE: new Set(), UNSUBSCRIBE: new Set() }, reconnectHooks: new Set(),
  ws: null, tries: 0, msgId: 1, onStatus: () => {},

  async get(path) {
    let err;
    for (const h of [...this.hosts]) {
      try {
        const r = await fetch(h + path, { signal: AbortSignal.timeout(15000) });
        if (r.ok) { if (this.hosts[0] !== h) this.hosts.reverse(); return await r.json(); }
        const body = await r.json().catch(() => ({}));
        err = new Error(body.msg || 'HTTP ' + r.status);
        if (r.status === 400) break;
      } catch (e) { err = e; }
    }
    throw err;
  },
  async klines(symbol, tf, end, limit = 1000) {
    const q = `/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${tf}&limit=${limit}` + (end ? `&endTime=${end}` : '');
    return this.get(q);
  },
  async symbols() {
    const a = await this.get('/api/v3/ticker/24hr?type=MINI'), out = [];
    for (const x of a) {
      const quote = QUOTES.find(q => x.symbol.endsWith(q) && x.symbol.length > q.length);
      if (!quote || !+x.quoteVolume) continue;
      out.push({ s: x.symbol, base: x.symbol.slice(0, -quote.length), quote, p: +x.lastPrice, o: +x.openPrice, v: +x.quoteVolume });
    }
    return out.sort((a, b) => (a.quote === 'USDT' ? 0 : 1) - (b.quote === 'USDT' ? 0 : 1) || b.v - a.v);
  },

  sub(stream, cb) {
    let set = this.subs.get(stream);
    if (!set) { this.subs.set(stream, set = new Set()); this.pending.UNSUBSCRIBE.delete(stream); this.pending.SUBSCRIBE.add(stream); }
    set.add(cb); this.connect(); this.flushSoon();
    return () => {
      set.delete(cb);
      if (!set.size && this.subs.get(stream) === set) { this.subs.delete(stream); if (!this.pending.SUBSCRIBE.delete(stream)) this.pending.UNSUBSCRIBE.add(stream); this.flushSoon(); }
    };
  },
  flushSoon() { if (!this.flushT) this.flushT = setTimeout(() => { this.flushT = 0; this.flush(); }, 250); },
  flush() {
    if (!this.ws || this.ws.readyState !== 1) return;
    for (const method of ['UNSUBSCRIBE', 'SUBSCRIBE']) {
      const p = this.pending[method]; if (!p.size) continue;
      this.ws.send(JSON.stringify({ method, params: [...p], id: this.msgId++ })); p.clear();
    }
  },
  connect() {
    if (this.ws) return;
    const ws = this.ws = new WebSocket(this.sockets[this.tries % this.sockets.length]);
    this.onStatus('connecting');
    ws.onopen = () => {
      const again = this.opened; this.opened = true; this.tries = 0; this.onStatus('live');
      this.pending.UNSUBSCRIBE.clear(); this.pending.SUBSCRIBE = new Set(this.subs.keys()); this.flush();
      if (again) this.reconnectHooks.forEach(f => f()); // fill the gap left while offline
    };
    ws.onmessage = e => { const m = JSON.parse(e.data), set = m.stream && this.subs.get(m.stream); if (set) set.forEach(f => f(m.data)); };
    ws.onclose = () => { this.ws = null; this.onStatus('offline'); setTimeout(() => this.connect(), Math.min(30000, 1000 * 2 ** this.tries++)); };
  },
};
