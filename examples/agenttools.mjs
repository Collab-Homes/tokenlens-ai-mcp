// Node 22+. No wallet access, signatures, payment retries or credentials.
import assert from 'node:assert/strict'

const args = process.argv.slice(2)
const test = args.includes('--sepolia')
const keys = args.filter(a => a !== '--sepolia')
const pick = keys[0] ?? 'receipt'
const base = test
  ? 'https://tokenlens-ai-sepolia.igor-3d2.workers.dev'
  : 'https://tokenlens-ai.igor-3d2.workers.dev'
const network = test ? 'eip155:84532' : 'eip155:8453'
const asset = test
  ? '0x036cbd53842c5426634e7929541ec2318f3dcf7e'
  : '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
const payee = '0xea3ba7d56e3b7e58b399c92f4b4521023ea60067'
const tx = test
  ? '0x9d418c2697abada04717d7b7f954b0ec38e36ae612af16767924042dec689f86'
  : '0xcf506036bae004f39d28208ca02e659fa6e63176e8df8a43e28676df598427c7'
const address = '0x4200000000000000000000000000000000000006'
const text = 'The warehouse tested a new schedule for four weeks. Average preparation time fell from 18 to 14 minutes. The team plans a second trial.'
const examples = {
  opportunity: { topic: 'web-scraping' },
  competitor: { domain: 'example.com', market: 'BR', terms: 'houses|apartments|land',
    rankings: 'example.org,example.com|example.org,example.net|example.com,example.net', previous: '1,2,0' },
  ping: {}, payment: {}, quote: {}, status: {}, time: {}, uuid: {}, random: {}, ip: {}, network: {},
  receipt: { tx }, transaction: { tx }, balance: { address }, gas: { gas: '21000' },
  address: { address }, convert: { amount: '1', asset: 'ETH', currency: 'BRL' },
  uptime: { service: 'coinbase-time' }, extract: { page: 'iana-domains' },
  markdown: { html: '<h1>Annual report</h1><p>Public example</p>' }, summary: { text }
}
if (keys.length > 1 || (pick !== 'all' && !Object.hasOwn(examples, pick))) {
  throw Error('Supply a tool name or all, optionally followed by --sepolia')
}
for (const [key, input] of Object.entries(examples)) {
  if (key !== pick && pick !== 'all') continue
  const post = ['extract', 'markdown', 'summary', 'competitor'].includes(key)
  const units = test ? 1000 : key === 'competitor' ? 30000 : ['summary', 'opportunity'].includes(key) ? 20000 : post ? 10000 : 5000
  const url = base + '/v1/' + key + (post || !Object.keys(input).length ? '' : '?' + new URLSearchParams(input))
  const r = await fetch(url, {
    method: post ? 'POST' : 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    ...(post ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) } : {})
  })
  assert.equal(r.status, 402, key + ' returned HTTP ' + r.status)
  assert(!r.headers.has('payment-response'))
  const quote = JSON.parse(Buffer.from(r.headers.get('payment-required'), 'base64'))
  assert.equal(quote.x402Version, 2)
  assert.equal(quote.resource.url, url)
  assert.equal(quote.accepts.length, 1)
  const offer = quote.accepts[0]
  assert.equal(offer.scheme, 'exact')
  assert.equal(offer.network, network)
  assert.equal(offer.asset.toLowerCase(), asset)
  assert.equal(offer.payTo.toLowerCase(), payee)
  assert.equal(offer.amount, String(units))
  console.log('tokenlens_' + key, network, units / 1e6, test ? 'test USDC' : 'USDC', 'quote only')
  await r.body?.cancel()
}
