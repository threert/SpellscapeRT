import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { join } from 'node:path'

// Standalone SDK shells can have neither DecompressionStream nor workers.
// Expand just the VFX packs at build time, then update their content addresses
// in this build's local file table. The published ThreeRT package stays small.
export function expand(directory: string) {
  const sum = (b: Buffer) => createHash('sha256').update(b).digest('hex')
  const entry = join(directory, 'sample.js')
  const sample = readFileSync(entry, 'utf8')
  let count = 0
  const files = new Map<string, string>()
  const result = sample.replace(
    /"[^"]*?assets\/vfx\/([A-Za-z]+\.bin)"\s*:\s*\[\s*"([0-9a-f]{64})"/g,
    (match, name, hash) => {
      const bytes = readFileSync(join(directory, '_assets', hash))
      assert.equal(sum(bytes), hash)
      if (bytes[0] !== 31 || bytes[1] !== 139) return match
      const inflated = gunzipSync(bytes)
      const digest = sum(inflated)
      writeFileSync(join(directory, '_assets', digest), inflated)
      count++
      files.set(name, digest)
      return match.replace(hash, digest)
    },
  )
  if (count) {
    writeFileSync(entry, result)
    writeFileSync(
      join(directory, 'vfx-files.json'),
      JSON.stringify(Object.fromEntries(files), null, 2) + '\n',
    )
    console.log('Expanded ' + count + ' effects for the standalone player')
  }
}
