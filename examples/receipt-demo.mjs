// This example reads only a public, historical sample. No payment code.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const test = process.argv.includes('--sepolia')
const origin = test ? 'https://tokenlens-ai-sepolia.igor-3d2.workers.dev' : 'https://tokenlens-ai.igor-3d2.workers.dev'
const get = async path => {
  const url = new URL(path, origin)
  assert.equal(url.origin, origin)
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) })
  assert.equal(res.status, 200, url.pathname)
  return res
}

const { skills } = await (await get('/.well-known/agent-skills/index.json')).json()
const entry = skills.find(s => s.name === 'tokenlens-usdc-receipt')
assert.equal(entry.type, 'skill-md')
assert.equal(entry.url, '/.well-known/agent-skills/tokenlens-usdc-receipt/SKILL.md')
const bytes = Buffer.from(await (await get(entry.url)).arrayBuffer())
assert.equal(entry.digest, 'sha256:' + createHash('sha256').update(bytes).digest('hex'))
if (!test) {
  const local = await readFile(new URL('../skills/tokenlens-usdc-receipt/SKILL.md', import.meta.url), 'utf8')
  assert.equal(bytes.toString(), local.replaceAll('\r\n', '\n'))
}

const { source, transfers, status } = await (await get('/samples/receipt.json')).json()
assert.equal(source.chainId, test ? 84532 : 8453)
assert.equal(source.asset.toLowerCase(), test
  ? '0x036cbd53842c5426634e7929541ec2318f3dcf7e'
  : '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913')
assert.equal(status, 'finalized')
assert(source.finalizedThrough >= source.block)
assert(bytes.toString().includes(source.tx))
const recipient = test ? '0xea3ba7d56e3b7e58b399c92f4b4521023ea60067' : '0x29a57013bbf3fdbe2ccd6d3612fd45fd7ef27984'
const expected = test ? 2000n : 1000n
const find = units => transfers.find(t => t.to.toLowerCase() === recipient && t.units === String(units))
const match = find(expected)
assert(match)
assert.equal(find(expected + 1n), undefined)
console.log('Historical sample only. No payment or live verification.')
console.log('Event', source.chainId, source.tx, match.logIndex)
console.log('Matched', String(expected), 'units. Mismatch at', String(expected + 1n), 'units.')
