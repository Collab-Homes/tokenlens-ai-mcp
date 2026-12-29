import assert from 'node:assert/strict'
import test from 'node:test'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { dailyReview } from './daily-receipts.mjs'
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

test('daily checks remember conflicts across quiet days without treating the same order as a new sale', () => {
  const a = { ...row, orderId: 'private-A' }
  const first = dailyReview([a], [])
  const missing = dailyReview([{ ...a, report: null }], first.observations, 1)
  assert.equal(missing.checks[0].action, 'inspect_saved_report')
  assert.equal(missing.quotes.length, 0)
  const gap = dailyReview([], first.observations)
  const same = dailyReview([{ ...a, delivered: true }], gap.observations)
  assert.equal(same.checks[0].seenBefore, true)
  assert.equal(same.checks[0].action, 'match_reported_delivered')
  assert.deepEqual(same.observations, first.observations)
  const claim = dailyReview([{ ...a, orderId: 'private-B', tx: tx.toUpperCase() }], same.observations)
  assert.equal(claim.checks[0].action, 'prior_conflict')
  assert.equal(dailyReview([a], claim.observations).checks[0].action, 'prior_conflict')
  const other = { ...report, transfers: [{ ...transfer, logIndex: 1 }] }
  assert.equal(dailyReview([{ ...a, orderId: 'C', report: other }], claim.observations).checks[0].action, 'check_delivery')
})

test('two transfer events on one order stay disputed across daily reviews', () => {
  const first = { ...row, orderId: 'A', delivered: true }
  const original = dailyReview([first], [])
  const nextTx = '0x' + 'd'.repeat(64)
  const another = { ...first, tx: nextTx, report: { ...report, source: { ...source, tx: nextTx } } }
  const newer = dailyReview([another], original.observations)
  assert.equal(newer.checks[0].action, 'order_conflict')
  assert.equal(newer.observations.length, 2)
  for (const input of [first, another]) {
    const replay = dailyReview([input], dailyReview([], newer.observations).observations)
    assert.equal(replay.checks[0].action, 'order_conflict')
    assert.deepEqual(replay.observations, newer.observations)
    assert.deepEqual(replay.quotes, [])
  }
  const otherLog = { ...first, report: { ...report, transfers: [{ ...transfer, logIndex: 1 }] } }
  assert.equal(dailyReview([otherLog], original.observations).checks[0].action, 'order_conflict')
  assert.equal(dailyReview([{ ...another, orderId: 'B' }], original.observations).checks[0].action, 'match_reported_delivered')
  const missing = dailyReview([{ ...another, report: null }], original.observations, 1)
  assert.equal(missing.checks[0].action, 'inspect_order_history')
  assert.deepEqual(missing.quotes, [])
  assert.deepEqual(missing.observations, original.observations)
})

test('daily checks never fetch or include merchant fields in lookup URLs', t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected fetch') })
  const a = { ...row, orderId: 'private-A', report: null }
  const b = { ...a, orderId: 'private-B', units: '10000', tx: tx.toUpperCase() }
  const c = { ...a, orderId: 'private-C', tx: '0x' + '4'.repeat(64) }
  const batch = dailyReview([a, b, c], [], 1)
  assert.equal(batch.estimatedLookupUnits, '5000')
  assert.equal(batch.deferredTransactions, 1)
  assert.deepEqual(batch.quotes, [{ indexes: [0, 1], method: 'GET',
    url: 'https://tokenlens-ai.igor-3d2.workers.dev/v1/receipt?tx=' + tx }])
  const saved = dailyReview([{ ...a, report }, b, c], [])
  assert.equal(saved.checks[1].action, 'inspect_saved_report')
  assert.equal(saved.quotes.length, 0)
  assert.equal(saved.deferredTransactions, 1)
  assert.equal(fetch.mock.callCount(), 0)
})

test('invalid history, order IDs and limits stop the run, unsupported expectations never get quotes', () => {
  const a = { ...row, orderId: 'A' }
  for (const invalid of [undefined, null, [{}], [{ orderId: 'A', eventKey: '84532:' + tx + ':1' }]]) {
    assert.throws(() => dailyReview([a], invalid))
  }
  assert.throws(() => dailyReview([a, a], []))
  assert.throws(() => dailyReview([row], []))
  assert.throws(() => dailyReview([a], [], -1))
  assert.equal(dailyReview([{ ...a, units: '1'.repeat(79), report: null }], [], 1).quotes.length, 0)
  assert.equal(check({ report: { ...report, transfers: [] } }), 'invalid_report')
})

