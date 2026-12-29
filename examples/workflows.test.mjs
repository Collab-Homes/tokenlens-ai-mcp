import assert from 'node:assert/strict'
import test from 'node:test'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { reviewBatch } from './receipt-review.mjs'
import { planBatch } from './watch-pages.mjs'
import { planRefresh, refresh } from './extract-refresh.mjs'

const tx = '0x' + 'a'.repeat(64)
const to = '0x' + 'b'.repeat(40)
const units = '5000'
const transfer = { logIndex: 0, from: '0x' + 'c'.repeat(40), to, units }
const source = { chainId: 8453, tx, block: 5, finalizedThrough: 5, asset: planRefresh('', 'public').asset }
const report = { source, status: 'finalized', transfers: [transfer] }
const row = { tx, to, units, report }
const check = changes => reviewBatch([{ ...row, ...changes }])[0].action

test('a finalized match leaves delivery open and duplicate claims flag every claimant', () => {
  assert.equal(check({}), 'check_delivery')
  assert.equal(check({ delivered: 'true' }), 'check_delivery')
  assert.equal(check({ delivered: true }), 'match_reported_delivered')
  const results = reviewBatch([row, { ...row, tx: tx.toUpperCase(), delivered: true }])
  assert.deepEqual(results.map(r => r.action), ['duplicate_event', 'duplicate_event'])
  assert.equal(results[0].eventKey, '8453:' + tx + ':0')
})

test('never sum transfers or accept a wrong chain, asset, transaction or ambiguous event', () => {
  for (const bad of [{ chainId: 84532 }, { asset: to }, { tx: '0x' + 'e'.repeat(64) }, { finalizedThrough: 4 }]) {
    assert.equal(check({ report: { ...report, source: { ...source, ...bad } } }), 'invalid_report')
  }
  assert.equal(check({ network: 'eip155:84532' }), 'invalid_expectation')
  assert.equal(check({ asset: to }), 'invalid_expectation')
  assert.equal(check({ report: null }), 'missing_report')
  assert.equal(check({ units: 5000 }), 'invalid_expectation')
  assert.equal(check({ to: transfer.from }), 'no_match')
  const pair = { ...report, transfers: [transfer, { ...transfer, logIndex: 1 }] }
  assert.equal(check({ report: pair }), 'ambiguous')
  assert.equal(check({ report: pair, units: '10000' }), 'no_match')
  assert.equal(check({ report: { ...report, transfers: [transfer, transfer] } }), 'invalid_report')
})

test('an unreadable body keeps only reconciliation fields, with no repeat request', async t => {
  const html = '<h1>Public</h1>'
  const plan = planRefresh('', html)
  const { asset, network, payTo, units, url } = plan
  const required = { x402Version: 2, resource: { url }, accepts: [
    { scheme: 'exact', network, asset, payTo, amount: units, extra: { name: 'USD Coin', version: '2' }, maxTimeoutSeconds: 300 }
  ] }
  const client = {
    createPaymentPayload: async () => ({}),
    encodePaymentSignatureHeader: () => ({ 'payment-signature': 'never-log-this' }),
    getPaymentSettleResponse: () => ({ success: true, network, transaction: tx })
  }
  const calls = t.mock.method(globalThis, 'fetch', (_, init) => init.headers['payment-signature']
    ? new Response('{')
    : Response.json(required, { status: 402, headers: { 'payment-required': Buffer.from(JSON.stringify(required)).toString('base64') } }))
  await assert.rejects(refresh('', html, { client, approve: () => true }), err => {
    assert.deepEqual(err.evidence, { network, asset, to: payTo, units, httpStatus: 200, tx })
    assert.equal(JSON.stringify(err).includes('never-log-this'), false)
    return true
  })
  assert.equal(calls.mock.callCount(), 2)
})

test('plan one report per distinct changed document and honor a zero budget', () => {
  const pages = ['A', 'A', 'B', 'C'].map((current, i) => ({ id: String(i), current, previous: 'C' }))
  const batch = planBatch({ pages, limit: 1 })
  assert.deepEqual(batch.unchanged, ['3'])
  assert.deepEqual(batch.deferred, ['2'])
  assert.deepEqual(batch.requests[0].ids, ['0', '1'])
  assert.equal(batch.plannedBaseUsdcUnits, '10000')
  assert.equal(planBatch({ pages, limit: 0 }).plannedBaseUsdcUnits, '0')
  assert.throws(() => planBatch({ pages }))
  assert.throws(() => planBatch({ pages: [pages[0], pages[0]], limit: 1 }))
  assert.throws(() => planBatch({ pages: [{ id: 'x', previous: '', current: 'a'.repeat(12001) }], limit: 1 }))
})

test('Sepolia CLI accepts the two input snapshots and stops locally when identical', () => {
  const cli = fileURLToPath(new URL('./extract-refresh.mjs', import.meta.url))
  const run = spawnSync(process.execPath, [cli, '--quote-sepolia', cli, cli], { timeout: 10000, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  assert.match(run.stdout, /identical_html/)
})
