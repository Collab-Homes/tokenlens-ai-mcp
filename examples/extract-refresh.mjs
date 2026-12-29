// Node 22+. No wallet lookup or automatic payment. Supply public HTML only.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { changes } from './page-changes.mjs'
import { termsFor, requestOnce } from './direct.mjs'
export { checkOffer } from './direct.mjs'

export function planRefresh(previous, current, { sepolia = false } = {}) {
  assert.equal(typeof previous, 'string')
  assert.equal(typeof current, 'string')
  if (previous === current) return { action: 'skip', reason: 'identical_html' }
  const body = JSON.stringify({ html: current })
  assert(current.trim() && current.length <= 12000 && Buffer.byteLength(body) <= 24576,
    'Use a smaller public HTML snapshot. Do not silently truncate input.')
  return { ...termsFor('extract', sepolia), body }
}

export async function refresh(previous, current, { sepolia = false, client, approve } = {}) {
  const plan = planRefresh(previous, current, { sepolia })
  if (plan.action === 'skip') return plan
  return requestOnce(plan, { html: current }, client, approve, report => {
    assert.equal(report.product, 'HTML to JSON')
    assert.equal(report.source.provider, 'caller HTML')
    changes(report, report)
  })
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2)
  const quote = args[0] === '--quote-sepolia'
  const bodyOnly = args[0] === '--body'
  if (quote || bodyOnly) args.shift()
  assert(!args.some(arg => arg.startsWith('--')), 'Choose one mode and use paths such as ./before.html')
  if (bodyOnly) assert(args.length === 1 || args.length === 2, 'Usage: node examples/extract-refresh.mjs --body [before.html] current.html')
  else assert(!args.length || args.length === 2, 'Supply two public HTML files or omit both')
  const files = args.length ? await Promise.all(args.map(p => readFile(p, 'utf8'))) :
    ['<h1>Release 1</h1>', '<h1>Release 2</h1><a href="https://example.org/docs">Docs</a>']
  const first = files.length === 1
  if (first) assert(files[0].trim(), 'Supply nonempty public HTML')
  const plan = planRefresh(first ? '' : files[0], files.at(-1), { sepolia: quote })
  const { body, ...summary } = plan
  if (!bodyOnly) {
    console.log(quote ? await refresh(files[0], files[1], { sepolia: true }) : summary)
  } else if (plan.action === 'skip') {
    console.error(plan.reason)
    process.exitCode = 2
  } else {
    process.stdout.write(body)
  }
}
