import { expect, jest, test } from '@jest/globals'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { css } from 'goober'
import { LearningPlanApp } from '../src/App'
import { ApiError } from '../src/errors'
import { planSchema } from '../src/schemas'
import type { LearningPlanProps, Plan, PlanApi } from '../src/types'
import { CssContext } from '../src/styles'

function localDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function addDays(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return localDate(date)
}

function makePlan(): Plan {
  const tasks = [
    {
      id: 1,
      topic: 'JavaScript',
      title: 'Повторить замыкания',
      kind: 'theory',
      estimated_minutes: 15,
      scheduled_date: localDate(new Date()),
      completed: false,
      completed_at: null,
    },
    {
      id: 2,
      topic: 'React',
      title: 'Собрать форму',
      kind: 'practice',
      estimated_minutes: 30,
      scheduled_date: addDays(1),
      completed: false,
      completed_at: null,
    },
  ]

  return planSchema.parse({
    goal: {
      role: 'frontend',
      current_level: 'junior',
      target_level: 'middle',
      interview_date: addDays(10),
      daily_minutes: 60,
      updated_at: new Date().toISOString(),
      days_until_interview: 10,
    },
    topics: [
      {
        topic: 'JavaScript',
        total_tasks: 1,
        completed_tasks: 0,
        progress_percent: 0,
      },
      {
        topic: 'React',
        total_tasks: 1,
        completed_tasks: 0,
        progress_percent: 0,
      },
    ],
    tasks,
    today: [tasks[0]],
    total_tasks: 2,
    completed_tasks: 0,
    progress_percent: 0,
  })
}

function makeEmptyPlan(): Plan {
  return planSchema.parse({
    goal: null,
    topics: [],
    tasks: [],
    today: [],
    total_tasks: 0,
    completed_tasks: 0,
    progress_percent: 0,
  })
}

function createApi(plan: Plan, isDemo = false): PlanApi {
  const getPlan = jest.fn(async (): Promise<Plan> => plan)
  const goal = plan.goal
  if (!goal) throw new Error('Test plan needs a goal.')

  return {
    isDemo,
    getPlan,
    saveGoal: jest.fn(async () => goal),
    setTaskCompleted: jest.fn(async (id: number, completed: boolean) => {
      const task = plan.tasks.find((item) => item.id === id)
      if (!task) throw new ApiError(404, 'Задача не найдена.')
      return {
        ...task,
        completed,
        completed_at: completed ? new Date().toISOString() : null,
      }
    }),
  }
}

async function renderApp(
  api: PlanApi,
  openTrainer?: LearningPlanProps['openTrainer'],
) {
  const host = document.createElement('div')
  const styleTarget = document.createElement('div')
  document.body.append(host, styleTarget)
  const root = createRoot(host)

  function render(nextApi: PlanApi) {
    return (
      <CssContext.Provider value={css.bind({ target: styleTarget })}>
        <LearningPlanApp
          api={nextApi}
          user={{ id: '7', displayName: 'Аня' }}
          openTrainer={openTrainer}
        />
      </CssContext.Provider>
    )
  }

  await act(async () => {
    root.render(render(api))
  })

  let cleaned = false
  return {
    host,
    async rerender(nextApi: PlanApi) {
      await act(async () => root.render(render(nextApi)))
    },
    cleanup() {
      if (cleaned) return
      cleaned = true
      act(() => root.unmount())
      host.remove()
      styleTarget.replaceChildren()
      styleTarget.remove()
    },
  }
}

