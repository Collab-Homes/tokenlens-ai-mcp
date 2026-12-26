import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { evaluateAlert } from './alerts.mjs'
import { parseReport } from './compare.mjs'
import { planLiquidity, refreshLiquidity } from './liquidity-refresh.mjs'

const [report, same, later, other] = JSON.parse(await readFile(new URL('alert-samples.json', import.meta.url)))
const { token, block } = report.source
const url = 'https://tokenlens-ai.igor-3d2.workers.dev/v1/liquidity?token=' + token
const terms = { scheme: 'exact', extra: { name: 'USD Coin', version: '2' }, maxTimeoutSeconds: 300, network: 'eip155:8453', amount: '10000',
  asset: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', payTo: '0xea3ba7d56e3b7e58b399c92f4b4521023ea60067' }
const offer = { x402Version: 2, resource: { url }, accepts: [terms] }
const coverage = covered => Response.json({ chainId: 8453, token, covered, block })
const quote = body => new Response(null, { status: 402, headers: {
  'payment-required': Buffer.from(JSON.stringify(body)).toString('base64')
} })

test('four quotes match historical assessment and trigger local pool review', () => {
  assert.equal(parseReport(report).maxTwoQuoteGapBps, same.assessment.maxTwoQuoteGapBps)
  assert.equal(evaluateAlert(report, same).deltaBps, 0)
  assert.equal(evaluateAlert(report, later).decision, 'alert')
  assert.equal(evaluateAlert(report, other).decision, 'review_pool')
  assert.throws(() => parseReport({ ...report, quotes: report.quotes.slice(1) }))
  assert.throws(() => parseReport({ ...report, quotes: report.quotes.map(q => ({ ...q, twoQuoteGapBps: null })) }))
})

test('no billable call on unavailable coverage or stale block', async t => {
  let covered = false
  const request = t.mock.method(globalThis, 'fetch', u => {
    assert.equal(u, url.replace('/liquidity', '/coverage'))
    return coverage(covered)
  })
  assert.equal((await refreshLiquidity(token)).reason, 'uncovered')
  covered = true
  assert.equal((await refreshLiquidity(token, { previous: report })).reason, 'no_new_block')
  assert.equal(request.mock.callCount(), 2)
})

test('unsigned by default and changed price rejected before approval', async t => {
  let body = offer
  t.mock.method(globalThis, 'fetch', u => u === url ? quote(body) : coverage(true))
  assert.equal((await refreshLiquidity(token)).action, 'quoted')
  body = { ...offer, accepts: [{ ...terms, amount: '20000' }] }
  let approvals = 0
  await assert.rejects(refreshLiquidity(token, { client: {}, approve: () => ++approvals }))
  assert.equal(approvals, 0)
})

test('simulated delivery checks the token and never retries after payment', async t => {
  let paid = 0, response = report
  t.mock.method(globalThis, 'fetch', (u, o) => {
    if (u !== url) return coverage(true)
    assert.equal(o.method, 'GET')
    if (!o.headers['payment-signature']) return quote(offer)
    paid++
    return Response.json(response)
  })
  const client = {
    createPaymentPayload: async () => ({}),
    encodePaymentSignatureHeader: () => ({ 'payment-signature': 'simulation' }),
    getPaymentSettleResponse: () => ({ success: true, network: terms.network, transaction: '0x' + '1'.repeat(64) })
  }
  const run = () => refreshLiquidity(token, { client, approve: review => review.token === token && review.units === '10000' })
  assert.equal((await run()).action, 'delivered')
  response = { ...report, source: { ...report.source, token: '0x' + 'a'.repeat(40) } }
  await assert.rejects(run(), /Outcome unclear/)
  assert.equal(paid, 2)
})

test('offline plan uses one Base contract for coverage and the conditional quote', t => {
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected request'))
  const contract = '0xcBb7C0000ab88B473b1f5aFD9ef808440eed33bf'
  const { coverageUrl, plan } = planLiquidity(contract)
  assert.equal(plan.url, url.replace(token, contract.toLowerCase()))
  assert.equal(coverageUrl, plan.url.replace('/liquidity', '/coverage'))
  assert.equal(plan.network, 'eip155:8453')
  assert.equal(network.mock.callCount(), 0)
})

test('invalid input stops before coverage or approval', async t => {
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected request'))
  for (const value of ['WETH', '', '0x' + '0'.repeat(40), terms.asset, token + '&token=' + token, [token]]) {
    assert.throws(() => planLiquidity(value), /Use a Base token/)
    await assert.rejects(refreshLiquidity(value), /Use a Base token/)
  }
  assert.equal(network.mock.callCount(), 0)
})
