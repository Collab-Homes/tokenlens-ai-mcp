// Offline comparison of saved reports and prior observations. Never signs, pays or credits.
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { reviewBatch } from './receipt-review.mjs'

const orderId = value => typeof value === 'string' && value.trim() === value && value.length > 0
const event = /^8453:0x[a-f0-9]{64}:(0|[1-9][0-9]*)$/i

export function dailyReview(rows, prior, limit = 0) {
  if (!Array.isArray(prior)) throw Error('Supply previous observations or an explicit empty array on day one')
  if (!Number.isSafeInteger(limit) || limit < 0) throw Error('Use a nonnegative integer lookup limit')
  const history = new Map()
  const eventsByOrder = new Map()
  function remember(eventKey, id) {
    if (typeof eventKey !== 'string' || !event.test(eventKey) ||
        !Number.isSafeInteger(Number(eventKey.split(':')[2])) || !orderId(id)) {
      throw Error('Invalid previous observation. Check history before continuing.')
    }
    const key = eventKey.toLowerCase()
    if (!history.has(key)) history.set(key, new Set())
    history.get(key).add(id)
    if (!eventsByOrder.has(id)) eventsByOrder.set(id, new Set())
    eventsByOrder.get(id).add(key)
  }
  for (const entry of prior) remember(entry?.eventKey, entry?.orderId)

  const results = reviewBatch(rows)
  const ids = new Set()
  const saved = new Set([...history.keys()].map(key => key.split(':')[1]))
  for (const { index, action } of results) {
    const row = rows[index]
    if (!orderId(row?.orderId) || ids.has(row.orderId)) throw Error('Each order needs a unique, nonempty local ID')
    ids.add(row.orderId)
    if (action !== 'invalid_expectation' && row.report != null) saved.add(row.tx.toLowerCase())
  }

  const missing = new Map()
  const checks = results.map(({ index, action, eventKey }) => {
    const { orderId, tx } = rows[index]
    const check = { orderId, action }
    const previous = eventsByOrder.get(orderId)
    if (eventKey) {
      check.eventKey = eventKey
      const past = history.get(eventKey)
      if (past && (past.size > 1 || !past.has(orderId))) check.action = 'prior_conflict'
      else if (previous && (previous.size > 1 || !previous.has(eventKey))) check.action = 'order_conflict'
      else if (past) check.seenBefore = true
    }
    if (action === 'missing_report') {
      const hash = tx.toLowerCase()
      if (saved.has(hash)) check.action = 'inspect_saved_report'
      else if (previous) check.action = 'inspect_order_history'
      else {
        if (!missing.has(hash)) missing.set(hash, [])
        missing.get(hash).push(index)
      }
    }
    return check
  })
  for (const check of checks) if (check.eventKey) remember(check.eventKey, check.orderId)
  const observations = [...history].flatMap(([eventKey, values]) => [...values].map(orderId => ({ eventKey, orderId })))
  const quotes = [...missing].slice(0, limit).map(([tx, indexes]) => ({
    indexes, method: 'GET', url: 'https://tokenlens-ai.igor-3d2.workers.dev/v1/receipt?tx=' + tx
  }))
  return { checks, observations, quotes, deferredTransactions: missing.size - quotes.length,
    estimatedLookupUnits: String(BigInt(quotes.length) * 5000n) }
}

async function demo() {
  const data = await readFile(new URL('./public-demo-orders.json', import.meta.url), 'utf8')
  const { orders } = JSON.parse(data)
  const yesterday = dailyReview(orders, [])
  const today = dailyReview([{ ...orders[0], orderId: 'demo-B', delivered: false }], yesterday.observations)
  return { yesterday, today }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2)
  if (args.length !== 0 && args.length !== 2) throw Error('Use orders.json and either --first or a previous result file')
  const load = async file => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''))
  if (!args.length) console.log(JSON.stringify(await demo(), null, 2))
  else {
    const { orders, limit } = await load(args[0])
    const prior = args[1] === '--first' ? [] : (await load(args[1])).observations
    console.log(JSON.stringify(dailyReview(orders, prior, limit), null, 2))
  }
}
