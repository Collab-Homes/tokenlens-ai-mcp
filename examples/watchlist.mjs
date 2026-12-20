// Node.js 22+. Read-only preview. Sends public token addresses, never wallet data.
import assert from 'node:assert/strict'

const origin = 'https://tokenlens-ai.igor-3d2.workers.dev'
const usdc = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
const seller = '0xea3ba7d56e3b7e58b399c92f4b4521023ea60067'
const units = 20000
const defaults = [
  '0x4200000000000000000000000000000000000006', // WETH
  '0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf'  // cbBTC
]
const input = process.argv.slice(2)
const tokens = [...new Set((input.length ? input : defaults).map(t => t.toLowerCase()))]
for (const t of tokens) {
  assert(/^0x[0-9a-f]{40}$/.test(t) && !/^0x0+$/.test(t) && t !== usdc,
    'Supply Base ERC-20 addresses other than USDC or the zero address.')
}

const get = url => fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000) })
async function preview(token) {
  const check = await get(origin + '/v1/coverage?token=' + token)
  assert.equal(check.status, 200, 'Coverage HTTP ' + check.status)
  const coverage = await check.json()
  assert.equal(coverage.chainId, 8453)
  assert.equal(coverage.token.toLowerCase(), token)
  if (coverage.covered === false) return { token, status: 'skip', reason: coverage.reason }
  assert.equal(coverage.covered, true)
  const url = origin + '/v1/verdict?token=' + token
  const r = await get(url)
  await r.body?.cancel()
  assert.equal(r.status, 402, 'Quote HTTP ' + r.status)
  assert(!r.headers.has('payment-response'))
  const q = JSON.parse(Buffer.from(r.headers.get('payment-required'), 'base64'))
  assert.equal(q.x402Version, 2)
  assert.equal(q.resource.url, url)
  assert.equal(q.accepts.length, 1)
  const [offer] = q.accepts
  assert.equal(offer.network, 'eip155:8453')
  assert.equal(offer.scheme, 'exact')
  assert.equal(offer.asset.toLowerCase(), usdc)
  assert.equal(offer.payTo.toLowerCase(), seller)
  assert.equal(offer.amount, String(units))
  return { token, status: 'quoted', coverageBlock: coverage.block, url, priceUSDC: '0.02' }
}

const rows = []
for (const token of tokens) {
  try {
    rows.push(await preview(token))
  } catch (error) {
    rows.push({ token, status: 'unknown', reason: error.message })
    process.exitCode = 1
  }
}
const quoted = rows.filter(row => row.status === 'quoted').length
console.log(JSON.stringify({
  previewOnly: true, paidUSDC: '0.00', quotedSubtotalUSDC: (quoted * units / 1e6).toFixed(2), rows
}, null, 2))
