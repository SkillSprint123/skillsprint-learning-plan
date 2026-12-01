import { transformFileAsync } from '@babel/core'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const entry = fileURLToPath(new URL('../dist/index.js', import.meta.url))
const result = await transformFileAsync(entry, {
  babelrc: false,
  configFile: false,
  compact: true,
  plugins: ['@babel/plugin-transform-modules-systemjs'],
})

if (!result?.code) {
  throw new Error('Could not convert Learning Plan to System.register')
}
await writeFile(entry, result.code)
