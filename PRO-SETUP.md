# Candlewise Pro: AI analysis setup

Free auto analysis works without any of this. These steps switch on the paid **AI analysis**.
Everything here is done with **your own accounts**; never share the keys below with anyone.

## What it costs to run

| Item | Cost |
|---|---|
| Cloudflare Workers + KV (the server) | Free up to 100,000 requests and 1,000 key writes a day. Each analysis uses 1 write. Paid plan $5/month after that. |
| Claude API (the AI) | Pay per use. With the default model `claude-opus-5-6` one analysis is roughly **US$0.05–0.10** (≈5,000 tokens in, 1,000–3,000 out). |

Set the Pro price well above the AI cost. The server allows **20 analyses per key per day** by default (`DAILY_LIMIT`), so one Pro user costs you at most about US$2/day.
To lower the cost you can set `MODEL` to `claude-sonnet-5-6` (about half) or `claude-haiku-5-5` (about 1/20, simpler writing).

The default model `claude-opus-5-6` needs your Anthropic organisation to keep data for 30 days (the normal setting). If your organisation has zero data retention, set `MODEL` to `claude-opus-5-5`.

## 1. Claude API key

1. Sign up at https://platform.claude.com (a Claude Console account, separate from claude.ai).
2. **Billing:** add credit (start with US$5–10).
3. **API keys → Create key.** Copy it; you will paste it into Cloudflare in step 2.

## 2. The server on Cloudflare (no install needed)

1. Sign up at https://dash.cloudflare.com (free).
2. **Storage & databases → KV → Create** a namespace called `candlewise-licenses`.
3. **Compute (Workers) → Create → Worker**, name it `candlewise-pro`, **Deploy**, then **Edit code**.
   Delete the sample code, paste the whole of [`worker/worker.js`](worker/worker.js) and **Deploy**.
4. In the worker: **Settings → Bindings → Add → KV namespace**: variable name `LICENSES`, namespace `candlewise-licenses`.
5. **Settings → Variables and secrets → Add**:
   - `ANTHROPIC_API_KEY`, type **Secret**: your key from step 1.
   - `ADMIN_TOKEN`, type **Secret**: a long random password you make up (for creating licence keys).
   - Optional, type Text: `DAILY_LIMIT` (default 20), `MODEL` (default `claude-opus-5-6`), `ALLOWED_ORIGIN` (default `https://yuganthev-png.github.io`).
6. Note the worker's address, e.g. `https://candlewise-pro.<your-name>.workers.dev`.

## 3. Switch it on in the app

In `js/analysis.js`, fill in the first setting and upload the file to GitHub:

```js
const PRO_CONFIG = { api: 'https://candlewise-pro.<your-name>.workers.dev', buyUrl: 'https://…your payment page…', price: 'US$5 / month' };
```

The **Get Pro** button then appears at the bottom of the Analysis tab.

## 4. Selling keys

Open `https://candlewise-pro.<your-name>.workers.dev/admin`, enter your `ADMIN_TOKEN`, choose the days (30 = one month) and press **Create key**. Send the key to the buyer; they paste it in **Analysis → Get Pro**. The same page checks or revokes a key.

How the buyer pays is up to you; the server works with any method because you create the key after payment. Note:

- **Lemon Squeezy** stopped taking new sellers on 16 Nov 2026 and closes on 31 Mar 2027, and its rules (like Gumroad's and Paddle's) forbid crypto-related products.
- Options that fit a crypto tool: **USDT (TRC20/BEP20) to your own wallet**, a crypto payment gateway, or a Sri Lankan gateway such as **PayHere** (needs a registered business). Check each provider's rules for trading tools before you start.

## සිංහලෙන් කෙටියෙන්

1. platform.claude.com එකේ account එකක් හදලා credit දාලා API key එකක් ගන්න.
2. Cloudflare එකේ KV namespace එකක් සහ Worker එකක් හදලා `worker/worker.js` paste කරන්න. `LICENSES` binding එක, `ANTHROPIC_API_KEY` සහ `ADMIN_TOKEN` secrets දාන්න.
3. `js/analysis.js` එකේ `PRO_CONFIG.api` එකට worker link එක දාලා GitHub එකට upload කරන්න.
4. කෙනෙක් ගෙව්වම `/admin` page එකෙන් key එකක් හදලා එයාට යවන්න.