async function setInputValue(input: HTMLInputElement, value: string) {
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )?.set
  if (!setValue) throw new Error('Input value setter is unavailable.')

  await act(async () => {
    setValue.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function setSelectValue(select: HTMLSelectElement, value: string) {
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLSelectElement.prototype,
    'value',
  )?.set
  if (!setValue) throw new Error('Select value setter is unavailable.')

  await act(async () => {
    setValue.call(select, value)
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

async function submitGoal(host: HTMLElement) {
  await act(async () => {
    host
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
}

test('renders a loaded plan and updates progress after completing a task', async () => {
  const plan = makePlan()
  const api = createApi(plan, true)
  const rendered = await renderApp(api)
  const progressListener = jest.fn()
  window.addEventListener('skillsprint:progress', progressListener)

  try {
    expect(rendered.host.textContent).toContain('Твой маршрут к цели')
    expect(rendered.host.textContent).toContain('Сегодня')
    expect(rendered.host.textContent).not.toContain('Локальный демо-режим')
    expect(rendered.host.querySelector('#topics-title')).not.toBeNull()
    expect(rendered.host.querySelector('#today-title')).not.toBeNull()
    expect(rendered.host.textContent).toContain('Выполнено 0 из 2 задач')

    const taskButton = rendered.host.querySelector<HTMLButtonElement>(
      'button[aria-label="Отметить выполненной: Повторить замыкания"]',
    )
    expect(taskButton).not.toBeNull()
    await act(async () => {
      taskButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

    expect(api.setTaskCompleted).toHaveBeenCalledWith(1, true)
    expect(progressListener).toHaveBeenCalledTimes(1)
    expect(rendered.host.textContent).toContain('Выполнено 1 из 2 задач')
    expect(rendered.host.textContent).toContain('50%')
  } finally {
    window.removeEventListener('skillsprint:progress', progressListener)
    rendered.cleanup()
  }
})

test('shows goal setup when the backend returns a plan without a goal', async () => {
  const plan = makePlan()
  const api = createApi(plan)
  api.getPlan = jest.fn(async () => makeEmptyPlan())
  const rendered = await renderApp(api)

  try {
    expect(rendered.host.querySelector('h1')?.textContent).toBe(
      'План подготовки',
    )
    expect(rendered.host.querySelector('#goal-role')).not.toBeNull()
    expect(rendered.host.querySelector('#daily-minutes')).not.toBeNull()
    expect(rendered.host.querySelector('#interview-date')).not.toBeNull()

    await act(async () => {
      rendered.host
        .querySelector('form')
        ?.dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true }),
        )
    })

    expect(api.saveGoal).not.toHaveBeenCalled()
    expect(
      rendered.host.querySelector('[role="alert"]')?.textContent,
    ).toContain('Укажи дату собеседования.')
  } finally {
    rendered.cleanup()
  }
})

test('shows saved review tasks before a goal is set and lets the user complete them', async () => {
  const plan = makePlan()
  const api = createApi(plan)
  api.getPlan = jest.fn(async () => ({ ...plan, goal: null }))
  const rendered = await renderApp(api)

  try {
    expect(rendered.host.textContent).toContain('Темы на повторение')
    expect(rendered.host.querySelector('#goal-role')).not.toBeNull()
    const task = rendered.host.querySelector<HTMLButtonElement>(
      'button[aria-label="Отметить выполненной: Повторить замыкания"]',
    )
    expect(task).not.toBeNull()
    await act(async () => task?.click())
    expect(api.setTaskCompleted).toHaveBeenCalledWith(1, true)
    expect(task?.getAttribute('aria-pressed')).toBe('true')
  } finally {
    rendered.cleanup()
  }
})

test('starts a saved topic with the current level and opens the generated session', async () => {
  const plan = makePlan()
  const task = {
    ...plan.tasks[0],
    topic: 'Go + HTTP & контекст',
    from_review: true,
  }
  const api = createApi({
    ...plan,
    goal: { ...plan.goal!, current_level: 'middle', target_level: 'senior' },
    tasks: [task, plan.tasks[1]],
    today: [task],
  })
  const startPractice = jest.fn<NonNullable<PlanApi['startPractice']>>()
  let resolve!: (session: { id: number }) => void
  startPractice.mockReturnValue(
    new Promise((complete) => {
      resolve = complete
    }),
  )
  api.startPractice = startPractice
  const openTrainer = jest.fn()
  const rendered = await renderApp(api, openTrainer)

  try {
    const buttons = rendered.host.querySelectorAll<HTMLButtonElement>(
      'button[aria-label^="Запустить тренажёр"]',
    )
    expect(buttons.length).toBeGreaterThan(0)
    expect(
      [...buttons].every((button) =>
        button.getAttribute('aria-label')?.includes(task.topic),
      ),
    ).toBe(true)
    await act(async () => {
      buttons[0].click()
      buttons[0].click()
    })
    expect(startPractice).toHaveBeenCalledTimes(1)
    expect(startPractice).toHaveBeenCalledWith(
      { topic: task.topic, difficulty: 'middle' },
      expect.any(AbortSignal),
    )
    expect(buttons[0].textContent).toBe('Генерируем вопросы…')
    expect(buttons[0].disabled).toBe(true)
    expect(openTrainer).not.toHaveBeenCalled()
    await act(async () => resolve({ id: 21 }))
    expect(openTrainer).toHaveBeenCalledWith({
      topic: task.topic,
      difficulty: 'middle',
      sessionId: 21,
    })
  } finally {
    rendered.cleanup()
  }
})

test('does not replace the current plan when an aborted request resolves late', async () => {
  const stalePlan = makePlan()
  const currentPlan = makePlan()
  const staleTitle = stalePlan.tasks[0]!.title
  const currentTitle = 'Актуальная задача'
  currentPlan.tasks[0] = { ...currentPlan.tasks[0]!, title: currentTitle }
  currentPlan.today = [currentPlan.tasks[0]!]

  const staleApi = createApi(stalePlan)
  let staleSignal: AbortSignal | undefined
  let resolveStale!: (plan: Plan) => void
  const getStalePlan = jest.fn<PlanApi['getPlan']>()
  getStalePlan.mockImplementation((signal) => {
    staleSignal = signal
    return new Promise<Plan>((resolve) => {
      resolveStale = resolve
    })
  })
  staleApi.getPlan = getStalePlan
  const currentApi = createApi(currentPlan)
  const rendered = await renderApp(staleApi)

  try {
    await rendered.rerender(currentApi)
    expect(staleSignal?.aborted).toBe(true)
    expect(rendered.host.textContent).toContain(currentTitle)

    await act(async () => resolveStale(stalePlan))

    expect(rendered.host.textContent).toContain(currentTitle)
    expect(rendered.host.textContent).not.toContain(staleTitle)
  } finally {
    rendered.cleanup()
  }
})

test('opens a saved topic without generating questions when no current level has been set', async () => {
  const plan = makePlan()
  const task = { ...plan.tasks[0], from_review: true }
  const api = createApi(plan)
  api.getPlan = jest.fn(async () => ({ ...plan, goal: null, tasks: [task] }))
  const startPractice = jest.fn<NonNullable<PlanApi['startPractice']>>()
  api.startPractice = startPractice
  const openTrainer = jest.fn()
  const rendered = await renderApp(api, openTrainer)

  try {
    const button = rendered.host.querySelector<HTMLButtonElement>(
      'button[aria-label^="Запустить тренажёр"]',
    )
    expect(button).not.toBeNull()
    await act(async () => button?.click())
    expect(startPractice).not.toHaveBeenCalled()
    expect(openTrainer).toHaveBeenCalledWith({ topic: task.topic })
  } finally {
    rendered.cleanup()
  }
})

test('shows a retryable message when the practice provider is unavailable', async () => {
  const plan = makePlan()
  const task = { ...plan.tasks[0]!, from_review: true }
  const api = createApi({
    ...plan,
    tasks: [task, plan.tasks[1]!],
    today: [task],
  })
  const startPractice = jest.fn<NonNullable<PlanApi['startPractice']>>()
  startPractice.mockRejectedValueOnce(
    new ApiError(503, 'Provider unavailable.'),
  )
  startPractice.mockResolvedValueOnce({ id: 22 })
  api.startPractice = startPractice
  const openTrainer = jest.fn()
  const rendered = await renderApp(api, openTrainer)

  try {
    const button = rendered.host.querySelector<HTMLButtonElement>(
      'button[aria-label^="Запустить тренажёр"]',
    )
    expect(button).not.toBeNull()

    await act(async () => button?.click())

    expect(rendered.host.querySelector('[role="alert"]')?.textContent).toBe(
      'AI не смог подготовить вопросы. Попробуй запустить тренажёр ещё раз.',
    )
    expect(button?.disabled).toBe(false)

    await act(async () => button?.click())

    expect(openTrainer).toHaveBeenCalledWith({
      topic: task.topic,
      difficulty: 'junior',
      sessionId: 22,
    })
  } finally {
    rendered.cleanup()
  }
})

test('cancels a pending practice launch and does not navigate after unmount', async () => {
  const plan = makePlan()
  const task = { ...plan.tasks[0]!, from_review: true }
  const api = createApi({
    ...plan,
    tasks: [task, plan.tasks[1]!],
    today: [task],
  })
  const startPractice = jest.fn<NonNullable<PlanApi['startPractice']>>()
  let requestSignal: AbortSignal | undefined
  let resolvePractice!: (session: { id: number }) => void
  startPractice.mockImplementation((_settings, signal) => {
    requestSignal = signal
    return new Promise((resolve) => {
      resolvePractice = resolve
    })
  })
  api.startPractice = startPractice
  const openTrainer = jest.fn()
  const rendered = await renderApp(api, openTrainer)

  try {
    const button = rendered.host.querySelector<HTMLButtonElement>(
      'button[aria-label^="Запустить тренажёр"]',
    )
    await act(async () => button?.click())
    expect(requestSignal?.aborted).toBe(false)

    rendered.cleanup()
    expect(requestSignal?.aborted).toBe(true)

    await act(async () => resolvePractice({ id: 23 }))
    expect(openTrainer).not.toHaveBeenCalled()
  } finally {
    rendered.cleanup()
  }
})

test('shows goal setup when the demo API reports that no plan exists', async () => {
  const api = createApi(makePlan(), true)
  api.getPlan = jest.fn(async () => {
    throw new ApiError(404, 'План ещё не создан.')
  })
  const rendered = await renderApp(api)

  try {
    expect(rendered.host.querySelector('#goal-role')).not.toBeNull()
    expect(rendered.host.querySelector('[role="alert"]')).toBeNull()
  } finally {
    rendered.cleanup()
  }
})

test('shows a configuration error when the server has no plan route', async () => {
  const api = createApi(makePlan())
  api.getPlan = jest.fn(async () => {
    throw new ApiError(404, 'Route not found')
  })
  const rendered = await renderApp(api)

  try {
    expect(rendered.host.querySelector('#goal-role')).toBeNull()
    expect(
      rendered.host.querySelector('[role="alert"]')?.textContent,
    ).toContain('маршрут GET /plan не найден')
  } finally {
    rendered.cleanup()
  }
})

test.each([
  { minutes: 4, accepted: false },
  { minutes: 5, accepted: true },
  { minutes: 480, accepted: true },
  { minutes: 481, accepted: false },
])(
  'daily study time of $minutes minutes is $accepted by the goal form',
  async ({ minutes, accepted }) => {
    const plan = makePlan()
    const api = createApi(plan)
    const rendered = await renderApp(api)

    try {
      const editButton = [...rendered.host.querySelectorAll('button')].find(
        (button) => button.textContent?.includes('Изменить цель'),
      )
      await act(async () => editButton?.click())

      const dateInput =
        rendered.host.querySelector<HTMLInputElement>('#interview-date')
      const minutesInput =
        rendered.host.querySelector<HTMLInputElement>('#daily-minutes')
      expect(dateInput).not.toBeNull()
      expect(minutesInput).not.toBeNull()
      await setInputValue(dateInput!, addDays(5))
      await setInputValue(minutesInput!, String(minutes))
      await submitGoal(rendered.host)

      if (accepted) {
        expect(api.saveGoal).toHaveBeenCalledWith(
          expect.objectContaining({ daily_minutes: minutes }),
        )
        expect(rendered.host.querySelector('[role="alert"]')).toBeNull()
      } else {
        expect(api.saveGoal).not.toHaveBeenCalled()
        expect(rendered.host.querySelector('[role="alert"]')).not.toBeNull()
      }
    } finally {
      rendered.cleanup()
    }
  },
)

test('rejects an interview date that is today even when the form is submitted', async () => {
  const api = createApi(makePlan())
  const rendered = await renderApp(api)

  try {
    const editButton = [...rendered.host.querySelectorAll('button')].find(
      (button) => button.textContent?.includes('Изменить цель'),
    )
    await act(async () => editButton?.click())

    const dateInput =
      rendered.host.querySelector<HTMLInputElement>('#interview-date')
    expect(dateInput).not.toBeNull()
    await setInputValue(dateInput!, localDate(new Date()))
    await submitGoal(rendered.host)

    expect(api.saveGoal).not.toHaveBeenCalled()
    expect(rendered.host.querySelector('[role="alert"]')?.textContent).toBe(
      'Выбери дату собеседования не раньше завтрашнего дня.',
    )
  } finally {
    rendered.cleanup()
  }
})

test('raising the current level also raises the target instead of creating an invalid goal', async () => {
  const api = createApi(makePlan())
  const rendered = await renderApp(api)

  try {
    const editButton = [...rendered.host.querySelectorAll('button')].find(
      (button) => button.textContent?.includes('Изменить цель'),
    )
    await act(async () => editButton?.click())

    const currentLevel =
      rendered.host.querySelector<HTMLSelectElement>('#current-level')
    const targetLevel =
      rendered.host.querySelector<HTMLSelectElement>('#target-level')
    expect(currentLevel).not.toBeNull()
    expect(targetLevel).not.toBeNull()
    await setSelectValue(currentLevel!, 'senior')

    expect(targetLevel?.value).toBe('senior')
    expect(
      [...(targetLevel?.options ?? [])].map((option) => option.value),
    ).toEqual(['senior'])
  } finally {
    rendered.cleanup()
  }
})

test('saves a valid goal and returns to the generated plan', async () => {
  const plan = makePlan()
  const api = createApi(plan)
  const getPlan = jest.fn<PlanApi['getPlan']>()
  getPlan.mockResolvedValueOnce(makeEmptyPlan())
  getPlan.mockResolvedValueOnce(plan)
  api.getPlan = getPlan
  const rendered = await renderApp(api)
  const progressListener = jest.fn()
  window.addEventListener('skillsprint:progress', progressListener)

  try {
    const dateInput =
      rendered.host.querySelector<HTMLInputElement>('#interview-date')
    if (!dateInput) throw new Error('Interview date input missing.')
    await setInputValue(dateInput, addDays(5))
    await submitGoal(rendered.host)

    expect(api.saveGoal).toHaveBeenCalledWith({
      role: 'frontend',
      current_level: 'junior',
      target_level: 'middle',
      interview_date: addDays(5),
      daily_minutes: 60,
    })
    expect(progressListener).toHaveBeenCalledTimes(1)
    expect(rendered.host.querySelector('h1')?.textContent).toBe(
      'План подготовки',
    )
  } finally {
    window.removeEventListener('skillsprint:progress', progressListener)
    rendered.cleanup()
  }
})

test('does not dispatch progress when saving a goal fails', async () => {
  const plan = makePlan()
  const api = createApi(plan)
  api.getPlan = jest.fn(async () => makeEmptyPlan())
  api.saveGoal = jest.fn(async () => {
    throw new Error('offline')
  })
  const rendered = await renderApp(api)
  const progressListener = jest.fn()
  window.addEventListener('skillsprint:progress', progressListener)

  try {
    const dateInput =
      rendered.host.querySelector<HTMLInputElement>('#interview-date')
    if (!dateInput) throw new Error('Interview date input missing.')
    await setInputValue(dateInput, addDays(5))
    await submitGoal(rendered.host)

    expect(progressListener).not.toHaveBeenCalled()
    expect(rendered.host.querySelector('[role="alert"]')?.textContent).toBe(
      'offline',
    )
  } finally {
    window.removeEventListener('skillsprint:progress', progressListener)
    rendered.cleanup()
  }
})

test('does not dispatch progress when completing a task fails', async () => {
  const plan = makePlan()
  const api = createApi(plan, true)
  api.setTaskCompleted = jest.fn(async () => {
    throw new Error('offline')
  })
  const rendered = await renderApp(api)
  const progressListener = jest.fn()
  window.addEventListener('skillsprint:progress', progressListener)

  try {
    const taskButton = rendered.host.querySelector<HTMLButtonElement>(
      'button[aria-label="Отметить выполненной: Повторить замыкания"]',
    )
    expect(taskButton).not.toBeNull()
    await act(async () => {
      taskButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

    expect(progressListener).not.toHaveBeenCalled()
    expect(rendered.host.querySelector('[role="alert"]')?.textContent).toBe(
      'offline',
    )
  } finally {
    window.removeEventListener('skillsprint:progress', progressListener)
    rendered.cleanup()
  }
})

test('shows a retry action when loading fails for a reason other than not found', async () => {
  const plan = makePlan()
  const api = createApi(plan)
  const getPlan = jest.fn<PlanApi['getPlan']>()
  getPlan.mockRejectedValueOnce(new Error('offline'))
  getPlan.mockResolvedValueOnce(plan)
  api.getPlan = getPlan
  const rendered = await renderApp(api)

  try {
    expect(rendered.host.textContent).toContain('offline')

    await act(async () => {
      rendered.host
        .querySelector<HTMLButtonElement>('button')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

    expect(rendered.host.textContent).toContain('Твой маршрут к цели')
  } finally {
    rendered.cleanup()
  }
})
