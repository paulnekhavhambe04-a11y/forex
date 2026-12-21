# Deploy to Netlify
1. Push this folder to GitHub → Netlify → Add new site → Import from Git. Settings come from netlify.toml
   (CLI alternative: `npm i -g netlify-cli && netlify deploy --prod`). Drag-and-drop may skip the functions.
2. Site settings → Environment variables (redeploy after changing):
   - `TWELVE_DATA_KEY`  – gold/forex candles (twelvedata.com). Crypto works without any key (Binance).
   - `METAAPI_TOKEN`, `METAAPI_ACCOUNT_ID` (and `METAAPI_REGION`, default `new-york`) – MT5 data via MetaApi. Optional `MT5_SYMBOLS` (comma list, default `XAUUSD,EURUSD,GBPUSD,USDJPY`).
   - `ANTHROPIC_API_KEY` – AI analyst tab. Optional `ANTHROPIC_MODEL` to override the default model.
3. Tests: `node test/engine.test.js && node test/backtest.test.js`

## Things to know
- Everything you record (paper trades, journal, limits) is stored in THIS browser's localStorage. Clearing site data or switching browser loses it.
- Anyone with your URL can use your Twelve Data / Anthropic quota. Use an unguessable site name and don't share it.
- Calendar uses a free unofficial feed; if it breaks the tab shows an error (never made-up events). Verify big events officially.
- Paper trades only auto-close while their instrument is selected on the Live tab.
- Free data tiers may be delayed; the app marks stale data and refuses to signal.
- Not built: drawings/trendline tools, FVG/order-block overlays on the chart, ADX in the JS engine, breaker/mitigation blocks, inducement, premium/discount zones.
