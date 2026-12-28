// Node.js 22+. Free public discovery only. This example never executes a route.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const origin = 'https://tokenlens-ai.igor-3d2.workers.dev'
const tasks = {
  extract: 'html to json',
  liquidity: 'token liquidity price impact Base'
}

export async function lookup(task, request = fetch) {
  assert(Object.hasOwn(tasks, task), 'Choose extract or liquidity')
  const path = '/v1/' + task
  const router = new URL('https://agent402.tools/api/route')
  router.search = new URLSearchParams({ q: tasks[task], include: 'external', top: '10' })
  async function read(url) {
    const r = await request(url, { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(15000) })
    if (r.status !== 200) throw Error('HTTP ' + r.status)
    return r.json()
  }

  // An external index failure must never supply or override a direct price.
  const [catalog, index, search] = await Promise.all([
    read(origin + '/products.json'),
    read('https://agent402.tools/api/index?seller=' + new URL(origin).hostname)
      .then(data => {
        assert(data.origin === origin && Array.isArray(data.tools), 'Invalid seller record')
        const tool = data.tools.find(t => t.paid && t.route === path)
        return { status: tool ? 'listed' : 'route absent', tool }
      }).catch(e => ({ status: 'unavailable: ' + e.message })),
    read(router).catch(error => {
      // Only retry the free ranking lookup. Never replay a purchase.
      if (error.name !== 'TimeoutError') throw error
      return read(router)
    }).then(data => {
      assert(Array.isArray(data.results), 'Invalid search response')
      const at = data.results.findIndex(t => t.url === origin + path)
      return { status: 'ok', rank: at < 0 ? null : at + 1, count: data.results.length }
    }).catch(e => ({ status: 'unavailable: ' + e.message }))
  ])
  assert.equal(catalog.network, 'eip155:8453')
  const product = catalog.products.find(p => p.path === path)
  assert(product && Number.isFinite(Number(product.price)) && Number(product.price) > 0, 'Missing direct price')
  const { tool } = index
  return {
    query: tasks[task], sellerIndex: index.status, searchStatus: search.status,
    rankInResults: search.rank ?? null, resultsChecked: search.count ?? null,
    directUrl: origin + path, method: task === 'extract' ? 'POST' : 'GET',
    sample: origin + '/samples/' + task + '.json',
    directUSDC: product.price, viaRouterPrice: tool?.executeVia?.price ?? null,
    callableNow: tool?.executeViaCallableNow ?? null, lane: tool?.executeViaLane ?? null,
    reason: tool?.routerDispatchReason ?? null
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(await lookup(process.argv[2] ?? 'extract'), null, 2))
}
