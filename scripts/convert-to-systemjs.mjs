import { transformFileAsync } from '@babel/core'
import { readdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const dist = new URL('../dist/', import.meta.url)
const entries = (await readdir(dist)).filter((name) => name.endsWith('.js'))
if (entries.length !== 1 || entries[0] !== 'index.js') {
  throw new Error('Expected only one top-level JavaScript entry in dist')
}
const entry = fileURLToPath(new URL('index.js', dist))
const result = await transformFileAsync(entry, {
  babelrc: false,
  configFile: false,
  compact: true,
  plugins: ['@babel/plugin-transform-modules-systemjs'],
})
if (!result?.code)
  throw new Error('Could not convert Learning Plan to System.register')
await writeFile(entry, result.code)
