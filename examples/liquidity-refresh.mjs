// No wallet lookup. Check coverage before quoting a direct Base liquidity report.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { coverage } from './alerts.mjs'
import { parseReport } from './compare.mjs'
import { requestOnce, termsFor } from './direct.mjs'

export async function refreshLiquidity(token, { sepolia = false, previous, client, approve } = {}) {
  const saved = previous && parseReport(previous)
  token = token.toLowerCase()
  if (saved) assert.equal(saved.token, token, 'Choose the same token')
  const check = await coverage(token, sepolia)
  if (!check.covered) return { action: 'skip', reason: 'uncovered' }
  assert(Number.isSafeInteger(check.block) && check.block > 0, 'Missing coverage block')
  if (saved && check.block <= saved.block) return { action: 'skip', reason: 'no_new_block' }
  const plan = termsFor('liquidity', sepolia)
  plan.url += '?token=' + token
  return requestOnce(plan, { token, coverageBlock: check.block }, client, approve, report => {
    assert.equal(report.product, 'Liquidity & Price Impact')
    const received = parseReport(report)
    assert.equal(received.token, token)
    if (saved) assert(received.block > saved.block)
  })
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2)
  assert(args.length === 1 && args[0] === '--quote-sepolia', 'Use --quote-sepolia for an unsigned WETH offer')
  console.log(await refreshLiquidity('0x4200000000000000000000000000000000000006', { sepolia: true }))
}