test('offline daily CLI accepts saved results, refuses missing history and keeps both inputs intact', t => {
  const folder = mkdtempSync(join(tmpdir(), 'tokenlens-review-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const cli = fileURLToPath(new URL('./daily-receipts.mjs', import.meta.url))
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 10000 })
  const demo = JSON.parse(run().stdout)
  assert.equal(demo.yesterday.checks[0].action, 'match_reported_delivered')
  assert.equal(demo.today.checks[0].action, 'prior_conflict')
  assert.equal(demo.today.quotes.length, 0)
  const orders = join(folder, 'orders.json')
  const previous = join(folder, 'previous.json')
  const save = id => writeFileSync(orders, JSON.stringify({ orders: [{ ...row, orderId: id }] }))
  save('A')
  assert.notEqual(run(orders).status, 0)
  const one = run(orders, '--first')
  assert.equal(one.status, 0, one.stderr)
  writeFileSync(previous, one.stdout)
  save('B')
  const two = run(orders, previous)
  assert.equal(two.status, 0, two.stderr)
  assert.equal(JSON.parse(two.stdout).checks[0].action, 'prior_conflict')
  assert.equal(readFileSync(previous, 'utf8'), one.stdout)
  assert.equal(JSON.parse(readFileSync(orders, 'utf8')).orders[0].orderId, 'B')
})

test('export exactly one planned Extract input without local IDs, stale HTML or deferred pages', t => {
  const folder = mkdtempSync(join(tmpdir(), 'tokenlens-batch-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const cli = fileURLToPath(new URL('./watch-pages.mjs', import.meta.url))
  const file = join(folder, 'pages.json')
  const run = (...args) => spawnSync(process.execPath, [cli, file, ...args], { encoding: 'utf8', timeout: 10000 })
  const html = '<h1>Versão "2"</h1>\n<p>A & B</p>'
  const pages = [html, html, 'old', 'later'].map((current, i) => ({ id: 'internal-' + i, previous: 'old', current }))
  const save = limit => writeFileSync(file, '\uFEFF' + JSON.stringify({ limit, pages }))
  save(1)
  const batch = JSON.parse(run().stdout)
  assert.deepEqual(batch.requests[0].ids, ['internal-0', 'internal-1'])
  const body = run('--body', '0')
  assert.equal(body.status, 0)
  assert.equal(body.stdout, JSON.stringify({ html }))
  assert.equal(body.stdout, batch.requests[0].plan.body)
  assert.deepEqual(JSON.parse(run('--mcp', '0').stdout), { name: 'tokenlens_extract', arguments: { html } })
  for (const args of [['--body', '1'], ['--mcp', '-1'], ['--body'], ['--invalid', '0']]) {
    const bad = run(...args)
    assert.notEqual(bad.status, 0)
    assert.equal(bad.stdout, '')
  }
  save(0)
  const limited = run('--mcp', '0')
  assert.notEqual(limited.status, 0)
  assert.equal(limited.stdout, '')
})

test('the no-wallet reconciliation walkthrough distinguishes delivery, repeat review and reuse', async t => {
  const requests = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected request') })
  const { rehearse } = await import('./payment-walkthrough.mjs')
  const review = await rehearse()
  assert.deepEqual(review.map(x => x.action), ['check_delivery', 'match_reported_delivered', 'prior_conflict'])
  assert.deepEqual(review.map(x => x.sameOrderSeenBefore), [false, true, false])
  assert(review.every(x => x.plannedLookups === 0))
  assert.equal(requests.mock.callCount(), 0)
})

test('an HTTP error cannot become delivery even when the server reports settlement', async t => {
  const html = '<h1>Public</h1>'
  const { asset, network, payTo, units, url } = planRefresh('', html)
  const required = { x402Version: 2, resource: { url }, accepts: [
    { scheme: 'exact', network, asset, payTo, amount: units, extra: { name: 'USD Coin', version: '2' }, maxTimeoutSeconds: 300 }
  ] }
  let settlement
  const client = {
    createPaymentPayload: async () => ({}),
    encodePaymentSignatureHeader: () => ({ 'payment-signature': 'simulation' }),
    getPaymentSettleResponse: header => JSON.parse(header('payment-response'))
  }
  const calls = t.mock.method(globalThis, 'fetch', (_, init) => init.headers['payment-signature']
    ? new Response('not delivered', { status: 502, headers: { 'payment-response': JSON.stringify(settlement) } })
    : Response.json(required, { status: 402, headers: { 'payment-required': Buffer.from(JSON.stringify(required)).toString('base64') } }))
  const receipt = { network, success: true, transaction: tx }
  for (settlement of [receipt, { ...receipt, network: 'eip155:84532' }, { ...receipt, success: false }, null]) {
    await assert.rejects(refresh('', html, { client, approve: () => true }), e => {
      assert.match(e.message, /Outcome unclear/)
      assert.equal(e.evidence.httpStatus, 502)
      assert.equal(e.evidence.tx, settlement === receipt ? tx : undefined)
      return true
    })
  }
  assert.equal(calls.mock.callCount(), 8)
})

test('offline restart example keeps both synthetic claims on hold', () => {
  const script = fileURLToPath(new URL('./receipt-restart.mjs', import.meta.url))
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(JSON.parse(result.stdout), {
    synthetic: true, afterTimeout: 'check_delivery', afterRestart: 'order_conflict',
    originalOnRecheck: 'order_conflict', transferEvents: 2, plannedLookups: 0
  })
})
