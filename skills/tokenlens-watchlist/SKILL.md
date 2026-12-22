---
name: tokenlens-watchlist
description: Compare Base token liquidity and Uniswap v3 price impact across order sizes with TokenLens AI. Check free coverage, quote only eligible contracts and compare previously acquired reports. No payment or wallet connection.
---

# Review a Base watchlist

Use public Base ERC-20 addresses supplied by the user. Ask for addresses if given only symbols. Remove duplicates by lowercased address. Never send private holdings, credentials or trading instructions.

1. Call `tokenlens_coverage` once per address using `{"token":"0x…"}` on the remote MCP server at https://tokenlens-ai.igor-3d2.workers.dev/mcp. Skip uncovered tokens. Mark errors as unknown.
2. For a covered address, check the user's goal. Use `tokenlens_liquidity` for numeric quotes and price impact at four sizes, or `tokenlens_verdict` only if the user wants an AI assessment. Choose one. Request the price with the same token argument, no payment metadata and automatic payments disabled. Never sign or pay in this workflow.
3. Check the quoted network and price on Base. Liquidity costs 0.01 USDC per report, Verdict costs 0.02 USDC. Show a subtotal for eligible tokens. Stop on a wallet warning, unexpected price or mismatched terms. A price response contains no fresh report.
4. For saved reports, compare the same token, chain and protocol at distinct blocks. Flag a change of fee tier separately. On a Liquidity report, take the maximum absolute priceChangeVs10Bps across the four quotes and the maximum twoQuoteGapBps. On a Verdict, use assessment.maxAbsPriceChangeBps and assessment.maxTwoQuoteGapBps. Keep the block numbers and dates. [See a historical Liquidity response](https://tokenlens-ai.igor-3d2.workers.dev/samples/liquidity.json).

For two saved JSON responses, run [the local comparison](https://github.com/Collab-Homes/tokenlens-ai-mcp/blob/main/examples/compare.mjs) with `node examples/compare.mjs earlier.json later.json`. It reads both files locally. Running without arguments uses two historical WETH samples. Label these as a demo and never present them as fresh data.

The [historical WETH example](https://tokenlens-ai.igor-3d2.workers.dev/samples/verdict.json) shows the output format. AI prioritizes measured observations. Coverage and simulated quotes cannot prove token safety, sellability or future execution.
