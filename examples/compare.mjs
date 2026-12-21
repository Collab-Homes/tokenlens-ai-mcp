// Node.js 22+. Compare saved JSON locally or use two historical public samples.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

export function parseReport({ product, source, assessment, quotes }) {
  if (product === 'Liquidity & Price Impact') {
    assert.deepEqual(quotes.map(q => q.usdcIn), [10, 100, 1000, 10000], 'Expected all four quote sizes')
    assert(quotes.every(q => Number.isFinite(q.priceChangeVs10Bps) && Number.isFinite(q.twoQuoteGapBps)))
    assert.equal(quotes[0].priceChangeVs10Bps, 0)
    assessment = {
      maxAbsPriceChangeBps: Math.max(...quotes.map(q => Math.abs(q.priceChangeVs10Bps))),
      maxTwoQuoteGapBps: Math.max(...quotes.map(q => q.twoQuoteGapBps))
    }
  } else {
    assert(['Token Verdict AI', 'Full Token Report'].includes(product), 'Use a liquidity, verdict or full report')
  }
  assert.equal(source.chainId, 8453, 'Expected Base mainnet')
  assert.equal(source.protocol, 'Uniswap v3')
  assert.equal(source.quoteAsset.toLowerCase(), '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913')
  assert(/^0x[0-9a-f]{40}$/i.test(source.token))
  assert(/^0x[0-9a-f]{64}$/i.test(source.blockHash))
  assert(Number.isSafeInteger(source.block) && source.block > 0)
  assert(Number.isFinite(Date.parse(source.asOf)))
  assert([100, 500, 3000, 10000].includes(source.feePpm))
  const { maxAbsPriceChangeBps, maxTwoQuoteGapBps } = assessment
  assert(Number.isFinite(maxAbsPriceChangeBps) && Number.isFinite(maxTwoQuoteGapBps))
  return {
    token: source.token.toLowerCase(), block: source.block, blockHash: source.blockHash.toLowerCase(),
    asOf: source.asOf, feePpm: source.feePpm, maxAbsPriceChangeBps, maxTwoQuoteGapBps
  }
}

export function compare(first, second) {
  const [before, after] = [first, second].map(parseReport).sort((a, b) => a.block - b.block)
  assert.equal(before.token, after.token, 'Choose reports for the same token')
  assert(before.block !== after.block && before.blockHash !== after.blockHash, 'Choose two distinct blocks')
  const feeTierChanged = before.feePpm !== after.feePpm
  const delta = key => Number((after[key] - before[key]).toFixed(3))
  return {
    before, after, feeTierChanged,
    changeBps: {
      maxAbsPriceChange: delta('maxAbsPriceChangeBps'),
      maxTwoQuoteGap: delta('maxTwoQuoteGapBps')
    },
    ...(feeTierChanged && { caution: 'The selected pool changed. Differences may reflect pool selection.' })
  }
}

async function sample(key) {
  const r = await fetch('https://tokenlens-ai.igor-3d2.workers.dev/samples/' + key + '.json', {
    redirect: 'error', signal: AbortSignal.timeout(15000)
  })
  assert.equal(r.status, 200, 'Sample unavailable')
  return r.json()
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const paths = process.argv.slice(2)
  assert(paths.length === 0 || paths.length === 2, 'Usage: node examples/compare.mjs [first.json second.json]')
  const historicalDemo = paths.length === 0
  const reports = historicalDemo
    ? await Promise.all(['verdict', 'report'].map(sample))
    : await Promise.all(paths.map(async file => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''))))
  console.log(JSON.stringify({ historicalDemo, ...compare(...reports) }, null, 2))
}
