import axios from 'axios'
import { ZodError } from 'zod'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export function isNotFoundError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === 404
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) {
      return 'Сессия недоступна. Войди в SkillSprint и попробуй снова.'
    }
    return error.message || `Запрос завершился с ошибкой ${error.status}.`
  }

  if (error instanceof ZodError) {
    return 'Сервер вернул данные в неожиданном формате. Обнови страницу или сообщи об ошибке.'
  }

  if (axios.isAxiosError(error)) {
    return 'Не удалось связаться с сервером. Проверь подключение и повтори попытку.'
  }

  if (error instanceof Error) return error.message
  return 'Произошла неизвестная ошибка. Повтори попытку.'
}
