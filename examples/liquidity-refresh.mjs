// No wallet lookup. Check coverage before quoting a direct Base liquidity report.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { coverage, coverageUrl } from './alerts.mjs'
import { parseReport } from './compare.mjs'
import { requestOnce, termsFor } from './direct.mjs'

export function planLiquidity(token, sepolia = false) {
  const check = coverageUrl(token, sepolia)
  const plan = termsFor('liquidity', sepolia)
  plan.url += '?token=' + token.toLowerCase()
  return { coverageUrl: check, plan }
}

export async function refreshLiquidity(token, { sepolia = false, previous, client, approve } = {}) {
  const { plan } = planLiquidity(token, sepolia)
  const saved = previous && parseReport(previous)
  token = token.toLowerCase()
  if (saved) assert.equal(saved.token, token, 'Choose the same token')
  const check = await coverage(token, sepolia)
  if (!check.covered) return { action: 'skip', reason: 'uncovered' }
  assert(Number.isSafeInteger(check.block) && check.block > 0, 'Missing coverage block')
  if (saved && check.block <= saved.block) return { action: 'skip', reason: 'no_new_block' }
  return requestOnce(plan, { token, coverageBlock: check.block }, client, approve, report => {
    assert.equal(report.product, 'Liquidity & Price Impact')
    const received = parseReport(report)
    assert.equal(received.token, token)
    if (saved) assert(received.block > saved.block)
  })
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2)
  if (args.length === 2 && args[0] === '--plan') {
    const { coverageUrl, plan } = planLiquidity(args[1])
    console.log(JSON.stringify({
      action: 'check_coverage_first', network: plan.network,
      coverageUrl, quoteUrlIfCovered: plan.url
    }, null, 2))
  } else {
    assert(args.length === 1 && args[0] === '--quote-sepolia', 'Use --plan TOKEN for offline URLs or --quote-sepolia for an unsigned WETH offer')
    console.log(await refreshLiquidity('0x4200000000000000000000000000000000000006', { sepolia: true }))
  }
}
