import axios, { AxiosHeaders } from 'axios'
import type { AxiosRequestConfig } from 'axios'
import { beforeEach, expect, jest, test } from '@jest/globals'
import { createPlanApi } from '../src/api'
import { createDemoApi, demoStorageKey } from '../src/demo-api'
import { ApiError, getErrorMessage, isNotFoundError } from '../src/errors'
import { planSchema } from '../src/schemas'
import type { GoalInput } from '../src/types'

function localDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function futureDate(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return localDate(date)
}

const goal: GoalInput = {
  role: 'frontend',
  current_level: 'junior',
  target_level: 'middle',
  interview_date: futureDate(21),
  daily_minutes: 60,
}

beforeEach(() => {
  window.localStorage.removeItem(demoStorageKey)
})

test('a new demo profile reports that no plan exists yet', async () => {
  const api = createDemoApi()

  await expect(api.getPlan()).rejects.toMatchObject({
    status: 404,
    message: 'План ещё не создан.',
  })
})

test('saving a goal creates a persistent plan and task completion updates progress', async () => {
  const api = createDemoApi()
  const savedGoal = await api.saveGoal(goal)
  const initialPlan = await api.getPlan()

  expect(savedGoal.role).toBe('frontend')
  expect(initialPlan.goal?.interview_date).toBe(goal.interview_date)
  expect(initialPlan.tasks.length).toBeGreaterThan(0)
  expect(initialPlan.progress_percent).toBe(0)

  const updatedTask = await api.setTaskCompleted(initialPlan.tasks[0]!.id, true)
  const updatedPlan = await api.getPlan()

  expect(updatedTask.completed).toBe(true)
  expect(updatedPlan.completed_tasks).toBe(1)
  expect(updatedPlan.progress_percent).toBeGreaterThan(0)
  expect(planSchema.safeParse(updatedPlan).success).toBe(true)
})

test('unknown demo tasks return a not-found error', async () => {
  const api = createDemoApi()
  await api.saveGoal(goal)

  await expect(api.setTaskCompleted(9999, true)).rejects.toMatchObject({
    status: 404,
  })
})

test('corrupted persisted demo data is surfaced rather than replaced', async () => {
  window.localStorage.setItem(demoStorageKey, '{bad json')

  await expect(createDemoApi().getPlan()).rejects.toThrow(
    'Локальные демо-данные повреждены.',
  )
})

test('API errors are classified for the empty state and authorization feedback', () => {
  const missing = new ApiError(404, 'План не найден.')
  expect(isNotFoundError(missing)).toBe(true)
  expect(isNotFoundError(new ApiError(500, 'Ошибка сервера.'))).toBe(false)
  expect(getErrorMessage(new ApiError(401, 'Unauthorized'))).toContain(
    'Сессия недоступна',
  )
})

test('HTTP client uses the existing plan, goal, and task routes', async () => {
  const plan = planSchema.parse({
    goal: {
      ...goal,
      updated_at: new Date().toISOString(),
      days_until_interview: 21,
    },
    topics: [],
    tasks: [],
    today: [],
    total_tasks: 0,
    completed_tasks: 0,
    progress_percent: 0,
  })
  const task = {
    id: 1,
    topic: 'JavaScript',
    title: 'Повторить замыкания',
    kind: 'theory',
    estimated_minutes: 15,
    scheduled_date: futureDate(0),
    completed: true,
    completed_at: new Date().toISOString(),
  }
  const responses = [
    { status: 200, data: plan },
    {
      status: 200,
      data: {
        ...goal,
        updated_at: new Date().toISOString(),
        days_until_interview: 21,
      },
    },
    { status: 200, data: task },
  ]
  const requests: AxiosRequestConfig[] = []
  const http = axios.create({
    adapter: async (config) => {
      requests.push(config)
      const response = responses.shift()
      if (!response) throw new Error('No mocked API response remains.')
      return {
        config,
        data: response.data,
        headers: new AxiosHeaders(),
        status: response.status,
        statusText: 'OK',
      }
    },
  })
  const create = jest.spyOn(axios, 'create').mockReturnValue(http)

  try {
    const api = createPlanApi('/api/')
    await api.getPlan()
    await api.saveGoal(goal)
    await api.setTaskCompleted(1, true)

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        baseURL: '/api',
        withCredentials: true,
        headers: { 'X-SkillSprint-Request': '1' },
      }),
    )
    expect(requests.map(({ method, url }) => [method, url])).toEqual([
      ['get', '/plan'],
      ['put', '/goal'],
      ['patch', '/plan/tasks/1'],
    ])
    expect(JSON.parse(String(requests[2]?.data))).toEqual({ completed: true })
  } finally {
    create.mockRestore()
  }
})

test('HTTP error responses preserve the server message', async () => {
  const http = axios.create({
    adapter: async (config) => ({
      config,
      data: { error: 'План временно недоступен.' },
      headers: new AxiosHeaders(),
      status: 503,
      statusText: 'Service Unavailable',
    }),
  })
  const create = jest.spyOn(axios, 'create').mockReturnValue(http)

  try {
    await expect(createPlanApi('/api').getPlan()).rejects.toMatchObject({
      status: 503,
      message: 'План временно недоступен.',
    })
  } finally {
    create.mockRestore()
  }
})
