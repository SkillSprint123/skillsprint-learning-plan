import axios from 'axios'
import { ApiError } from './errors'
import { createDemoApi } from './demo-api'
import {
  goalSchema,
  launchedPracticeSchema,
  planSchema,
  planTaskSchema,
} from './schemas'
import type { PlanApi } from './types'

export const demoApiBaseUrl = 'demo://learning-plan'

function getServerMessage(data: unknown): string | undefined {
  if (typeof data !== 'object' || data === null || !('error' in data)) {
    return undefined
  }
  return typeof data.error === 'string' ? data.error : undefined
}

export function createPlanApi(apiBaseUrl: string): PlanApi {
  if (apiBaseUrl === demoApiBaseUrl) return createDemoApi()

  const http = axios.create({
    baseURL: apiBaseUrl.replace(/\/+$/, ''),
    headers: { 'X-SkillSprint-Request': '1' },
    responseType: 'json',
    validateStatus: () => true,
    withCredentials: true,
    withXSRFToken: false,
  })

  async function request<T>(
    path: string,
    schema: { parse(value: unknown): T },
    options: {
      method: 'get' | 'post' | 'put' | 'patch'
      data?: unknown
      signal?: AbortSignal
    },
  ): Promise<T> {
    const response = await http.request<unknown>({
      url: path,
      method: options.method,
      data: options.data,
      signal: options.signal,
    })
    if (response.status < 200 || response.status >= 300) {
      throw new ApiError(
        response.status,
        getServerMessage(response.data) ??
          `Запрос завершился с ошибкой ${response.status}.`,
      )
    }
    return schema.parse(response.data)
  }

  return {
    isDemo: false,
    getPlan: (signal) =>
      request('/plan', planSchema, { method: 'get', signal }),
    saveGoal: (goal) =>
      request('/goal', goalSchema, { method: 'put', data: goal }),
    setTaskCompleted: (id, completed) =>
      request(`/plan/tasks/${id}`, planTaskSchema, {
        method: 'patch',
        data: { completed },
      }),
    startPractice: (settings, signal) =>
      request('/practice-sessions', launchedPracticeSchema, {
        method: 'post',
        data: { mode: 'generated', ...settings },
        signal,
      }),
  }
}
