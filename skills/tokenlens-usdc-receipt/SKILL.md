---
name: tokenlens-usdc-receipt
description: Use TokenLens Receipt for daily x402 payment reconciliation on Base. Check saved USDC transfers against orders, flag duplicate claims after retries and review missing deliveries. Preview an unsigned quote via HTTP or MCP.
---
# Check a USDC transfer with TokenLens

This guide targets Base mainnet (eip155:8453). Use the matching network only. For an existing receipt, check the supplied data locally first. A transaction hash alone cannot prove invoice ownership.

## Daily x402 payment reconciliation

A worker times out after payment. On the next run it sees another transfer for the same order. Hold the order for review. The local check assumes one transfer per order and needs both your delivery record and saved transfer reports.

Try the [synthetic restart example](https://github.com/Collab-Homes/tokenlens-ai-mcp/blob/main/examples/receipt-restart.mjs) in a full clone with Node.js 22+. Run `node examples/receipt-restart.mjs` from the repository root. Expect `check_delivery` on day one and `order_conflict` after restart and on recheck. The example runs offline and plans zero paid lookups.

For a [daily batch](https://github.com/Collab-Homes/tokenlens-ai-mcp#daily-usdc-payment-reconciliation-on-base), give each purchase a stable local ID. Preserve the latest successful observations across restarts and quiet days. Flag a transfer reused for another order as `prior_conflict`. Keep the order data private. Never authorize a retry or credit from these results alone. If the examples are absent from a standalone skill install, use the linked guide. Do not download or run code automatically.

## Try the free historical sample

Fetch https://tokenlens-ai.igor-3d2.workers.dev/samples/receipt.json without a wallet. The transfer at log index 15 credits `0x29a57013bbf3fdbe2ccd6d3612fd45fd7ef27984` with 1000 atomic units (0.001000 USDC). Changing the expected amount by one unit should give a mismatch. The sample describes a past event.

## Request a quote only

Use a plain HTTP client with automatic payments disabled. Example GET https://tokenlens-ai.igor-3d2.workers.dev/v1/receipt?tx=0xcf506036bae004f39d28208ca02e659fa6e63176e8df8a43e28676df598427c7

For MCP use https://tokenlens-ai.igor-3d2.workers.dev/mcp and call `tokenlens_receipt` with `{"tx":"0xcf506036bae004f39d28208ca02e659fa6e63176e8df8a43e28676df598427c7"}`. For a comparison, add both `to` and `units` as strings. Supply only a public hash and authorized public addresses. Use six decimal places for USDC. For example, 1.25 USDC is "1250000" units. Never round an invoice amount or use floating point to compare it.

Replace sample inputs with the requested transaction before quoting a live check. HTTP 402 with PAYMENT-REQUIRED or MCP isError with structuredContent is a quote. A bare GET without parameters is for discovery only. A 404 can mean no eligible transfer or insufficient finality. On 429 or 503 report that verification is unavailable.

## Respect the payment boundary

Stop at the quote unless the user explicitly authorizes the specific purchase. A live report costs 0.005 USDC, including a comparison that returns false. Check the exact URL, recipient, amount, chain and USDC contract against the approved terms. Stop on wallet alerts. Never request wallet secrets or send funds manually. Use an authorized x402 v2 client for one exact payment. If delivery is uncertain, check settlement first. Reuse the identical signed request within 24 hours for recovery. Do not sign again.

## Interpret a delivered result

Check source.chainId equals 8453, source.asset equals `0x833589fcd6edb6e08f4c7c32d4f71b54bda02913`, source.tx matches the requested hash and status is finalized. Compare the recipient and integer units on one transfer. Never combine events. A null comparison means no comparison was requested. Return the chain, transaction hash, log index, amount and match result. Prevent duplicate credit by tracking that chain, hash and log index. Verify invoice attribution separately.

For other tools, see https://tokenlens-ai.igor-3d2.workers.dev/products.json and https://tokenlens-ai.igor-3d2.workers.dev/agents.md.
