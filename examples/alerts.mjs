import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { compare } from './compare.mjs'

export function evaluateAlert(first, second, threshold = 50) {
  assert(Number.isFinite(threshold) && threshold > 0, 'Use a positive threshold in bps')
  const { before, after, feeTierChanged, changeBps } = compare(first, second)
  const deltaBps = changeBps.maxAbsPriceChange
  return {
    blocks: [before.block, after.block], deltaBps, threshold,
    decision: feeTierChanged ? 'review_pool' : deltaBps >= threshold ? 'alert' : 'no_alert'
  }
}

export function coverageUrl(token, sepolia = false) {
  assert(typeof token === 'string' && /^0x[0-9a-f]{40}$/i.test(token) && !/^0x0{40}$/i.test(token) &&
    token.toLowerCase() !== '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', 'Use a Base token other than USDC')
  const host = sepolia ? 'tokenlens-ai-sepolia' : 'tokenlens-ai'
  return 'https://' + host + '.igor-3d2.workers.dev/v1/coverage?token=' + token.toLowerCase()
}

export async function coverage(token, sepolia = false) {
  const r = await fetch(coverageUrl(token, sepolia), {
    redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(20000)
  })
  assert.equal(r.status, 200, 'Coverage unknown')
  const data = await r.json()
  assert(data.chainId === 8453 && data.token.toLowerCase() === token.toLowerCase() &&
    typeof data.covered === 'boolean', 'Invalid coverage response')
  return data
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2)
  const read = async path => JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''))
  let result
  if (!args.length) {
    const samples = await read(new URL('./alert-samples.json', import.meta.url))
    result = [[1, 2], [0, 1], [2, 3]].map(([a, b]) => evaluateAlert(samples[a], samples[b]))
  } else if (args[0] === '--coverage') {
    assert(args.length === 2 || (args.length === 3 && args[2] === '--sepolia'))
    result = await coverage(args[1], args[2] === '--sepolia')
  } else {
    assert(args.length === 2 || args.length === 3, 'Expected two reports and optional threshold')
    result = evaluateAlert(await read(args[0]), await read(args[1]), Number(args[2] ?? 50))
  }
  console.log(JSON.stringify(result, null, 2))
}
