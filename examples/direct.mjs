// Direct x402 requests only. A configured client and explicit approval are both required to pay.
import assert from 'node:assert/strict'

export function termsFor(product, sepolia) {
  assert(['liquidity', 'extract'].includes(product))
  const host = sepolia ? 'tokenlens-ai-sepolia' : 'tokenlens-ai'
  return {
    action: 'quote',
    url: 'https://' + host + '.igor-3d2.workers.dev/v1/' + product,
    network: sepolia ? 'eip155:84532' : 'eip155:8453',
    units: sepolia ? (product === 'extract' ? '1000' : '2000') : '10000',
    asset: sepolia ? '0x036cbd53842c5426634e7929541ec2318f3dcf7e' : '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
    payTo: '0xea3ba7d56e3b7e58b399c92f4b4521023ea60067'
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
  assert.equal(a.extra?.name, plan.network === 'eip155:8453' ? 'USD Coin' : 'USDC')
  assert.equal(a.extra?.version, '2')
  assert.equal(a.maxTimeoutSeconds, 300)
}

// The caller supplies a configured @x402/core x402HTTPClient and its own approval UI.
// A new call with an approved signature can move real funds. Never loop on failure.
export async function requestOnce(plan, input, client, approve, validate) {
  const send = (headers = {}) => fetch(plan.url, {
    redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(20000),
    ...(plan.body ? { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: plan.body }
      : { method: 'GET', headers })
  })
  const response = await send()
  assert.equal(response.status, 402, 'No offer. Stop.')
  // Discovery previews can carry the same PAYMENT-REQUIRED terms as a report.
  const preview = 'Discovery preview only. Supply the complete input and request a new quote.'
  assert(!response.headers.has('x-tokenlens-quote-only'), preview)
  if (response.headers.get('content-type')?.includes('application/json')) {
    const details = await response.json()
    assert(!details.quoteOnly, preview)
  }
  const required = JSON.parse(Buffer.from(response.headers.get('payment-required'), 'base64').toString())
  checkOffer(plan, required)
  const terms = { url: plan.url, network: plan.network, units: plan.units, payTo: plan.payTo, asset: plan.asset }
  if (!client || !approve || await approve({ ...terms, ...input }) !== true) {
    return { action: 'quoted', ...terms }
  }
  const payload = await client.createPaymentPayload(required)
  const signed = client.encodePaymentSignatureHeader(payload)
  // Retain only reconciliation fields. Never include authorization headers or input.
  const evidence = { network: terms.network, asset: terms.asset, to: terms.payTo, units: terms.units }
  try {
    const paid = await send(signed)
    evidence.httpStatus = paid.status
    const receipt = client.getPaymentSettleResponse(name => paid.headers.get(name))
    assert(receipt.success === true && receipt.network === plan.network && typeof receipt.transaction === 'string' && /^0x[a-f0-9]{64}$/i.test(receipt.transaction))
    evidence.tx = receipt.transaction
    // A failed HTTP delivery can still carry a reported settlement. Keep the hash for review.
    assert.equal(paid.status, 200)
    const report = await paid.json()
    validate(report)
    return { action: 'delivered', receipt, report }
  } catch {
    const error = Error('Outcome unclear. Stop and reconcile the original payment before any retry.')
    error.evidence = evidence
    throw error
  }
}
