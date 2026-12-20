// Node.js 22+. Read only the public catalogs. No wallet or API key required.
const origin = 'https://tokenlens-ai.igor-3d2.workers.dev'
const payee = '0xEA3BA7d56E3B7e58B399C92f4B4521023EA60067'
const usdc = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
const directory = new URL('https://api.cdp.coinbase.com/platform/v2/x402/discovery/merchant')
directory.searchParams.set('payTo', payee)
directory.searchParams.set('limit', '100')

async function read(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000) })
  if (!response.ok) throw Error(`HTTP ${response.status} for ${url}`)
  return response.json()
}

const { products } = await read(origin + '/products.json')
const matches = new Map()
for (let offset = 0; ; ) {
  directory.searchParams.set('offset', String(offset))
  const { resources, pagination } = await read(directory)
  if (pagination.offset !== offset || !Number.isInteger(pagination.total)) {
    throw Error('Unexpected Bazaar pagination')
  }
  for (const entry of resources) {
    const url = new URL(entry.resource)
    if (url.origin !== origin) continue
    const product = products.find(p => p.path === url.pathname)
    const method = entry.extensions?.bazaar?.info?.input?.method
    if (!product || method !== (product.method ?? 'GET')) continue
    const offer = entry.accepts.find(q =>
      q.scheme === 'exact' && q.network === 'eip155:8453' &&
      q.asset?.toLowerCase() === usdc && q.payTo?.toLowerCase() === payee.toLowerCase() &&
      q.amount === String(Number(product.price) * 1e6))
    if (!offer) continue
    const tool = product.tool ?? 'tokenlens_' + product.path.split('/').at(-1)
    matches.set(product.path, { method, path: product.path, tool, USDC: product.price })
  }
  offset += resources.length
  if (offset >= pagination.total) break
  if (!resources.length) throw Error('Incomplete Bazaar page')
}
console.table([...matches.values()])
for (const { path } of products) {
  if (!matches.has(path)) console.warn('No matching Bazaar offer for', path)
}
