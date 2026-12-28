import test from 'node:test'
import assert from 'node:assert/strict'
import { lookup } from './agent402.mjs'

const origin = 'https://tokenlens-ai.igor-3d2.workers.dev'
const catalog = { network: 'eip155:8453', products: ['extract', 'liquidity'].map(name => ({ path: '/v1/' + name, price: '0.01' })) }
const stub = (seller, search, direct = catalog) => async input => {
  const url = new URL(input)
  if (url.href === origin + '/products.json') return Response.json(direct)
  if (url.origin === 'https://agent402.tools' && url.pathname === '/api/index') return seller
  if (url.origin === 'https://agent402.tools' && url.pathname === '/api/route') return search
  throw Error('Unexpected URL')
}

test('missing seller preserves direct price and independent search evidence', async () => {
  const result = await lookup('extract', stub(new Response(null, { status: 404 }), Response.json({ results: [] })))
  assert.equal(result.sellerIndex, 'unavailable: HTTP 404')
  assert.equal(result.directUSDC, '0.01')
  assert.equal(result.resultsChecked, 0)
  assert.equal(result.callableNow, null)
  assert.equal(result.viaRouterPrice, null)
})

test('failed search leaves seller evidence intact and count unknown', async () => {
  const tool = { paid: true, route: '/v1/liquidity', executeViaCallableNow: true, executeViaLane: 'unproven', executeVia: { price: '$0.05' } }
  const result = await lookup('liquidity', stub(Response.json({ origin, tools: [tool] }), new Response(null, { status: 503 })))
  assert.equal(result.resultsChecked, null)
  assert.equal(result.searchStatus, 'unavailable: HTTP 503')
  assert.equal(result.lane, 'unproven')
  assert.equal(result.viaRouterPrice, '$0.05')
  assert.equal(result.directUSDC, '0.01')
})

test('ignores a foreign index record and rejects a non-Base catalog', async () => {
  const foreign = () => Response.json({ origin: 'https://example.org', tools: [{ paid: true, route: '/v1/extract', executeViaCallableNow: true }] })
  const search = () => Response.json({ results: [{ url: origin + '/v1/extract' }] })
  const result = await lookup('extract', stub(foreign(), search()))
  assert.equal(result.callableNow, null)
  assert.equal(result.rankInResults, 1)
  await assert.rejects(lookup('extract', stub(foreign(), search(), { ...catalog, network: 'eip155:84532' })), /8453/)
})

test('a slow ranking lookup retries once without repeating the index or catalog', async () => {
  for (const recover of [true, false]) {
    const calls = []
    const result = await lookup('extract', async (input, options) => {
      const path = new URL(input).pathname
      calls.push(path)
      assert.equal(options.method ?? 'GET', 'GET')
      if (path === '/products.json') return Response.json(catalog)
      if (path === '/api/index') return Response.json({ origin, tools: [] })
      assert.equal(path, '/api/route')
      if (!recover || calls.filter(p => p === path).length === 1) throw new DOMException('slow', 'TimeoutError')
      return Response.json({ results: [{ url: origin + '/v1/extract' }] })
    })
    assert.deepEqual(calls.sort(), ['/api/index', '/api/route', '/api/route', '/products.json'])
    assert.equal(result.directUSDC, '0.01')
    assert.equal(result.rankInResults, recover ? 1 : null)
    assert.equal(result.searchStatus, recover ? 'ok' : 'unavailable: slow')
  }
})
