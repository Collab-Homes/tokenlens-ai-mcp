// Fictional transactions for testing a restart. This script never contacts a network.
import { dailyReview } from './daily-receipts.mjs'

function syntheticOrder(digit) {
  const tx = '0x' + digit.repeat(64)
  const to = '0x' + 'b'.repeat(40)
  const units = '5000'
  const report = {
    source: { chainId: 8453, asset: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
      tx, block: Number(digit), finalizedThrough: 3 },
    status: 'finalized',
    transfers: [{ from: '0x' + 'a'.repeat(40), to, units, logIndex: 0 }]
  }
  return { orderId: 'synthetic-order', tx, to, units, report, delivered: false }
}

const dayOne = dailyReview([syntheticOrder('1')], [])
const saved = JSON.stringify(dayOne.observations)
const dayTwo = dailyReview([syntheticOrder('2')], JSON.parse(saved))
const recheck = dailyReview([syntheticOrder('1')], dayTwo.observations)

console.log(JSON.stringify({
  synthetic: true,
  afterTimeout: dayOne.checks[0].action,
  afterRestart: dayTwo.checks[0].action,
  originalOnRecheck: recheck.checks[0].action,
  transferEvents: recheck.observations.length,
  plannedLookups: dayOne.quotes.length + dayTwo.quotes.length + recheck.quotes.length
}, null, 2))
