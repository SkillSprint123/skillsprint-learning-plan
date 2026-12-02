import { expect, jest, test } from '@jest/globals'
import {
  assertNanoInstance,
  assertNanoModule,
  type NanoContext,
} from '@skillsprint/contracts'
import { act } from 'react'
import { demoApiBaseUrl } from '../src/api'
import * as learningPlan from '../src/index'

const context: NanoContext = {
  basePath: '/skillsprint/plan',
  apiBaseUrl: demoApiBaseUrl,
  user: { id: '42', displayName: 'Demo' },
  navigate() {},
}

test('exports contract v1 and cleans up independent instances', async () => {
  assertNanoModule(learningPlan)
  const host = document.createElement('div')
  const sibling = document.createElement('span')
  host.append(sibling)

  const [first, second] = await act(async () => {
    const instances = [
      learningPlan.mount(host, context),
      learningPlan.mount(host, context),
    ]
    await Promise.resolve()
    return instances
  })
  assertNanoInstance(first)
  assertNanoInstance(second)
  const [firstScope, secondScope] = host.querySelectorAll(
    '[data-skillsprint-learning-plan]',
  )
  expect(firstScope?.querySelector('h1')?.textContent).toBe('План подготовки')
  expect(secondScope?.querySelector('h1')?.textContent).toBe('План подготовки')

  act(() => {
    first.unmount()
    first.unmount()
  })
  expect(firstScope?.childElementCount).toBe(0)
  expect(Array.from(host.children)).toEqual([sibling, secondScope])
  expect(secondScope?.querySelector('h1')?.textContent).toBe('План подготовки')

  act(() => {
    second.unmount()
  })
  expect(Array.from(host.children)).toEqual([sibling])
})

test('rejects invalid context before changing the DOM', () => {
  const host = document.createElement('div')
  expect(() =>
    Reflect.apply(learningPlan.mount, undefined, [host, {}]),
  ).toThrow('Invalid nanofrontend context')
  expect(host.childElementCount).toBe(0)
})

test('unmounts React and removes its scope if the first render fails', () => {
  const host = document.createElement('div')
  const client =
    jest.requireActual<typeof import('react-dom/client')>('react-dom/client')
  const unmount = jest.fn()
  const failure = new Error('Render failed')
  const createRoot = jest.spyOn(client, 'createRoot').mockReturnValueOnce({
    render() {
      throw failure
    },
    unmount,
  })
  try {
    expect(() => learningPlan.mount(host, context)).toThrow(failure)
    expect(unmount).toHaveBeenCalledTimes(1)
    expect(host.childElementCount).toBe(0)
  } finally {
    createRoot.mockRestore()
  }
})
