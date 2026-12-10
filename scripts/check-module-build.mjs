import { assertNanoInstance, assertNanoModule } from '@skillsprint/contracts'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { JSDOM, ResourceLoader } from 'jsdom'

const require = createRequire(import.meta.url)
const entry = new URL('../dist/index.js', import.meta.url)
const standaloneHtml = await readFile(
  new URL('../dist/index.html', import.meta.url),
  'utf8',
)
const scripts = {
  '/system.js': await readFile(require.resolve('systemjs/dist/system.min.js')),
  '/index.js': await readFile(entry),
}
assert.match(standaloneHtml, /src="\.\/assets\//)
const origin = 'http://skillsprint.test'

class BuildResources extends ResourceLoader {
  fetch(url) {
    const request = new URL(url)
    if (
      request.origin !== origin ||
      !Object.hasOwn(scripts, request.pathname)
    ) {
      return Promise.reject(new Error(`Unexpected build resource: ${url}`))
    }
    return Promise.resolve(scripts[request.pathname])
  }
}

assert.match(scripts['/index.js'].toString(), /^System\.register\(/)
const dom = new JSDOM(
  '<script src="/system.js"></script><main><aside>Оболочка</aside></main>',
  {
    url: origin,
    resources: new BuildResources(),
    runScripts: 'dangerously',
  },
)

try {
  const { window } = dom
  await new Promise((resolve, reject) => {
    window.addEventListener('load', resolve, { once: true })
    window.document
      .querySelector('script')
      .addEventListener('error', reject, { once: true })
  })

  const module = await window.System.import('/index.js')
  assertNanoModule(module)
  const { default: component, contractVersion, mount, unmount } = module
  assert.equal(contractVersion, 1)
  assert.equal(typeof mount, 'function')

  const host = window.document.querySelector('main')
  const sibling = host.firstElementChild
  const instance = mount(host, {
    basePath: '/skillsprint/plan',
    apiBaseUrl: 'demo://learning-plan',
    user: null,
    navigate() {},
  })
  assertNanoInstance(instance)
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      observer.disconnect()
      reject(new Error('Learning Plan form did not appear'))
    }, 5000)
    const observer = new window.MutationObserver(() => {
      if (!host.querySelector('#goal-role')) return
      observer.disconnect()
      clearTimeout(timer)
      resolve()
    })
    observer.observe(host, { subtree: true, childList: true })
    if (host.querySelector('#goal-role')) {
      observer.disconnect()
      clearTimeout(timer)
      resolve()
    }
  })
  assert.equal(window.document.querySelectorAll('main').length, 1)
  assert.equal(host.querySelector('h1')?.textContent, 'План подготовки')
  assert.ok(host.querySelector('[data-skillsprint-learning-plan-styles] style'))
  await instance.unmount()
  assert.deepEqual([...host.children], [sibling])
  assert.equal(host.querySelector('style'), null)

  assert.equal(typeof component.default, 'function')
  assert.equal(typeof unmount, 'function')
  mount(component.default, host, { push() {} })
  assert.equal(host.querySelector('h1')?.textContent, 'План подготовки')
  assert.ok(host.querySelector('[data-skillsprint-learning-plan]'))
  await unmount()
  await unmount()
  assert.deepEqual([...host.children], [sibling])
  assert.equal(host.querySelector('style'), null)
  console.log(
    'SystemJS imported Learning Plan v1, mounted it and cleaned up its DOM',
  )
} catch (error) {
  console.error(error.stack ?? error)
  process.exitCode = 1
} finally {
  dom.window.close()
}
