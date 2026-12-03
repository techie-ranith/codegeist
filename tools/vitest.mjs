#!/usr/bin/env node
/**
 * Runs vitest with a canonical working directory.
 *
 * On Windows the same directory can reach node as `c:\…` or `C:\…`, depending on
 * how the calling shell was started. Node treats the two spellings as different
 * module URLs, so vitest's worker and the test file end up with separate copies
 * of the `vitest` module; the test file's copy never gets a runner, and every
 * suite fails at collection with:
 *
 *   TypeError: Cannot read properties of undefined (reading 'config')
 *
 * Config options (`root`, `test.root`) don't help — the worker reads
 * process.cwd() itself — so the cwd has to be fixed before vitest starts.
 *
 * Usage (from a package dir):  node ../tools/vitest.mjs run [vitest args…]
 */
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const cwd = process.platform === 'win32' ? process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase()) : process.cwd()

// Resolve the package's own vitest, so client and server each use their pinned version.
const require = createRequire(join(cwd, 'package.json'))
const cli = join(require.resolve('vitest/package.json'), '..', 'vitest.mjs')

const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], { cwd, stdio: 'inherit' })
process.exit(result.status ?? 1)
