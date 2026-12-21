// Node.js 22+. Free public discovery only. This example never executes a route.
import assert from 'node:assert/strict'
const origin = 'https://tokenlens-ai.igor-3d2.workers.dev'
const task = process.argv[2] ?? 'extract'
const tasks = {
  extract: 'html to json',
  liquidity: 'token liquidity price impact Base'
}
assert(Object.hasOwn(tasks, task), 'Choose extract or liquidity')
const path = '/v1/' + task
async function read(url) {
  const r = await fetch(url, { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(15000) })
  assert.equal(r.status, 200, 'Public discovery unavailable')
  return r.json()
}
const router = new URL('https://agent402.tools/api/route')
router.search = new URLSearchParams({ q: tasks[task], include: 'external', top: '10' })
const [catalog, index, search] = await Promise.all([
  read(origin + '/products.json'),
  read('https://agent402.tools/api/index?seller=' + new URL(origin).hostname),
  read(router)
])
assert.equal(catalog.network, 'eip155:8453')
assert.equal(index.origin, origin)
const product = catalog.products.find(p => p.path === path)
assert(product && Number(product.price) > 0, 'Missing direct price')
const tool = index.tools.find(t => t.paid && t.route === path)
const at = search.results.findIndex(t => t.url === origin + path)
console.log(JSON.stringify({
  query: tasks[task], rankInResults: at < 0 ? null : at + 1,
  resultsChecked: search.results.length,
  directUrl: origin + path, method: task === 'extract' ? 'POST' : 'GET',
  sample: origin + '/samples/' + task + '.json',
  directUSDC: product.price, viaRouterPrice: tool?.executeVia?.price ?? null,
  callableNow: tool?.executeViaCallableNow ?? null, lane: tool?.executeViaLane ?? null,
  reason: tool?.routerDispatchReason ?? null
}, null, 2))
