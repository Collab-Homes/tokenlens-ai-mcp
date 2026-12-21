// Node.js 22+. Build Competitor Radar input locally. Never submits to TokenLens.
import assert from 'node:assert/strict'
import fs from 'node:fs'

const [mode, file, ...extra] = process.argv.slice(2)
assert(['--file','--use-serpkite-credits'].includes(mode) && file && !extra.length,
  'Pass --file input.json or opt in to three searches with --use-serpkite-credits input.json')
const { domain, market, language, terms, previous = 'none', rows } = JSON.parse(fs.readFileSync(file, 'utf8'))
const validHost = h => typeof h === 'string' && h.length <= 253 &&
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(h)
assert(validHost(domain) && /^[A-Z]{2}$/.test(market))
assert(Array.isArray(terms) && terms.length === 3 && terms.every(t =>
  typeof t === 'string' && t.trim() && t.length <= 100 && !/[|\u0000-\u001f]/.test(t)))
assert.equal(new Set(terms.map(t => t.trim().toLowerCase())).size, 3)
assert(typeof previous === 'string' && /^(none|([0-9]|10),([0-9]|10),([0-9]|10))$/.test(previous))
const lists = []
if (mode === '--file') {
  assert(Array.isArray(rows) && rows.length === 3)
  lists.push(...rows)
} else {
  assert(process.env.SERPKITE_API_KEY && typeof language === 'string' && language.length > 0)
  for (const q of terms) {
    const response = await fetch('https://api.serpkite.com/v1/search', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
      headers: { Authorization: 'Bearer ' + process.env.SERPKITE_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q, country: market.toLowerCase(), language })
    })
    if (!response.ok) throw Error('Search failed with HTTP ' + response.status + '. Check your credits before retrying.')
    const { results } = await response.json()
    const top = results.slice(0, 10)
    assert(top.length && top.every((r, i) => r.position === i + 1 && validHost(r.domain)), 'Need consecutive positions and domains')
    lists.push(top.map(r => r.domain))
  }
}
assert(lists.every(row => Array.isArray(row) && row.length >= 1 && row.length <= 10 && row.every(validHost)))
console.log(JSON.stringify({ domain, market, terms: terms.join('|'), rankings: lists.map(r => r.join(',')).join('|'), previous }, null, 2))
