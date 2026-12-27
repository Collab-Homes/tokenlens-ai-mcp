import test from 'node:test'
import assert from 'node:assert/strict'
import { planRefresh, refresh, checkOffer } from './extract-refresh.mjs'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const html = '<h1>Release 2</h1>'

test('offline --body emits only the validated POST body and stops on unchanged or invalid input', t => {
  const dir = mkdtempSync(join(tmpdir(), 'tokenlens-body-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const previous = join(dir, 'before.html')
  const current = join(dir, 'after.html')
  const cli = fileURLToPath(new URL('./extract-refresh.mjs', import.meta.url))
  const run = (...args) => spawnSync(process.execPath, [cli, '--body', ...args], { encoding: 'utf8', timeout: 10000 })
  const next = '<h1>Versão "3"</h1>\n<p>Atualização</p>'
  writeFileSync(previous, html)
  writeFileSync(current, next)
  const first = run(current)
  assert.equal(first.status, 0)
  assert.equal(first.stdout, JSON.stringify({ html: next }))
  const result = run(previous, current)
  assert.equal(result.status, 0)
  assert.equal(result.stdout, planRefresh(html, next).body)
  const same = run(current, current)
  assert.equal(same.status, 2)
  assert.equal(same.stdout, '')
  assert.match(same.stderr, /identical_html/)
  writeFileSync(current, '')
  const empty = run(current)
  assert.equal(empty.status, 1)
  assert.equal(empty.stdout, '')
  writeFileSync(current, 'a'.repeat(12001))
  for (const args of [[], [current], [previous, current], [previous, previous, previous], ['--quote-sepolia', previous]]) {
    const invalid = run(...args)
    assert.equal(invalid.status, 1)
    assert.equal(invalid.stdout, '')
  }
})
const plan = planRefresh('', html)
const terms = { scheme: 'exact', extra: { name: 'USD Coin', version: '2' }, maxTimeoutSeconds: 300, network: plan.network, asset: plan.asset, payTo: plan.payTo, amount: plan.units }
const required = { x402Version: 2, resource: { url: plan.url }, accepts: [terms] }
const quote = () => Response.json(required, { status: 402, headers: {
  'payment-required': Buffer.from(JSON.stringify(required)).toString('base64')
} })

test('identical content stays local and oversized documents stop', async t => {
  const request = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected request') })
  assert.equal((await refresh(html, html)).action, 'skip')
  assert.throws(() => planRefresh('', 'a'.repeat(12001)))
  assert.throws(() => planRefresh('', '界'.repeat(9000)))
  assert.equal(request.mock.callCount(), 0)
})

test('reject unexpected payment terms before approval', () => {
  checkOffer(plan, required)
  for (const field of Object.keys(terms)) {
    assert.throws(() => checkOffer(plan, { ...required, accepts: [{ ...terms, [field]: 'invalid' }] }))
  }
  assert.throws(() => checkOffer(plan, { ...required, resource: { url: 'https://example.org' } }))
  assert.throws(() => checkOffer(plan, { ...required, accepts: [terms, terms] }))
})

test('a discovery preview with matching payment terms never reaches approval', async t => {
  const approve = t.mock.fn(() => false)
  const request = t.mock.method(globalThis, 'fetch', () => quote())
  for (const header of [true, false]) {
    const headers = quote().headers
    if (header) headers.set('x-tokenlens-quote-only', 'true')
    request.mock.mockImplementation(() => header
      ? new Response(null, { status: 402, headers })
      : Response.json({ quoteOnly: true }, { status: 402, headers }))
    await assert.rejects(refresh('', html, { client: {}, approve }), /Discovery preview/)
  }
  assert.equal(request.mock.callCount(), 2)
  assert.equal(approve.mock.callCount(), 0)
})

test('a declined or missing approval stops at the price', async t => {
  const request = t.mock.method(globalThis, 'fetch', quote)
  for (const approve of [undefined, () => false, () => 'yes']) {
    assert.equal((await refresh('', html, { client: {}, approve })).action, 'quoted')
  }
  assert.equal(request.mock.callCount(), 3)
})

test('simulated purchase requires a valid receipt and never retries an interrupted response', async t => {
  const report = { product: 'HTML to JSON', source: { provider: 'caller HTML' },
    result: { title: '', description: '', headings: ['Release 2'], text: 'Release 2', links: [], truncated: false } }
  const receipt = { success: true, network: plan.network, transaction: '0x' + '1'.repeat(64) }
  const client = {
    createPaymentPayload: async () => ({}),
    encodePaymentSignatureHeader: () => ({ 'payment-signature': 'simulation' }),
    getPaymentSettleResponse: () => receipt
  }
  let interrupted = false
  const request = t.mock.method(globalThis, 'fetch', (url, options) => {
    assert.equal(url, plan.url)
    assert.equal(options.body, plan.body)
    if (!options.headers['payment-signature']) return quote()
    if (interrupted) throw Error('lost response')
    return Response.json(report)
  })
  const run = () => refresh('', html, { client, approve: async review => review.html === html })
  assert.deepEqual(await run(), { action: 'delivered', receipt, report })
  receipt.success = false
  await assert.rejects(run(), /Outcome unclear/)
  interrupted = true
  await assert.rejects(run(), /Outcome unclear/)
  assert.equal(request.mock.callCount(), 6)
})
