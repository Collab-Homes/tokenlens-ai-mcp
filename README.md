# TokenLens AI + AgentTools

[![M8ven Score](https://m8ven.ai/badge/mcp/collab-homes-tokenlens-ai-mcp-9px9nm?v=96eda8a0fda9599a260e54b7ed0883dc)](https://m8ven.ai/mcp/collab-homes-tokenlens-ai-mcp-9px9nm?s=readme&mp=tqg6s0.iDlRkdOH5xlc0vAPu03UM6)

[Reconcile Base USDC payments](#daily-usdc-payment-reconciliation-on-base) across daily batches with saved receipts. A fresh Receipt lookup costs **0.005 USDC**.

Turn **public HTML into JSON** or **compare Base liquidity across four order sizes**. Each direct report costs **0.01 USDC on Base**. Preview results without a wallet. The remote MCP server also offers free coverage and 22 other paid tools.

Browse [TokenLens on x402scan](https://www.x402scan.com/server/bb3d5f78-058f-4dcb-bd94-61f147d1a982) or [inspect the OpenAPI schema](https://tokenlens-ai.igor-3d2.workers.dev/openapi.json). Search for `tokenlens` and choose `POST /v1/extract` for release notes or `GET /v1/liquidity` for price impact.

## Did a payment go through without a report?

Before signing again, check the original transaction and your delivery record. Try [three cases offline](examples/payment-walkthrough.mjs) using a public historical Base transfer and fictional orders. No wallet, network access or purchase is needed. From a clone with Node.js 22+ run

```sh
node examples/payment-walkthrough.mjs
```

| Situation | Local result | Next decision |
|---|---|---|
| The transfer matches and the report is missing | `check_delivery` | Look up the original order and check delivery before retrying |
| The same order is later marked delivered | `match_reported_delivered` with `sameOrderSeenBefore: true` | Keep the existing record |
| A second order claims the transfer | `prior_conflict` | Hold the new claim for review |

**Try this in your workflow.** [Compare your own saved reports locally](#daily-usdc-payment-reconciliation-on-base). Keep them private. If a report is missing, first check your own records or BaseScan. A [fresh structured lookup](#try-a-usdc-receipt-check) costs **0.005 USDC per transaction** on Base, even on a mismatch. A matching event alone cannot establish who owns the order or whether delivery happened.

**Building an agent that repeats a task?** [Tell us what you need and where you stopped](https://github.com/Collab-Homes/tokenlens-ai-mcp/issues/new?template=recurring-workflow.yml). Choose the task, frequency, last step and obstacle. This public GitHub form needs no payment or transaction data. Use fictional examples only. Never post signatures, payment headers, order IDs, wallet information or customer data.

## Daily USDC payment reconciliation on Base

**Can a restart hide a second payment?** Run `node examples/receipt-restart.mjs` from a clone with Node.js 22+. This [synthetic example](examples/receipt-restart.mjs) carries a saved observation into the next run. Expect `check_delivery` after a timeout and `order_conflict` when a different transfer appears for the same order. Rechecking the first transfer keeps the alert. No network, wallet or spending required. [Share a fictional case your agent needs to handle](https://github.com/Collab-Homes/tokenlens-ai-mcp/issues/new?template=recurring-workflow.yml).

**Has this transfer already been used for another order?** Run the [two-day demo](examples/daily-receipts.mjs) in Node.js 22+ from a clone. It uses a [saved public Receipt sample](examples/public-demo-orders.json) and fictional orders. No wallet, API key or network request is needed.

```sh
node examples/daily-receipts.mjs
```

On day one, order A claims a USDC transfer. On day two, order B claims the same transfer. Look for `prior_conflict` in the second result. Keep the order on hold. Reviewing order A again instead produces `seenBefore: true`. Neither result credits money or proves delivery.

**Use your own order records.** Follow the [input format](examples/public-demo-orders.json). Give each order a stable local `orderId`, a public transaction hash `tx`, the expected recipient `to`, and the exact amount in raw units as a string. Add the saved Receipt object as `report` and your own delivery flag as `delivered`. Keep order files private.

```sh
node examples/daily-receipts.mjs orders-01.json --first > review-01.json
node examples/daily-receipts.mjs orders-02.json review-01.json > review-02.json
```

Use `--first` only when starting with no prior history. Pass the most recent successful result into the next run, even after quiet days. Always write to a new file. The cumulative observations record claims, including disputes. A transfer is identified by chain, transaction hash and log index. Review conflicts manually. For concurrent workers, enforce uniqueness in your own order database.

**Did a retry pay twice?** Give each purchase one stable order ID across attempts. If a different transfer matches the same order on a later run, `order_conflict` flags a possible second payment. Both observations stay in the history. Replaying either one keeps the warning. If the new hash has no report yet, `inspect_order_history` pauses lookup planning for that order. Check the original payment and delivery records before doing anything else. Pass one row per order in each run. Use separate IDs for independent purchases. This check assumes one expected transfer per order and cannot determine whether a refund is due.

**Missing a report?** With `limit: 0` the planner prepares no lookups. Set a positive integer limit to prepare unsigned [Receipt](#try-a-usdc-receipt-check) URLs for distinct missing transactions. Only the public hash goes into the URL. Check existing records first. If a prior observation or another row references a saved report for that hash, locate and inspect it locally. The planner never calls the URLs. A fresh report costs **0.005 USDC per transaction** at the listed price, including mismatches. Verify the exact quote before approving any purchase. A payment for the lookup has its own separate transaction.

## Reconcile payments and monitor releases

Run these examples from a clone with Node.js 22+. Both use synthetic data by default and work offline without a wallet.

```sh
node examples/receipt-review.mjs
node examples/watch-pages.mjs
```

### Check a batch of Base payments

**Did the buyer pay but miss the report?** Use [Receipt](#try-a-usdc-receipt-check) to inspect a public USDC transfer. The [local reviewer](examples/receipt-review.mjs) compares saved reports with your order records. A new live lookup costs **0.005 USDC**, including mismatches. You can also inspect a transfer directly on BaseScan.

Run `node examples/receipt-review.mjs orders.json` with an array of rows. Each row takes the expected transaction hash `tx`, recipient `to`, raw amount `units` as a string, a saved Receipt JSON object as `report` and your own boolean delivery record `delivered`. For example, take the [historical sample](https://tokenlens-ai.igor-3d2.workers.dev/samples/receipt.json), set `tx` to its source transaction, `to` to `0x29a57013bbf3fdbe2ccd6d3612fd45fd7ef27984` and `units` to `"1000"`. Leave delivery unknown to see `check_delivery`.

- `check_delivery` means one finalized transfer in the supplied report matches. Check the order and delivery records before taking any action.
- `duplicate_event` flags every row claiming the same log in this batch. Use the [daily reviewer](#daily-usdc-payment-reconciliation-on-base) to flag conflicts across runs. Hold ambiguous or unmatched rows for review.
- `match_reported_delivered` relies on your delivery record. The script cannot authenticate a JSON file, prove who owns an invoice or verify delivery. It never credits an order.

### Investigate an interrupted x402 purchase

The [direct examples](examples/direct.mjs) attach `error.evidence` to an unclear outcome after signing. It contains the expected network, asset, recipient and units. If an HTTP response arrives, the example keeps its status. Even on HTTP 502, it keeps the reported transaction hash when the settlement header indicates success on the expected network and contains a correctly formatted hash. Verify that claim independently. Keep these fields alongside your local order ID. Never log signed payment headers.

If the report body fails to parse, check the original transaction independently before any retry. For Base mainnet, compare a saved Receipt report with the original purchase using `reviewBatch([{ ...error.evidence, report, delivered: false }])`. Use the transaction of the interrupted purchase, not the fee for a later lookup. If the hash is missing, consult the wallet or facilitator. Do not sign again while settlement is uncertain. The examples never retry a signed request automatically.

### Monitor multiple release pages

Run `node examples/watch-pages.mjs pages.json` with public HTML you already collected. The [planner](examples/watch-pages.mjs) skips unchanged snapshots, groups exact copies, then applies your report limit in input order. The demo plans one **0.01 USDC** report for two mirrors, skips one unchanged page and defers one. Set `limit` to zero for no planned reports.

```json
{
  "limit": 1,
  "pages": [
    { "id": "docs", "previous": "<h1>v1</h1>", "current": "<h1>v2</h1>" },
    { "id": "mirror", "previous": "", "current": "<h1>v2</h1>" }
  ]
}
```

Output includes the public HTML in each proposed POST body. Review it locally. The estimate uses raw USDC units and excludes fees. [Request a fresh quote](#compare-page-changes) for each selected document before deciding whether to buy. Compare the result with each page's own prior report. Keep the previous snapshot for deferred or interrupted jobs.

### Export one planned Extract request

Save the JSON above as `pages.json`. Use the first command to review the plan. Choose one of the two export formats for the same snapshot. All commands run offline.

```sh
node examples/watch-pages.mjs pages.json
node examples/watch-pages.mjs pages.json --body 0
node examples/watch-pages.mjs pages.json --mcp 0
```

The index starts at zero in `requests`, after grouping copies and applying your limit. Keep the manifest unchanged between review and export. The example produces one request for both pages.

- **HTTP** · Use the raw `--body` output as the entire JSON body of [POST /v1/extract](#extract-a-public-release-note). For this example it is `{"html":"<h1>v2</h1>"}`. Do not wrap it in quotes.
- **MCP** · Use the `--mcp` output as [tools/call parameters](#connect-an-mcp-client) with automatic payments disabled. It contains `name` and `arguments`.

Keep the full plan private. The exports omit local IDs and previous snapshots. Inspect the current HTML for private data before sending. Stop on empty output or a nonzero exit. Review one fresh quote before authorizing anything. The export does not track spending across runs. After delivery, reuse the single result for both mirrors and compare each with its own previous report.

## Try the tools without a wallet

- [Postman collection](examples/TokenLens.postman_collection.json) · In Postman, choose **Import** and paste the [raw JSON URL](https://raw.githubusercontent.com/Collab-Homes/tokenlens-ai-mcp/main/examples/TokenLens.postman_collection.json) to inspect two saved reports, check WETH coverage and request unsigned Base Sepolia quotes. HTTP 402 is the expected price response.
- [Interactive demo](space/index.html) · Download the HTML and open it locally to compare a release and adjust a WETH alert. No external libraries or tracking.
- [Track public page changes](skills/tokenlens-page-changes/SKILL.md) · [Compare liquidity and price impact](skills/tokenlens-watchlist/SKILL.md)

Preview the three guides directly from the [TokenLens skill index](https://tokenlens-ai.igor-3d2.workers.dev/.well-known/agent-skills/index.json) or GitHub without installing them. Choose one source.

```sh
npx skills add https://tokenlens-ai.igor-3d2.workers.dev --list
npx skills add Collab-Homes/tokenlens-ai-mcp --list
```

To install just one skill, choose the command for your task. Review the linked instructions above before installing. The skills stop before payment.

```sh
npx skills add Collab-Homes/tokenlens-ai-mcp --skill tokenlens-page-changes
npx skills add Collab-Homes/tokenlens-ai-mcp --skill tokenlens-watchlist
```

## Start with one report

[Preview a price with curl](#use-http-directly) for your own public HTML or a covered Base token. No wallet or SDK required.

**Received a 402 on an empty request?** Check for `X-TokenLens-Quote-Only: true` or `quoteOnly: true` in the JSON. Stop before approval even if the price looks right. [Build a request from your HTML](#prepare-a-release-note-locally) or [check a token before quoting](#check-liquidity-for-a-base-token). For a batch, [export just one HTTP body or MCP call](#export-one-planned-extract-request). Request a fresh quote for that exact input.

| Job | Inspect the result for free | Request a fresh report |
| --- | --- | --- |
| Track a new link or heading in release notes | [Extract JSON](https://tokenlens-ai.igor-3d2.workers.dev/samples/extract.json) | [Send public HTML](#compare-page-changes) with `tokenlens_extract` |
| Flag changes in WETH price impact across 10, 100, 1,000 and 10,000 USDC | [Liquidity JSON](https://tokenlens-ai.igor-3d2.workers.dev/samples/liquidity.json) | [Check coverage](#liquidity-alerts) and [review a WETH report purchase](https://tokenlens-ai.igor-3d2.workers.dev/comprar?product=liquidity&lang=en) |

**Try one workflow offline** from a clone with Node.js 22+. Choose the first command for a page diff or the second for a liquidity alert.

```sh
node examples/page-changes.mjs
node examples/alerts.mjs
```

**Already using x402?** Choose one of these imports. Read the [payment controls](#payment-controls) first. Both calls below stop before payment. An unsigned request sends your input to TokenLens. Use only public data.

```js
import { refresh } from './examples/extract-refresh.mjs'
import { refreshLiquidity } from './examples/liquidity-refresh.mjs'

// Extract skips identical HTML. A URL alone is insufficient.
console.log(await refresh('<h1>v1</h1>', '<h1>v2</h1>'))
// Liquidity first checks free coverage for WETH on Base.
console.log(await refreshLiquidity('0x4200000000000000000000000000000000000006'))
```

### Prepare a release note locally

**First snapshot?** Use Node.js 22+ in the repository root to prepare the JSON for `POST /v1/extract` offline. Start with the included public page or replace `space/index.html` with your own UTF-8 file. Remove private data first.

```sh
node examples/extract-refresh.mjs --body space/index.html
```

**Checking for changes?** Pass both snapshots of the same page, earlier file first. The single-file command cannot detect repeats.

```sh
node examples/extract-refresh.mjs --body before.html after.html
```

On success, copy stdout into a raw JSON body with `Content-Type: application/json`. For example, a new heading produces `{"html":"<h1>Release 2</h1>"}`. Only the new HTML goes in the body. Identical files produce exit code 2 and no body. **Stop on any nonzero exit or empty output.** Review the JSON before requesting a quote. Both commands run locally without a wallet. Each approved direct report costs 0.01 USDC on Base. Save the first report and [compare it with a later one](#compare-page-changes) locally.

Run this offline from the repository root with Node.js 22+. Replace the two strings with successive versions of the same public release note. No file upload, network request or wallet access occurs.

```sh
node --input-type=module -e '
  import { planRefresh } from "./examples/extract-refresh.mjs"
  const before = "<h1>Release 1</h1>"
  const after = "<h1>Release 2</h1><p>New documentation.</p>"
  const plan = planRefresh(before, after)
  console.log(plan.action === "skip" ? plan.reason : plan.body)
'
```

If the result is `identical_html`, keep your saved report. Otherwise, use the printed JSON as the entire [Extract POST body](#extract-a-public-release-note) with `Content-Type: application/json`. Send only public content. After delivery, [compare the two saved reports](#compare-page-changes).

## Authorize one direct purchase

For one purchase, pass a final options object with your configured x402 HTTP client and an approval callback, `{ client, approve }`. Review the exact input, recipient, network, asset and amount. Returning boolean `true` can spend real USDC. Save the report and receipt. If delivery is uncertain, stop and check settlement before any retry. An agent can reuse the last successful result to [track page changes](#compare-page-changes) or [flag a liquidity change](#liquidity-alerts).

A price quote is free. The public commands stop at the price by design. To enable delivery in a Node.js app that already has a wallet, use the following function with a **trusted wallet signer** and your own approval interface. Tested with `@x402/core` and `@x402/evm` 2.30.0. Never paste a private key into the example. Stop if your wallet raises a security warning. [Review payment controls](#payment-controls).

```js
import { x402Client, x402HTTPClient } from '@x402/core/client'
import { ExactEvmScheme } from '@x402/evm/exact/client'
import { refresh } from './examples/extract-refresh.mjs'
import { refreshLiquidity } from './examples/liquidity-refresh.mjs'

export async function buyOne(job, signer, confirmOnce, { sepolia = true } = {}) {
  if (typeof confirmOnce !== 'function') throw Error('Approval interface required')
  const wallet = new x402Client()
  wallet.setSpendControls({ maxAmountPerPayment: sepolia ? '$0.002' : '$0.01' })
  wallet.register(sepolia ? 'eip155:84532' : 'eip155:8453', new ExactEvmScheme(signer))
  const options = { sepolia, client: new x402HTTPClient(wallet), approve: confirmOnce }
  if (job.kind === 'extract') return refresh(job.before, job.after, options)
  if (job.kind === 'liquidity') return refreshLiquidity(job.token, { ...options, previous: job.previous })
  throw Error('Choose extract or liquidity')
}
```

Use one job per call. For example, pass `{ kind: 'extract', before: '', after: '<h1>Release 2</h1>' }` or `{ kind: 'liquidity', token: '0x4200000000000000000000000000000000000006' }`. The callback receives the input, URL, network, USDC contract, recipient and atomic units. Render these fields as plain text. Require explicit approval for this exact job. On Base, 10,000 units equal 0.01 USDC.

| Result | What to do |
| --- | --- |
| `skip` | Keep the previous report. No payment requested. |
| `quoted` | Review the price. No payment was signed. |
| `delivered` | Save `report` and `receipt.transaction` separately. |
| Error after signing | Stop. Check the original authorization and settlement before retrying. |

The function defaults to Base Sepolia. Passing `{ sepolia: false }` enables real Base USDC after approval. Testnet deliveries with one transfer per request were verified for [public HTML](https://sepolia.basescan.org/tx/0x6444c66d16f998840420bc2546f1827d47bc2667719100a2bc083569086d4fc4) and [WETH liquidity](https://sepolia.basescan.org/tx/0x8bd74bb89bd870975c9040a6d653a94252d1e551d811d68855426b54bbe8e0a7).

[Find us on Agent402](#find-tokenlens-on-agent402) · [Compare page changes](#compare-page-changes) · [Test x402 checkout](#test-x402-checkout) · [Connect an MCP client](#connect-an-mcp-client) · [Try AgentTools](https://tokenlens-ai.igor-3d2.workers.dev/agenttools) · [Compare liquidity reports](#choose-one-report) · [Payment controls](#payment-controls)

[**Test for free**](https://tokenlens-ai.igor-3d2.workers.dev/demo) · [Build a liquidity alert with Python or JavaScript](#liquidity-alerts)

## Liquidity alerts

[What would trigger a second liquidity check?](https://github.com/Collab-Homes/tokenlens-ai-mcp/issues/new?template=recurring-workflow.yml) Share only a fictional scenario in this public form.

**When should an agent flag a change in WETH liquidity?** Compare two saved Liquidity & Price Impact, Token Verdict AI or Full Token Report responses for the same Base token. The [interactive demo](https://tokenlens-ai.igor-3d2.workers.dev/demo) replays historical WETH data and lets you check current coverage without a wallet.

Clone this repository and run either example from the root. Python 3.10+ and Node.js 22+ work without extra packages. Both commands run offline.

```sh
python examples/alerts.py
node examples/alerts.mjs
```

The [four historical snapshots](examples/alert-samples.json) contain selected fields from test reports on Base market data. The examples return three decisions.

| Change in price impact | Local decision at 50 bps |
| --- | --- |
| +80.717 bps | `alert` |
| 0.000 bps | `no_alert` |
| −134.516 bps with a different fee tier | `review_pool` |

At each block, `maxAbsPriceChangeBps` measures the largest absolute difference in effective quote price across 100, 1,000 and 10,000 USDC relative to the 10 USDC quote. The examples subtract the earlier reading from the later one. An increase at or above the threshold triggers an alert. A change of pool always takes priority. This local rule measures sensitivity to trade size and sends no notifications or orders.

**Check coverage for free** before requesting any paid report. The commands below query WETH on Base. Append `--sepolia` for the test Worker, which also reads Base mainnet market data.

```sh
python examples/alerts.py --coverage 0x4200000000000000000000000000000000000006
node examples/alerts.mjs --coverage 0x4200000000000000000000000000000000000006
```

With MCP, call `tokenlens_coverage` first. Skip the purchase if coverage is false or unknown. For a covered token use `tokenlens_liquidity` without a payment signature to check the price. One direct snapshot costs **0.01 USDC**. Two snapshots at different blocks cost **0.02 USDC**. If you have a saved baseline you need only one new snapshot. Authorize each purchase separately.

[The JavaScript example](examples/liquidity-refresh.mjs) accepts `{ previous: savedReport }` to skip when the coverage block hasn't advanced. An unsigned test with `node examples/liquidity-refresh.mjs --quote-sepolia` checks a WETH quote on the test Worker. It does not sign or trade.

Save the report bodies at two different blocks. To set the threshold to 75 bps, run either command locally.

```sh
python examples/alerts.py earlier.json later.json 75
node examples/alerts.mjs earlier.json later.json 75
```

For your own agent, import [evaluate_alert](examples/alerts.py) or [evaluateAlert](examples/alerts.mjs). The functions return `blocks`, `deltaBps`, `threshold` and `decision`. Reuse the last saved report as your baseline. Treat a pool change as a reason to review the comparison. Quotes can change and cannot guarantee execution.

## Compare x402 services and search visibility

**Which providers are worth investigating?** [Opportunity Radar](https://tokenlens-ai.igor-3d2.workers.dev/agenttools#opportunity) screens up to five directory results for one topic. A report costs **0.02 USDC**. It shows the observed wallet count, volume, largest buyer share and reasons for exclusion. A service needs Base support, payment readiness, online status, at least 20 wallets in 30 days, less than 50% concentration and a separate payout address to qualify. The shortlist can be empty. Use `web-search`, `web-scraping`, `seo`, `news`, `crypto`, `social-media` or `image-generation`.

The data is up to 48 hours old. Activity covers the whole provider and can include tests. It cannot establish sales for a specific endpoint, customer intent, profit or permission to resell. Data from [x402-list.com](https://x402-list.com/methodology/who-uses-the-data) and optional market context from [x402stats — State of x402](https://x402stats.io/), both [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). TokenLens selects fields, applies thresholds and labels exclusions.

**Where did your domain lose visibility?** [Competitor Radar AI](https://tokenlens-ai.igor-3d2.workers.dev/agenttools#competitor) costs **0.03 USDC**. Supply three public search terms and ordered domain lists, each starting at position 1 with up to 10 results. Code calculates positions and shared competitors. Workers AI selects one term to review using the metrics alone. The paid endpoint does not run live searches.

Run these examples locally with Node 22+. The first command formats sample data offline. The others check unsigned price offers.

```sh
node examples/rankings.mjs --file examples/rankings.json
node examples/agenttools.mjs competitor
node examples/agenttools.mjs opportunity
```

Pass the formatted JSON to `tokenlens_competitor` or POST it to `/v1/competitor`. Use only public data you have permission to share. Use `previous: "none"` on the first run, then reuse `nextBaseline` for the same country, terms, order and depths. Zero means absent from a sample. Positive deltas indicate improvement.

Optionally, with your own [SerpKite account](https://serpkite.com/docs/quickstart), set `SERPKITE_API_KEY` locally. Running `node examples/rankings.mjs --use-serpkite-credits input.json` makes **three potentially billable searches** using the terms, language and market in your file. It ignores the offline rows, sends the key only to SerpKite and prints the formatted input locally. Review before submitting. Never include the key in the TokenLens request.

## Track liquidity on Base

**Which tokens on your watchlist are worth a closer look?** [Token Verdict AI](https://payapi.market/api/tokenlens-ai-token-verdict-ai) ranks the effect of order size, the gap between forward and reverse quotes, and fee tier coverage. A fresh assessment costs **0.02 USDC per covered token**. [Inspect a historical WETH verdict](https://tokenlens-ai.igor-3d2.workers.dev/samples/verdict.json) or [read the agent instructions](skills/tokenlens-watchlist/SKILL.md).

From a clone of this repository, run this free preview with Node.js 22 or newer. It checks WETH and cbBTC by default. Supply your own public Base contract addresses as arguments to replace the defaults.

```sh
node examples/watchlist.mjs
```

If both qualify, two separate reports would cost 0.04 USDC. The preview spends zero, removes duplicates and prints a JSON subtotal for valid offers only. It never signs or buys. Check [wallet safety](#payment-controls) before any purchase.

### Compare two snapshots for free

See what changed between two Base blocks. Run the first command to compare two historical WETH samples, or the second with two saved Liquidity & Price Impact, Token Verdict AI or Full Token Report JSON responses. Saved files stay on your machine. Neither command makes a purchase.

```sh
node examples/compare.mjs
node examples/compare.mjs yesterday.json today.json
```

The output reports the later value minus the earlier one in basis points. A positive `maxTwoQuoteGap` means the widest gap grew. If `feeTierChanged` is true, the snapshots use different pools. Check both block numbers before treating a difference as a trend. The example checks the input format and does not authenticate the files.

**Prompt for a daily review**

> Check coverage on my Base watchlist. Show the cost of refreshing each verdict and stop before payment. If I provided two saved reports for a token, show how its price sensitivity changed in basis points and whether the selected fee tier changed. Include both block numbers.

## Choose a first call

| Your agent needs to answer | Start with | Price on Base |
| --- | --- | ---: |
| Did this USDC transfer reach the right recipient for the expected amount? | [Compare a transfer](#try-a-usdc-receipt-check) | 0.005 USDC |
| Did a transaction execute successfully and reach finality? | [Inspect a transaction result](https://tokenlens-ai.igor-3d2.workers.dev/samples/transaction.json) | 0.005 USDC |
| How do quotes change with order size? | [Check token coverage](#check-coverage-for-free), then request liquidity if covered | Free coverage, 0.01 USDC for liquidity |
| Can I turn public HTML into readable Markdown? | [Inspect the Markdown output](https://tokenlens-ai.igor-3d2.workers.dev/samples/markdown.json) | 0.01 USDC |
| Which sentences summarize this public document? | [See the original sentences selected by the model](https://tokenlens-ai.igor-3d2.workers.dev/samples/summary.json) | 0.02 USDC |

**Independent payment check.** [PayAPI Market verified the USDC receipt route](https://payapi.market/api/tokenlens-ai-base-usdc-transfer-receipt) with a [0.005 USDC payment on Base](https://basescan.org/tx/0x2a5b36874efbf5aaeb0e0e0cd14c0f9de0906338574254dfb585daee5a6e9a0e). This check covers the receipt route only. Browse the [HTTP directory](https://agent-tools.cloud/services/tokenlens-ai-igor-3d2-workers-dev-sub4361) or the [remote MCP server](https://agent-tools.cloud/mcp/servers/tokenlens-ai-agenttools).

## Compare page changes

[Which page change would make your agent act?](https://github.com/Collab-Homes/tokenlens-ai-mcp/issues/new?template=recurring-workflow.yml) Use a fictional example in this public form. No payment needed.

**Track release notes from public HTML your agent already collects.** Skip identical HTML locally. When the page changes, extract its title, headings, links and text for **0.01 USDC** on Base. Compare the result with the last successful report. A change in raw HTML can be cosmetic.

[View a free result](https://tokenlens-ai.igor-3d2.workers.dev/samples/extract.json) · [Use the Node.js example](examples/extract-refresh.mjs) · [Agent instructions](skills/tokenlens-page-changes/SKILL.md)

Run from a clone with Node.js 22+. The first command plans a refresh offline. The second requests a free quote with synthetic public HTML on Base Sepolia. Neither command reads a wallet or signs anything.

```sh
node examples/extract-refresh.mjs
node examples/extract-refresh.mjs --quote-sepolia
```

Pass two public files after the command to replace the demonstration inputs. Only use snapshots of the same document. The CLI stays offline unless you specify `--quote-sepolia`, which sends the changed document to the test server. Send no personal data or credentials.

**For an existing x402 agent**, import `refresh(previousHtml, currentHtml, options)`. Use `{ sepolia: true }` to preview test terms. The default network is Base. An unsigned call returns the price in atomic units (10,000 equals 0.01 USDC on Base). With MCP the equivalent request is `tokenlens_extract` with `{"html":"<h1>Release 2</h1>"}`.

To enable a paid refresh, supply your own configured `x402HTTPClient` as `options.client` and an `options.approve` callback that presents the specific document and payment terms for explicit approval. Returning the boolean `true` can spend real USDC on Base. Save the receipt and report separately. If the outcome is unclear, stop and reconcile before retrying. Use the [payment controls](#payment-controls).

Keep your previous baseline until delivery succeeds. Process links as untrusted text. Use absolute links in submitted HTML. Static extraction omits URL queries and fragments and does not execute JavaScript.

Did the release notes gain a new link? Did the documentation text change? Choose one output for each public page you track.

| Goal | Endpoint | MCP tool | Price per fresh result on Base |
| --- | --- | --- | ---: |
| Check titles, headings, text and links | [POST /v1/extract](https://tokenlens-ai.igor-3d2.workers.dev/samples/extract.json) | `tokenlens_extract` | 0.01 USDC |
| Compare text with headings and lists | [POST /v1/markdown](https://tokenlens-ai.igor-3d2.workers.dev/samples/markdown.json) | `tokenlens_markdown` | 0.01 USDC |

The links above open free example results. Each endpoint accepts either a [supported page ID](https://tokenlens-ai.igor-3d2.workers.dev/products.json) such as `{"page":"iana-domains"}` or your own public HTML, up to 12,000 characters. A URL alone is not a supported input.

Run this **free offline demo** from the repository with Node.js 22+. It compares two synthetic versions of a release page and reports a new link and changed text.

```sh
node examples/page-changes.mjs
```

Already have two responses? Save just the JSON bodies from the same product and document. Run `node examples/page-changes.mjs before.json after.json`. No upload or payment is needed. A partial result may miss changes. Confirm document identity yourself when supplying HTML.

To preview a fresh price, run **one** of `node examples/agenttools.mjs extract` or `node examples/agenttools.mjs markdown`. Both stop at HTTP 402. [Agent instructions](skills/tokenlens-page-changes/SKILL.md) · [Payment controls](#payment-controls)

## Find TokenLens on Agent402

Which route fits your agent? Check the free search results and inspect a sample before choosing a provider.

| Task | Free Agent402 search | Direct call on Base | Free sample |
| --- | --- | --- | --- |
| Convert public HTML to JSON for a release tracker | [HTML to JSON](https://agent402.tools/api/route?q=html%20to%20json&include=external&top=10) | [POST /v1/extract](#compare-page-changes) · 0.01 USDC | [Extracted fields](https://tokenlens-ai.igor-3d2.workers.dev/samples/extract.json) |
| Compare WETH quotes by order size | [Token liquidity and price impact on Base](https://agent402.tools/api/route?q=token%20liquidity%20price%20impact%20Base&include=external&top=10) | [GET /v1/liquidity](#tokenlens-liquidity-reports) · 0.01 USDC | [Quote sizes](https://tokenlens-ai.igor-3d2.workers.dev/samples/liquidity.json) |

Run the [free lookup](examples/agent402.mjs) from a clone with Node.js 22+. It reads public catalogs without a wallet, calls no paid endpoint and prints direct and routed prices separately.

```sh
node examples/agent402.mjs extract
node examples/agent402.mjs liquidity
```

If the free ranking search times out after 15 seconds, the example retries that search once. If both attempts time out, `searchStatus` shows the error and the rank stays unknown. You can still use the direct catalog price and sample when available. This retry applies only to the public search. Never repeat a signed request based on a search error.

Check `sellerIndex` and `searchStatus` separately. If the [seller index](https://agent402.tools/api/index?seller=tokenlens-ai.igor-3d2.workers.dev) returns HTTP 404, the lookup still shows the direct Base catalog price and sample. A null `callableNow` means routing is unknown. A null rank with a successful search means the route was outside the returned results. The index reports `executeViaCallableNow` and `executeViaLane` per route. An initial listing can be callable while `routerDispatchEligible` is false. Search rank alone cannot confirm routing.

For a direct workflow, [compare two public HTML files locally](#prepare-a-release-note-locally) or [compare liquidity between blocks](#liquidity-alerts). [Start with one report](#start-with-one-report) and check the current terms before any payment. This lookup never purchases a report or switches providers.

Agent402 buyers must opt in to external sellers with `include: "external"`. The router can select another provider and charge its own price. To choose TokenLens specifically, use its [direct API](https://tokenlens-ai.igor-3d2.workers.dev/agents.md) or [MCP server](#connect-an-mcp-client). Confirm the current payment terms before authorizing a purchase. See [Agent402 routing](https://agent402.tools/docs/Calling-the-Router).

## Find a tool in Coinbase Bazaar

Which tools can your agent discover before connecting a wallet? The [discovery example](examples/bazaar.mjs) compares the [Coinbase merchant catalog](https://api.cdp.coinbase.com/platform/v2/x402/discovery/merchant?payTo=0xEA3BA7d56E3B7e58B399C92f4B4521023EA60067&limit=100&offset=0) with the [TokenLens price list](https://tokenlens-ai.igor-3d2.workers.dev/products.json). It prints matching Base routes, MCP names and USDC prices without calling a paid endpoint. Run it from a clone of this repository with Node.js 22 or newer.

```sh
node examples/bazaar.mjs
```

For example, `POST /v1/markdown` maps to `tokenlens_markdown` over MCP. [HTML to Markdown](https://payapi.market/api/tokenlens-ai-html-to-markdown) accepts public HTML. [AI document digest](https://payapi.market/api/tokenlens-ai-ai-document-digest) takes plain text and returns selected sentences. Each is a separate purchase. Preview both prices with these unsigned requests.

```sh
node examples/agenttools.mjs markdown
node examples/agenttools.mjs summary
```

Always check a fresh quote for your actual input before authorizing payment.

## Try a USDC receipt check

[Rehearse a missing delivery offline](#did-a-payment-go-through-without-a-report) before looking up a new transaction.

**Did the right address receive the exact amount?** [Inspect a finalized Base transfer](https://tokenlens-ai.igor-3d2.workers.dev/samples/receipt.json) and compare the recipient and raw units in the same log. The sample is public. A live comparison costs **0.005 USDC** even when the amount does not match.

To see the price without installing a client, run this unsigned request with plain curl. Expect HTTP 402 and a `payment-required` header. Stop here for a free preview.

```sh
curl -i 'https://tokenlens-ai.igor-3d2.workers.dev/v1/receipt?tx=0xcf506036bae004f39d28208ca02e659fa6e63176e8df8a43e28676df598427c7'
```

[Experimentar em português](https://tokenlens-ai.igor-3d2.workers.dev/agenttools/receipt) · [All 24 paid routes](https://tokenlens-ai.igor-3d2.workers.dev/.well-known/x402) · [OpenAPI with prices](https://tokenlens-ai.igor-3d2.workers.dev/openapi.json)

**Run a free comparison in Node.js 22+** from a clone of this repository. The demo checks the [receipt skill](skills/tokenlens-usdc-receipt/SKILL.md) against its published digest, then compares two amounts with one historical transfer. It uses no wallet, signing code or API key.

```sh
node examples/receipt-demo.mjs
```

Expect a match at 1,000 atomic units and a mismatch at 1,001. Both checks run locally on the same public sample. Add `--sepolia` for the separate test fixture.

See the [free skill previews](#try-the-tools-without-a-wallet) and [API catalog](https://tokenlens-ai.igor-3d2.workers.dev/.well-known/api-catalog).

Start with the [free finalized transfer sample](https://tokenlens-ai.igor-3d2.workers.dev/samples/receipt.json). The request below asks for the price of listing eligible transfers in a public Base transaction. To compare a transfer with an invoice, add both `to` and `units`, where `"5000"` means 0.005 USDC.

```json
{
  "name": "tokenlens_receipt",
  "arguments": {
    "tx": "0xcf506036bae004f39d28208ca02e659fa6e63176e8df8a43e28676df598427c7"
  }
}
```

Check `source.chainId`, `source.tx` and the individual `transfers`. A comparison can return `matched: false` and still be billable. Track the chain, transaction and log index before crediting a payment. A transfer alone cannot link a payment to an invoice.

## Run a free price check

Clone this repository, then run these commands in its root with Node.js 22 or newer. No dependencies, wallet access, payment headers or private keys are needed. The program checks the network, native USDC address, payee, price and exact resource URL. It exits before signing.

```sh
node examples/agenttools.mjs receipt --sepolia
node examples/agenttools.mjs markdown
node examples/agenttools.mjs all
```

## Test x402 checkout

Need to check whether a client can settle a payment and read a receipt? Start with the free [example response](https://tokenlens-ai.igor-3d2.workers.dev/samples/payment.json). From a clone, preview the terms with Node.js 22 or newer.

```sh
node examples/agenttools.mjs payment --sepolia
node examples/agenttools.mjs payment
```

Both commands stop at HTTP 402. For the nine tools below with empty input, send a GET without a query string or call the MCP tool with an empty object. Each paid call costs **0.005 USDC on Base** or **0.001 test USDC on Base Sepolia**. Read the [payment controls](#payment-controls) before signing.

- Use [payment](https://tokenlens-ai.igor-3d2.workers.dev/agenttools#payment) for a new diagnostic purchase. Compare `result.transaction` with the transaction in the x402 settlement receipt. To investigate an existing transfer, use `tokenlens_receipt`.
- Use [quote](https://tokenlens-ai.igor-3d2.workers.dev/agenttools#quote) for a paid snapshot of all prices in atomic units with the payee. The [public catalog](https://tokenlens-ai.igor-3d2.workers.dev/products.json) and individual unsigned quotes are free.
- Replaying an identical signed request returns the same result within 24 hours, including time, UUID and random values. Never use these values as secrets. The IP tool returns the connection seen by Cloudflare, which may belong to a proxy. Its response is also retained for recovery.

## AgentTools price list

Use the exact MCP name shown below. For HTTP, drop the `tokenlens_` prefix and use `/v1/<name>`. Each tool costs 0.001 test USDC on Base Sepolia. Inputs are strings.

| MCP tool | Example input | Base USDC | Free output |
| --- | --- | ---: | --- |
| `tokenlens_ping` | GET · `{}` | 0.005 | [Paid checkout probe](https://tokenlens-ai.igor-3d2.workers.dev/samples/ping.json) |
| `tokenlens_payment` | GET · `{}` | 0.005 | [Receipt for this purchase](https://tokenlens-ai.igor-3d2.workers.dev/samples/payment.json) |
| `tokenlens_quote` | GET · `{}` | 0.005 | [All route prices and payee](https://tokenlens-ai.igor-3d2.workers.dev/samples/quote.json) |
| `tokenlens_status` | GET · `{}` | 0.005 | [Service and facilitator configuration](https://tokenlens-ai.igor-3d2.workers.dev/samples/status.json) |
| `tokenlens_time` | GET · `{}` | 0.005 | [UTC clock](https://tokenlens-ai.igor-3d2.workers.dev/samples/time.json) |
| `tokenlens_uuid` | GET · `{}` | 0.005 | [UUID v4](https://tokenlens-ai.igor-3d2.workers.dev/samples/uuid.json) |
| `tokenlens_random` | GET · `{}` | 0.005 | [Unsigned integer and hex bytes](https://tokenlens-ai.igor-3d2.workers.dev/samples/random.json) |
| `tokenlens_ip` | GET · `{}` | 0.005 | [Connecting IP and version](https://tokenlens-ai.igor-3d2.workers.dev/samples/ip.json) |
| `tokenlens_network` | GET · `{}` | 0.005 | [USDC contract and latest RPC height](https://tokenlens-ai.igor-3d2.workers.dev/samples/network.json) |
| `tokenlens_receipt` | GET · `tx` and optional `to`, `units` | 0.005 | [Transfers](https://tokenlens-ai.igor-3d2.workers.dev/samples/receipt.json) |
| `tokenlens_transaction` | GET · `tx` | 0.005 | [Execution and finality](https://tokenlens-ai.igor-3d2.workers.dev/samples/transaction.json) |
| `tokenlens_balance` | GET · `address` | 0.005 | [ETH and USDC](https://tokenlens-ai.igor-3d2.workers.dev/samples/balance.json) |
| `tokenlens_gas` | GET · `gas=21000` | 0.005 | [L2 execution only](https://tokenlens-ai.igor-3d2.workers.dev/samples/gas.json) |
| `tokenlens_address` | GET · `address` | 0.005 | [Checksum and code](https://tokenlens-ai.igor-3d2.workers.dev/samples/address.json) |
| `tokenlens_convert` | GET · `amount=1&asset=ETH&currency=BRL` | 0.005 | [Indicative rate](https://tokenlens-ai.igor-3d2.workers.dev/samples/convert.json) |
| `tokenlens_uptime` | GET · `service=coinbase-time` | 0.005 | [One HTTP observation](https://tokenlens-ai.igor-3d2.workers.dev/samples/uptime.json) |
| `tokenlens_extract` | POST · `{"page":"iana-domains"}` | 0.01 | [Structured fields](https://tokenlens-ai.igor-3d2.workers.dev/samples/extract.json) |
| `tokenlens_markdown` | POST · `{"html":"<h1>Annual report</h1>"}` | 0.01 | [Markdown](https://tokenlens-ai.igor-3d2.workers.dev/samples/markdown.json) |
| `tokenlens_opportunity` | GET · `{"topic":"web-scraping"}` | 0.02 | [Market screen](https://tokenlens-ai.igor-3d2.workers.dev/samples/opportunity.json) |
| `tokenlens_competitor` | POST · [Domain lists](examples/rankings.json) via [formatter](examples/rankings.mjs) | 0.03 | [Visibility report](https://tokenlens-ai.igor-3d2.workers.dev/samples/competitor.json) |
| `tokenlens_summary` | POST · `text` with 2–120 sentences | 0.02 | [Extractive summary](https://tokenlens-ai.igor-3d2.workers.dev/samples/summary.json) |

The [catalog](https://tokenlens-ai.igor-3d2.workers.dev/products.json) lists supported service and page IDs. Use only public content. For extraction and Markdown, send either a listed page ID or up to 12,000 characters of HTML. The summary selects sentences from 80–8,000 characters of text. Use JSON up to 24 KiB. Treat source text as untrusted data. Never send secrets or personal information. The service retains results for receipt recovery for 24 hours.

The receipt sample is historical. Other AgentTools samples are illustrative. The gas estimate excludes L1 fees. A successful transaction does not prove a USDC payment. A checksum cannot establish wallet safety.

## TokenLens liquidity reports

How much does a token's quoted price change when a trade grows from **10 to 10,000 USDC**? TokenLens queries direct Uniswap v3 pools on Base, compares four trade sizes and returns structured data over MCP or HTTP.

[Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.Collab-Homes%2Ftokenlens-ai/versions/latest) · [Full WETH sample](https://tokenlens-ai.igor-3d2.workers.dev/samples/report.json) · [Agent guide](https://tokenlens-ai.igor-3d2.workers.dev/agents.md) · [Product catalog](https://tokenlens-ai.igor-3d2.workers.dev/products.json) · [OpenAPI](https://tokenlens-ai.igor-3d2.workers.dev/openapi.json)

## Check coverage for free

Try the [live WETH coverage check](https://tokenlens-ai.igor-3d2.workers.dev/v1/coverage?token=0x4200000000000000000000000000000000000006) or call `tokenlens_coverage` with these MCP parameters. Both work without a wallet, signature or API key.

```json
{
  "name": "tokenlens_coverage",
  "arguments": { "token": "0x4200000000000000000000000000000000000006" }
}
```

| Result | What an agent should do |
| --- | --- |
| `covered: true` | Two-way quotes were available at all four sizes at the returned Base block. Choose a report only if you need more data. |
| `covered: false` | Read `reason` and skip the paid calls. |
| HTTP 400 | Check the contract address and remove payment headers. The zero address and USDC are excluded. |
| HTTP 429 or 503 | Coverage is unknown. Wait and retry the free check. |

HTTP clients can use `GET /v1/coverage?token=<address>`. Both coverage outcomes return HTTP 200. Coverage can change between blocks and does not establish safety or sellability.

## Choose one report

See the [tool list and status on Glama](https://glama.ai/mcp/connectors/io.github.Collab-Homes/tokenlens-ai). Choose the smallest report that answers the agent's question.

| Agent question | Request | Fields to read |
| --- | --- | --- |
| How much WETH would 1,000 USDC buy in this pool? | `tokenlens_liquidity` | Match `quotes[].usdcIn` and divide `tokenOutRaw` by `10 ** source.decimals`. |
| Which measured issue should I investigate first? | `tokenlens_verdict` | Read `ai.priority`, `ai.summary` and `assessment`. This response omits the quote rows. |
| Can I check the pool choice and the AI assessment at the same block? | `tokenlens_report` | Read `tiers`, `quotes`, `assessment`, `ai` and `source.blockHash`. Skip the two smaller calls. |

Both smaller reports together cost 0.03 USDC on Base and may use different blocks. Choose the 0.05 USDC report when the shared block or fee-tier comparison matters. Buying all three would cost 0.08 USDC and repeat work.

## Try it without a wallet

At [Base block 72,173,586](https://basescan.org/block/72173586), the effective WETH price for 10,000 USDC was **0.60956% higher** than for 10 USDC in the selected pool. In the historical sample, divide `quotes[3].priceChangeVs10Bps` by 100 to convert 60.956 basis points to percent. A live request will use a different block.

| Input USDC | Effective price change vs. 10 USDC | Independent reverse quote in USDC |
| ---: | ---: | ---: |
| 10 | 0.00000% | 9.997907 |
| 100 | +0.00417% | 99.970722 |
| 1,000 | +0.04592% | 998.895139 |
| 10,000 | +0.60956% | 9,880.090029 |

The [sample JSON](https://tokenlens-ai.igor-3d2.workers.dev/samples/report.json) records each reverse quote against unchanged reserves. These historical simulations do not execute swaps.

Run the free WETH coverage check and inspect the three offers with Node.js 22 or newer. The example requires no dependencies and never signs a payment.

```sh
git clone https://github.com/Collab-Homes/tokenlens-ai-mcp.git
cd tokenlens-ai-mcp
node examples/quote.mjs --sepolia
node examples/quote.mjs
```

| MCP tool | Contents | Base USDC | Sepolia test USDC | Free sample |
| --- | --- | ---: | ---: | --- |
| `tokenlens_liquidity` | Four sizes, reverse quotes and price changes | 0.01 | 0.002 | [JSON](https://tokenlens-ai.igor-3d2.workers.dev/samples/liquidity.json) |
| `tokenlens_verdict` | AI ranking of size sensitivity, quote gaps and pool coverage | 0.02 | 0.003 | [JSON](https://tokenlens-ai.igor-3d2.workers.dev/samples/verdict.json) |
| `tokenlens_report` | Both analyses, fee tiers and block references | 0.05 | 0.004 | [JSON](https://tokenlens-ai.igor-3d2.workers.dev/samples/report.json) |

Each price covers one report. Samples are separate historical observations. Both environments analyze Base mainnet markets. Only the payment network changes.

## Connect an MCP client

Search for `io.github.Collab-Homes/tokenlens-ai` in the [MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=TokenLens). Add the [VS Code configuration](mcp.json) to your workspace's `.vscode/mcp.json` or configure a remote **Streamable HTTP** server using one of these endpoints.

| Environment | URL | Payment network |
| --- | --- | --- |
| Test | `https://tokenlens-ai-sepolia.igor-3d2.workers.dev/mcp` | `eip155:84532` |
| Production | `https://tokenlens-ai.igor-3d2.workers.dev/mcp` | `eip155:8453` |

Use a server-side client. The endpoint accepts POST requests and rejects cross-origin browser calls. Call `tools/list` for the input schemas. The liquidity tools each take a single Base ERC-20 contract address. For example, request an unsigned quote with these `tools/call` parameters.

```json
{
  "name": "tokenlens_liquidity",
  "arguments": { "token": "0x4200000000000000000000000000000000000006" }
}
```

For paid tools, an unsigned call returns `isError: true` with an x402 v2 offer in `structuredContent` when coverage is available. The [example client](examples/quote.mjs) checks the tool, resource URL, scheme, network, USDC contract and amount, then stops. A standard MCP client can inspect prices. Paid delivery requires an x402-capable client.

## Use HTTP directly

Use plain curl in a POSIX shell. Both reports cost **0.01 USDC each on Base**. The commands below only inspect coverage and prices.

### Extract a public release note

Skip identical HTML snapshots locally. Send public HTML itself as JSON. TokenLens cannot fetch an arbitrary URL. Never include cookies, secrets or personal information.

```sh
curl -q -i -H 'Content-Type: application/json' --data-raw '{"html":"<h1>Release 2</h1><a href=\"https://example.org/docs\">Docs</a>"}' 'https://tokenlens-ai.igor-3d2.workers.dev/v1/extract'
```

An empty POST or bare GET can also return HTTP 402. If you see `quoteOnly: true`, discard that preview and request a fresh price with a nonempty POST like the one above. Never sign a preview. After an approved purchase, [compare saved reports](#compare-page-changes) for the same document.

### Check liquidity for a Base token

**Prepare both URLs offline** with one Base token contract. Replace the WETH address below with your token. A symbol such as WETH, the zero address, USDC or extra query parameters will fail validation.

```sh
node examples/liquidity-refresh.mjs --plan 0x4200000000000000000000000000000000000006
```

This command checks the address format and prints URLs without contacting a server. It cannot confirm the network or whether the address is a contract. Verify both independently. Request `coverageUrl` first. Use `quoteUrlIfCovered` only when coverage is true for that token and the block is newer than your saved baseline, if any. Review the new quote before authorizing a payment. [Compare the two saved reports locally](#liquidity-alerts).

First check WETH coverage for free. For another token, substitute the same Base contract address in both commands.

```sh
curl -q -sS 'https://tokenlens-ai.igor-3d2.workers.dev/v1/coverage?token=0x4200000000000000000000000000000000000006'
```

Continue only if the response reports `covered: true` for your token. Skip a refresh when the coverage block has not advanced since your last report.

```sh
curl -q -i 'https://tokenlens-ai.igor-3d2.workers.dev/v1/liquidity?token=0x4200000000000000000000000000000000000006'
```

HTTP 404 on the report indicates insufficient coverage for a valid token. On 429 or 503, treat coverage as unknown and stop. [Compare price impact between blocks](#liquidity-alerts) and review any fee tier change separately.

For either report, expect HTTP 402 with a `PAYMENT-REQUIRED` header. Check the exact URL, Base network (`eip155:8453`), native USDC, recipient and amount (`10000` atomic units). Stop on a mismatch or wallet warning. For delivery, use the [single-purchase example](#authorize-one-direct-purchase) with explicit approval and the same input.

## Payment controls

> **Wallet safety** — A security warning was reported for the checkout domain. Review is pending. If your wallet warns you, stop. Never disable protection, approve unlimited spending or share a recovery phrase or private key. Offline examples and price checks require no wallet.

1. Before payment, verify the exact resource, USDC contract, network, recipient and amount against an independently approved policy. Require explicit approval and cap the cost to one request.
2. An x402 client can send the signed authorization in `_meta["x402/payment"]` on the same tool call or in the HTTP `PAYMENT-SIGNATURE` header. Coinbase CDP facilitates settlement.
3. Check the report and the receipt in `_meta["x402/payment-response"]` or `PAYMENT-RESPONSE`. On an uncertain result or HTTP 409, [check settlement](#investigate-an-interrupted-x402-purchase) and confirm delivery status first. For a confirmed paid order with missing delivery, the service supports recovery with the identical request and original authorization within 24 hours. Never sign a second payment for recovery.

## What the report measures

TokenLens compares direct USDC pools at 0.01%, 0.05%, 0.30% and 1% fees. It picks the best quoted output at 100 USDC and keeps that tier fixed at 10, 100, 1,000 and 10,000 USDC. Reverse quotes use unchanged pool state. The two-quote gap therefore differs from the cost of executing consecutive trades.

AI ranks measured observations. The service renders figures from the quotes. Gas, token taxes, other exchanges and multi-hop routes are outside the analysis. These reports cannot establish fraud risk, sellability, future prices or guaranteed execution.

This repository contains the remote server manifest, client configuration and integration examples. The hosted service runs separately.

## Test the integration

Use Node.js 22 or later. The [offline tests](tests/distribution.test.js) check the registry manifest, MCP configuration and Postman requests alongside the purchase examples. They require no dependencies or secrets.

```sh
node --test examples/*.test.mjs tests/distribution.test.js
```

The optional [Base Sepolia contract test](tests/mcp.test.js) calls all 25 tools once. It checks free coverage and compares each unsigned x402 offer with the test catalog, including the resource, USDC contract, recipient, amount and network. It does not verify paid delivery. Run it manually when validating a change.

```sh
TOKENLENS_SEPOLIA=1 node --test tests/mcp.test.js
```

On PowerShell, set `$env:TOKENLENS_SEPOLIA='1'` before running `node --test tests/mcp.test.js`.
