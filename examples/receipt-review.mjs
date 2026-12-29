// Offline triage only. A saved report is not independent proof of payment or delivery.
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const asset = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
const address = s => typeof s === 'string' && /^0x[a-f0-9]{40}$/i.test(s) && !/^0x0{40}$/i.test(s)
const integer = n => Number.isSafeInteger(n) && n >= 0
const amount = n => typeof n === 'string' && /^[1-9][0-9]{0,77}$/.test(n)

function inspect({ tx, to, units, report, delivered, network, asset: expectedAsset }) {
  if ((network !== undefined && network !== 'eip155:8453') ||
      (expectedAsset !== undefined && (typeof expectedAsset !== 'string' || expectedAsset.toLowerCase() !== asset))) {
    return { action: 'invalid_expectation' }
  }
  if (typeof tx !== 'string' || !/^0x[a-f0-9]{64}$/i.test(tx) || !address(to) || !amount(units)) {
    return { action: 'invalid_expectation' }
  }
  if (report == null) return { action: 'missing_report' }
  const { source: s, transfers, status } = report
  if (status !== 'finalized' || s?.chainId !== 8453 || typeof s.asset !== 'string' ||
      s.asset.toLowerCase() !== asset || typeof s.tx !== 'string' || s.tx.toLowerCase() !== tx.toLowerCase() ||
      !integer(s.block) || !integer(s.finalizedThrough) || s.block > s.finalizedThrough ||
      !Array.isArray(transfers) || !transfers.length || transfers.length > 100) return { action: 'invalid_report' }

  const seen = new Set()
  const matches = []
  for (const t of transfers) {
    if (!integer(t?.logIndex) || seen.has(t.logIndex) || !address(t.from) || !address(t.to) ||
        t.from.toLowerCase() === t.to.toLowerCase() || !amount(t.units)) return { action: 'invalid_report' }
    seen.add(t.logIndex)
    if (t.to.toLowerCase() === to.toLowerCase() && t.units === units) matches.push(t.logIndex)
  }
  if (!matches.length) return { action: 'no_match' }
  if (matches.length > 1) return { action: 'ambiguous' }
  return { action: delivered === true ? 'match_reported_delivered' : 'check_delivery',
    eventKey: ['8453', tx.toLowerCase(), matches[0]].join(':') }
}

export function reviewBatch(rows) {
  if (!Array.isArray(rows)) throw Error('Supply an array of expectations and saved reports')
  const counts = new Map()
  const results = rows.map((row, index) => {
    const result = inspect(row ?? {})
    const key = result.eventKey
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1)
    return { index, ...result }
  })
  for (const r of results) if (counts.get(r.eventKey) > 1) r.action = 'duplicate_event'
  return results
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const tx = '0x' + '1'.repeat(64)
  const to = '0x' + '2'.repeat(40)
  const units = '5000'
  const report = { status: 'finalized', source: { chainId: 8453, asset, tx, block: 1, finalizedThrough: 2 },
    transfers: [{ logIndex: 7, from: '0x' + '3'.repeat(40), to, units }] }
  const example = [{ tx, to, units, report, delivered: false }, { tx, to, units: '10000', report }]
  const rows = process.argv[2] ? JSON.parse(await readFile(process.argv[2], 'utf8')) : example
  console.log(JSON.stringify(reviewBatch(rows), null, 2))
}
