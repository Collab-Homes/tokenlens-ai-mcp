// Group identical public documents before requesting any quotes. No network or payments.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { planRefresh } from './extract-refresh.mjs'

export function planBatch({ pages, limit }) {
  assert(Array.isArray(pages) && Number.isSafeInteger(limit) && limit >= 0, 'Set an explicit report limit')
  const ids = new Set()
  const groups = new Map()
  const unchanged = []
  for (const { id, previous, current } of pages) {
    assert(typeof id === 'string' && id.trim() && !ids.has(id), 'Give every page a unique ID')
    ids.add(id)
    const plan = planRefresh(previous, current)
    if (plan.action === 'skip') {
      unchanged.push(id)
      continue
    }
    if (!groups.has(plan.body)) groups.set(plan.body, { ids: [], plan })
    groups.get(plan.body).ids.push(id)
  }
  const unique = [...groups.values()]
  const requests = unique.slice(0, limit)
  const deferred = unique.slice(limit).flatMap(group => group.ids)
  const units = requests.reduce((n, group) => n + BigInt(group.plan.units), 0n)
  return { unchanged, deferred, plannedBaseUsdcUnits: String(units), requests }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const previous = '<h1>Release 1</h1>'
  const current = '<h1>Release 2</h1>'
  const example = { limit: 1, pages: [
    { id: 'docs', previous, current },
    { id: 'mirror', previous: '', current },
    { id: 'guide', previous, current: previous },
    { id: 'status', previous: '', current: '<p>Maintenance</p>' }
  ] }
  const [file, mode, selection, ...extra] = process.argv.slice(2)
  const select = mode === '--body' || mode === '--mcp'
  assert(!file?.startsWith('--') && !extra.length && (mode === undefined ||
    (select && typeof selection === 'string' && /^(0|[1-9][0-9]*)$/.test(selection))),
    'Usage: node examples/watch-pages.mjs [pages.json [--body INDEX | --mcp INDEX]]')
  const manifest = file ? JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, '')) : example
  const batch = planBatch(manifest)
  if (!select) {
    console.log(JSON.stringify(batch, null, 2))
  } else {
    const selected = batch.requests[Number(selection)]
    assert(selected, 'No planned request at this index. Check unchanged pages, duplicates and your limit.')
    const { body } = selected.plan
    process.stdout.write(mode === '--body' ? body :
      JSON.stringify({ name: 'tokenlens_extract', arguments: JSON.parse(body) }))
  }
}
