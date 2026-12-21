// Node.js 22+. Read two saved results locally. No outbound requests.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const fields = {
  'HTML to JSON': ['title', 'description', 'headings', 'links', 'text'],
  'HTML to Markdown': ['markdown']
}

export function changes(before, after) {
  assert(Object.hasOwn(fields, before.product), 'Use an extraction or Markdown response')
  assert.equal(before.product, after.product, 'Compare the same product')
  const provider = before.source?.provider
  assert(typeof provider === 'string' && provider.length > 0, 'Missing source')
  assert.equal(provider, after.source?.provider, 'Compare the same source')
  const changedFields = []
  const links = {}
  for (const field of fields[before.product]) {
    const [a, b] = [before, after].map(({ result }) => {
      assert.equal(typeof result.truncated, 'boolean')
      const value = result[field]
      if (field === 'links' || field === 'headings') {
        assert(Array.isArray(value) && value.every(s => typeof s === 'string'), 'Invalid ' + field)
      } else assert.equal(typeof value, 'string', 'Invalid ' + field)
      return value
    })
    if (JSON.stringify(a) !== JSON.stringify(b)) changedFields.push(field)
    if (field === 'links') {
      const oldLinks = new Set(a)
      const newLinks = new Set(b)
      links.added = [...newLinks].filter(url => !oldLinks.has(url)).length
      links.removed = [...oldLinks].filter(url => !newLinks.has(url)).length
    }
  }
  const partial = before.result.truncated || after.result.truncated
  return {
    product: before.product,
    status: changedFields.length ? 'changed' : partial ? 'inconclusive' : 'same_extracted_fields',
    changedFields, partial,
    ...(before.product === 'HTML to JSON' && { linkCounts: links }),
    ...(provider === 'caller HTML' && { check: 'Confirm both inputs were from the same document.' })
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const files = process.argv.slice(2)
  assert(files.length === 0 || files.length === 2, 'Usage: node examples/page-changes.mjs [before.json after.json]')
  const demo = files.length === 0
  const snapshot = (text, links) => ({
    product: 'HTML to JSON', source: { provider: 'Synthetic release notes' },
    result: { title: 'Releases', description: '', headings: ['Updates'], text, links, truncated: false }
  })
  const inputs = demo
    ? [snapshot('Version 1', []), snapshot('Version 2', ['https://example.org/v2'])]
    : await Promise.all(files.map(async file => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''))))
  console.log(JSON.stringify({ demo, ...changes(...inputs) }, null, 2))
}
