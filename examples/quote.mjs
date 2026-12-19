// Node.js 22+. Unsigned requests only. Never reads wallet data.
import assert from 'node:assert/strict'

const args = process.argv.slice(2)
if (args.length > 1 || (args.length && args[0] !== '--sepolia')) {
  throw new Error('Usage: node examples/quote.mjs [--sepolia]')
}
const test = args.includes('--sepolia')
const origin = test
  ? 'https://tokenlens-ai-sepolia.igor-3d2.workers.dev'
  : 'https://tokenlens-ai.igor-3d2.workers.dev'
const network = test ? 'eip155:84532' : 'eip155:8453'
const asset = test
  ? '0x036cbd53842c5426634e7929541ec2318f3dcf7e'
  : '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
const prices = test
  ? { liquidity: 2000, verdict: 3000, report: 4000 }
  : { liquidity: 10000, verdict: 20000, report: 50000 }
const token = '0x4200000000000000000000000000000000000006' // WETH on Base
const headers = {
  'content-type': 'application/json',
  accept: 'application/json, text/event-stream'
}

let id = 0
async function rpc(method, params = {}) {
  const request = { jsonrpc: '2.0', method, params }
  if (method !== 'notifications/initialized') request.id = ++id
  const response = await fetch(origin + '/mcp', {
    method: 'POST',
    headers,
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(30000),
    redirect: 'error'
  })
  if (!response.ok) throw new Error(method + ' returned HTTP ' + response.status)
  if (!request.id) return
  const message = await response.json()
  assert.equal(message.id, request.id)
  if (message.error) throw new Error(method + ' failed with code ' + message.error.code)
  return message.result
}

const server = await rpc('initialize', {
  protocolVersion: '2025-11-25',
  clientInfo: { name: 'tokenlens-quote', version: '1.1.0' },
  capabilities: {}
})
assert.equal(server.protocolVersion, '2025-11-25')
headers['mcp-protocol-version'] = server.protocolVersion
await rpc('notifications/initialized')
const { tools } = await rpc('tools/list')
const coverage = tools.find(tool => tool.name === 'tokenlens_coverage')
assert.equal(coverage?.annotations?.readOnlyHint, true)
const check = await rpc('tools/call', { name: coverage.name, arguments: { token } })
assert.ok(!check.isError && check.structuredContent, 'Coverage unavailable. Retry later.')
assert.equal(check.structuredContent.chainId, 8453)
assert.equal(check.structuredContent.token, token)
assert.equal(check._meta?.['x402/payment-response'], undefined)
assert.equal(check.structuredContent.covered, true, 'No complete snapshot. Skipping paid tools.')
console.log('Free WETH coverage confirmed at Base block', check.structuredContent.block)

for (const [key, units] of Object.entries(prices)) {
  const name = 'tokenlens_' + key
  assert.ok(tools.some(tool => tool.name === name), 'Missing tool ' + name)
  const result = await rpc('tools/call', { name, arguments: { token } })
  const quote = result.structuredContent
  assert.ok(result.isError && quote?.x402Version === 2, 'No x402 quote for ' + name)
  assert.equal(quote.resource.url, origin + '/v1/' + key + '?token=' + token)
  assert.equal(quote.accepts.length, 1)
  const offer = quote.accepts[0]
  assert.equal(offer.scheme, 'exact')
  assert.equal(offer.network, network)
  assert.equal(offer.asset.toLowerCase(), asset)
  assert.equal(offer.amount, String(units))
  console.log(name, network, units / 1e6, test ? 'test USDC' : 'USDC')
}
