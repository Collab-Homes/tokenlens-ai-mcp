import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const json = file => JSON.parse(readFileSync(new URL('../' + file, import.meta.url), 'utf8'))
const live = 'https://tokenlens-ai.igor-3d2.workers.dev'
const sandbox = 'https://tokenlens-ai-sepolia.igor-3d2.workers.dev'
const weth = '0x4200000000000000000000000000000000000006'

test('MCP registry and client point to the same remote HTTPS server', () => {
  const manifest = json('server.json')
  const client = json('mcp.json')
  assert.equal(manifest.websiteUrl, live)
  assert.equal(manifest.repository.url, 'https://github.com/Collab-Homes/tokenlens-ai-mcp')
  assert.deepEqual(manifest.remotes, [{type: 'streamable-http', url: live + '/mcp'}])
  assert.deepEqual(client.servers['tokenlens-ai'], {type: 'http', url: live + '/mcp'})
})

test('Postman reads only public samples on Base and previews prices on Sepolia', () => {
  const collection = json('examples/TokenLens.postman_collection.json')
  assert.equal(collection.auth, undefined)
  assert.equal(collection.event, undefined)
  const expected = [
    ['GET', live + '/samples/extract.json'],
    ['GET', live + '/samples/liquidity.json'],
    ['GET', sandbox + '/v1/coverage?token=' + weth],
    ['POST', sandbox + '/v1/extract'],
    ['GET', sandbox + '/v1/liquidity?token=' + weth]
  ]
  assert.deepEqual(collection.item.map(({request}) => [request.method, request.url]), expected)
  for (const {event, request} of collection.item) {
    assert.equal(event, undefined)
    assert.deepEqual(request.auth, {type: 'noauth'})
    if (request.method === 'POST') {
      assert.deepEqual(request.header, [{key: 'Content-Type', value: 'application/json'}])
      const body = JSON.parse(request.body.raw)
      assert.deepEqual(Object.keys(body), ['html'])
      assert.match(body.html, /<h1>.+<\/h1>/)
      assert.ok(body.html.length <= 12000)
    } else {
      assert.deepEqual(request.header, [])
      assert.equal(request.body, undefined)
    }
  }
})
