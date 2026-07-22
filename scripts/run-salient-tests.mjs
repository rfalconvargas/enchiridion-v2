import { build } from 'esbuild'
import { mkdtemp, rm } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const temporaryDirectory = await mkdtemp(path.join(tmpdir(), 'salient-tests-'))
const compiledUtils = path.join(temporaryDirectory, 'utils.mjs')
try {
  await build({ entryPoints: [path.join(root, 'src', 'salient', 'utils.ts')], bundle: true, format: 'esm', outfile: compiledUtils, platform: 'node' })
  const result = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--test', path.join(root, 'tests', 'salient-utils.test.mjs')], { cwd: root, env: { ...process.env, SALIENT_UTILS_PATH: pathToFileURL(compiledUtils).href }, stdio: 'inherit' })
    child.on('error', reject)
    child.on('close', (code) => resolve(code ?? 1))
  })
  process.exitCode = result === 0 ? 0 : 1
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true })
}
