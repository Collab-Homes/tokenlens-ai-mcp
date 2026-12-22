import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

// Explicit opt-in. Only the test server is reachable, even if a catalog link changes.
const base = 'https://tokenlens-ai-sepolia.igor-3d2.workers.dev'
const chain = 'eip155:84532'
const usdc = '0x036cbd53842c5426634e7929541ec2318f3dcf7e'
const recipient = '0xea3ba7d56e3b7e58b399c92f4b4521023ea60067'
let id = 0

async function request(path, options) {
  const res = await fetch(base + path, { ...options, redirect: 'error', signal: AbortSignal.timeout(20000) })
  assert.equal(res.status, 200, path)
  return res.json()
}

async function rpc(method, params) {
  const msg = { jsonrpc: '2.0', id: ++id, method, params }
  const reply = await request('/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify(msg)
  })
  assert.equal(reply.id, msg.id)
  assert.equal(reply.jsonrpc, msg.jsonrpc)
  assert.equal(reply.error, undefined)
  return reply.result
}

test('Base Sepolia MCP contract', { skip: process.env.TOKENLENS_SEPOLIA !== '1' }, async t => {
  const catalog = await request('/products.json')
  assert.equal(catalog.network, chain)
  const { tools } = await rpc('tools/list', {})
  const entries = [...catalog.freeTools, ...catalog.products]
  const nameFor = item => 'tokenlens_' + item.path.slice('/v1/'.length)
  assert.deepEqual(tools.map(tool => tool.name).sort(), entries.map(nameFor).sort())
  assert.equal(new Set(tools.map(tool => tool.name)).size, 25)
  assert.deepEqual(catalog.freeTools.map(nameFor), ['tokenlens_coverage'])
  for (const item of entries) {
    const name = nameFor(item)
    await t.test(name, async () => {
      const tool = tools.find(tool => tool.name === name)
      const url = new URL(item.example)
      assert.equal(url.origin, base)
      assert.equal(url.pathname, item.path)
      assert.equal(tool.inputSchema.additionalProperties, false)
      const args = item.arguments ?? Object.fromEntries(url.searchParams)
      for (const key of tool.inputSchema.required) assert.ok(Object.hasOwn(args, key), key)
      const result = await rpc('tools/call', { name, arguments: args })
      assert.equal(result._meta?.['x402/payment-response'], undefined)
      const data = result.structuredContent
      assert.ok(data, result.content?.[0]?.text?.slice(0, 140))
      assert.deepEqual(JSON.parse(result.content[0].text), data)
      if (name === 'tokenlens_coverage') {
        assert.ok(!result.isError)
        assert.equal(data.chainId, 8453)
        assert.equal(typeof data.covered, 'boolean')
        assert.equal(data.accepts, undefined)
        return
      }
      assert.equal(result.isError, true)
      assert.equal(data.x402Version, 2)
      assert.equal(data.resource.url, item.example)
      assert.equal(data.accepts.length, 1)
      const [offer] = data.accepts
      assert.equal(offer.network, chain)
      assert.equal(offer.scheme, 'exact')
      assert.equal(offer.asset.toLowerCase(), usdc)
      assert.equal(offer.payTo.toLowerCase(), recipient)
      const units = Number(item.price) * 1e6
      assert.ok(Number.isSafeInteger(units) && units > 0)
      assert.equal(offer.amount, String(units))
      const input = data.extensions.bazaar.info.input
      assert.equal(input.method, item.method ?? 'GET')
      if (item.method === 'POST') assert.deepEqual(input.body, args)
    })
    await delay(1200)
  }
})
