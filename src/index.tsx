import {
  assertNanoContext,
  nanoElementSchema,
  type NanoContext,
  type NanoInstance,
} from '@skillsprint/contracts'
import { css as baseCss } from 'goober'
import { StrictMode, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { createPlanApi } from './api'
import { LearningPlanApp } from './App'
import { CssContext, type CssFunction } from './styles'
import type { PracticeLaunch } from './types'

export const contractVersion = 1 as const

let standaloneInstance: NanoInstance | undefined

function mountStandalone(
  element: HTMLElement,
  navigate: NanoContext['navigate'],
): NanoInstance {
  return mountLearningPlan(element, {
    basePath: element.ownerDocument.location.pathname,
    apiBaseUrl: '/api',
    user: null,
    navigate,
  })
}

export default { default: mountStandalone }

type FireAppMount = [
  app: typeof mountStandalone,
  element: HTMLElement,
  navigation: { push: NanoContext['navigate'] },
]

export function mount(...args: FireAppMount): void
export function mount(element: HTMLElement, context: NanoContext): NanoInstance
export function mount(...args: [HTMLElement, NanoContext] | FireAppMount) {
  if (args.length === 2) return mountLearningPlan(...args)

  const [app, element, { push }] = args
  void unmount()
  standaloneInstance = app(element, push)
}

export function unmount() {
  const instance = standaloneInstance
  standaloneInstance = undefined
  return instance?.unmount()
}

function StyleScope({ children }: { children: ReactNode }) {
  const targetRef = useRef<HTMLDivElement>(null)
  const [scopedCss, setScopedCss] = useState<CssFunction | null>(null)

  useLayoutEffect(() => {
    const target = targetRef.current
    if (!target) return
    setScopedCss(() => baseCss.bind({ target }))
    return () => target.replaceChildren()
  }, [])

  return (
    <>
      <div
        ref={targetRef}
        aria-hidden="true"
        data-skillsprint-learning-plan-styles
        hidden
      />
      {scopedCss && (
        <CssContext.Provider value={scopedCss}>{children}</CssContext.Provider>
      )}
    </>
  )
}

function mountLearningPlan(
  element: HTMLElement,
  context: NanoContext,
): NanoInstance {
  nanoElementSchema.parse(element)
  assertNanoContext(context)
  const planPath = context.basePath.replace(/\/+$/, '')
  const openTrainer = planPath.endsWith('/plan')
    ? ({ topic, difficulty, sessionId }: PracticeLaunch) => {
        const search = new URLSearchParams({ topic })
        if (difficulty) search.set('difficulty', difficulty)
        if (sessionId !== undefined) search.set('session', String(sessionId))
        context.navigate(
          `${planPath.slice(0, -'/plan'.length)}/trainer?${search}`,
        )
      }
    : undefined

  const scope = element.ownerDocument.createElement('div')
  scope.dataset.skillsprintLearningPlan = ''
  element.append(scope)

  let root: Root | undefined
  function unmount() {
    const mountedRoot = root
    root = undefined
    try {
      mountedRoot?.unmount()
    } finally {
      scope.remove()
    }
  }

  try {
    const mountedRoot = createRoot(scope)
    root = mountedRoot
    flushSync(() => {
      mountedRoot.render(
        <StrictMode>
          <StyleScope>
            <LearningPlanApp
              api={createPlanApi(context.apiBaseUrl)}
              user={context.user}
              openTrainer={openTrainer}
            />
          </StyleScope>
        </StrictMode>,
      )
    })
  } catch (error) {
    unmount()
    throw error
  }

  return { unmount }
}
