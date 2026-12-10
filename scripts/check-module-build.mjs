import { assertNanoInstance, assertNanoModule } from '@skillsprint/contracts'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'

const entry = new URL('../dist/index.js', import.meta.url)
const loader = new URL(import.meta.resolve('systemjs/dist/system.min.js'))
assert.match(await readFile(entry, 'utf8'), /^System\.register\(/)

const dom = new JSDOM(
  '<main id="skillsprint-content"><div id="learning-plan"></div></main>',
  {
    url: entry.href,
    resources: 'usable',
    runScripts: 'dangerously',
  },
)

try {
  const { window } = dom
  window.eval(await readFile(loader, 'utf8'))
  const module = await window.System.import(entry.href)
  assertNanoModule(module)
  const container = window.document.getElementById('learning-plan')
  const instance = await module.mount(container, {
    basePath: '/skillsprint/plan',
    apiBaseUrl: '/api',
    user: null,
    navigate() {},
  })
  assertNanoInstance(instance)
  assert.equal(container.querySelector('h1')?.textContent, 'План подготовки')
  assert.equal(container.querySelector('main'), null)
  assert.equal(window.document.querySelectorAll('main').length, 1)
  await instance.unmount()
  assert.equal(container.childElementCount, 0)
  console.log(
    'SystemJS imported Learning Plan v1, mounted it and cleaned up its DOM',
  )
} catch (error) {
  console.error(error.stack ?? error)
  process.exitCode = 1
} finally {
  dom.window.close()
}
