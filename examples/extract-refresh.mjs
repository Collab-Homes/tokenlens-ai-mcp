// Node 22+. No wallet lookup or automatic payment. Supply public HTML only.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { changes } from './page-changes.mjs'

export function planRefresh(previous, current, { sepolia = false } = {}) {
  assert.equal(typeof previous, 'string')
  assert.equal(typeof current, 'string')
  if (previous === current) return { action: 'skip', reason: 'identical_html' }
  const body = JSON.stringify({ html: current })
  assert(current.trim() && current.length <= 12000 && Buffer.byteLength(body) <= 24576,
    'Use a smaller public HTML snapshot. Do not silently truncate input.')
  return {
    action: 'quote',
    url: sepolia ? 'https://tokenlens-ai-sepolia.igor-3d2.workers.dev/v1/extract'
      : 'https://tokenlens-ai.igor-3d2.workers.dev/v1/extract',
    network: sepolia ? 'eip155:84532' : 'eip155:8453',
    units: sepolia ? '1000' : '10000',
    asset: sepolia ? '0x036cbd53842c5426634e7929541ec2318f3dcf7e' : '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
    payTo: '0xea3ba7d56e3b7e58b399c92f4b4521023ea60067',
    body
  }
}

export function checkOffer(plan, required) {
  assert.equal(plan.action, 'quote')
  assert.equal(required.x402Version, 2)
  assert.equal(required.resource.url, plan.url)
  assert.equal(required.accepts.length, 1)
  const [a] = required.accepts
  assert.equal(a.scheme, 'exact')
  assert.equal(a.network, plan.network)
  assert.equal(a.amount, plan.units)
  assert.equal(a.asset.toLowerCase(), plan.asset)
  assert.equal(a.payTo.toLowerCase(), plan.payTo)
}

// The caller supplies a configured @x402/core x402HTTPClient and its own approval UI.
// A new call with an approved signature can move real funds. Never loop on failure.
export async function refresh(previous, current, { sepolia = false, client, approve } = {}) {
  const plan = planRefresh(previous, current, { sepolia })
  if (plan.action === 'skip') return plan
  const post = (headers = {}) => fetch(plan.url, {
    method: 'POST', redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(20000),
    headers: { 'content-type': 'application/json', ...headers }, body: plan.body
  })
  const response = await post()
  assert.equal(response.status, 402, 'No offer. Stop.')
  const required = JSON.parse(Buffer.from(response.headers.get('payment-required'), 'base64').toString())
  checkOffer(plan, required)
  const terms = { url: plan.url, network: plan.network, units: plan.units, payTo: plan.payTo, asset: plan.asset }
  if (!client || !approve || await approve({ ...terms, html: current }) !== true) {
    return { action: 'quoted', ...terms }
  }
  const payload = await client.createPaymentPayload(required)
  const signed = client.encodePaymentSignatureHeader(payload)
  try {
    const paid = await post(signed)
    assert.equal(paid.status, 200)
    const receipt = client.getPaymentSettleResponse(name => paid.headers.get(name))
    assert(receipt.success === true && receipt.network === plan.network && /^0x[a-f0-9]{64}$/i.test(receipt.transaction))
    const report = await paid.json()
    assert.equal(report.product, 'HTML to JSON')
    assert.equal(report.source.provider, 'caller HTML')
    changes(report, report)
    return { action: 'delivered', receipt, report }
  } catch {
    throw Error('Outcome unclear. Stop and reconcile the original payment before any retry.')
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2)
  const quote = args[0] === '--quote-sepolia'
  if (quote) args.shift()
  assert(!args.length || args.length === 2, 'Supply two public HTML files or omit both')
  const [a, b] = args.length ? await Promise.all(args.map(p => readFile(p, 'utf8'))) :
    ['<h1>Release 1</h1>', '<h1>Release 2</h1><a href="https://example.org/docs">Docs</a>']
  const plan = planRefresh(a, b, { sepolia: quote })
  const { body, ...summary } = plan
  console.log(quote ? await refresh(a, b, { sepolia: true }) : summary)
}
