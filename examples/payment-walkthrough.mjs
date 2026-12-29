// Offline rehearsal with fictional orders and a saved public example. No wallet, telemetry or network.
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { dailyReview } from './daily-receipts.mjs'

export async function rehearse() {
  const sample = JSON.parse(await readFile(new URL('./public-demo-orders.json', import.meta.url), 'utf8'))
  const first = { ...sample.orders[0], delivered: false }
  const one = dailyReview([first], [])
  const two = dailyReview([{ ...first, delivered: true }], one.observations)
  const three = dailyReview([{ ...first, orderId: 'demo-B' }], two.observations)
  return [one, two, three].map(({ checks: [check], quotes }, i) => ({
    step: i + 1,
    situation: ['Missing delivery', 'Original order now marked delivered', 'Different order claims the same transfer'][i],
    action: check.action,
    sameOrderSeenBefore: check.seenBefore === true,
    plannedLookups: quotes.length
  }))
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(JSON.stringify(await rehearse(), null, 2))
}
