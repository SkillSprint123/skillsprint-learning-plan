import { ApiError } from './errors'
import { goalSchema, planSchema, planTaskSchema } from './schemas'
import type { Goal, GoalInput, Plan, PlanApi, PlanTask } from './types'

export const demoStorageKey = 'skillsprint.learning-plan.demo.v1'

type DemoTaskTemplate = readonly [
  topic: string,
  title: string,
  kind: string,
  minutes: number,
]

const templates: Record<GoalInput['role'], DemoTaskTemplate[]> = {
  frontend: [
    ['JavaScript', 'Повторить замыкания и область видимости', 'theory', 15],
    ['JavaScript', 'Разобрать Event Loop на примерах', 'practice', 20],
    [
      'TypeScript',
      'Потренироваться с generics и utility types',
      'practice',
      25,
    ],
    ['React', 'Повторить рендеринг и жизненный цикл компонентов', 'theory', 20],
    [
      'React',
      'Собрать форму с валидацией и состоянием загрузки',
      'practice',
      30,
    ],
    [
      'Браузер',
      'Разобрать bubbling, capturing и делегирование событий',
      'theory',
      20,
    ],
    [
      'HTML и CSS',
      'Повторить доступность и адаптивную вёрстку',
      'practice',
      25,
    ],
    [
      'Практика',
      'Решить задачу на массивы и объяснить сложность',
      'practice',
      30,
    ],
    ['Практика', 'Провести короткое пробное интервью', 'practice', 30],
  ],
  backend: [
    [
      'Язык программирования',
      'Повторить структуры данных и указатели',
      'theory',
      20,
    ],
    ['API', 'Спроектировать REST endpoint и обработку ошибок', 'practice', 25],
    [
      'Базы данных',
      'Разобрать индексы и план выполнения запроса',
      'theory',
      20,
    ],
    ['Базы данных', 'Написать запрос с JOIN и агрегацией', 'practice', 25],
    ['Архитектура', 'Повторить транзакции и уровни изоляции', 'theory', 20],
    ['Тестирование', 'Написать unit-тесты для бизнес-правила', 'practice', 25],
    ['Сети', 'Разобрать HTTP, TLS и жизненный цикл запроса', 'theory', 20],
    [
      'Практика',
      'Решить задачу на алгоритмы и оценить сложность',
      'practice',
      30,
    ],
    ['Практика', 'Провести короткое пробное интервью', 'practice', 30],
  ],
  fullstack: [
    ['JavaScript', 'Повторить асинхронность и обработку ошибок', 'theory', 20],
    [
      'Frontend',
      'Собрать форму с валидацией и состояниями запроса',
      'practice',
      30,
    ],
    [
      'Backend',
      'Спроектировать REST endpoint для учебного плана',
      'practice',
      25,
    ],
    ['Базы данных', 'Разобрать связи, индексы и миграции', 'theory', 20],
    ['React', 'Повторить композицию и управление состоянием', 'theory', 20],
    [
      'Тестирование',
      'Покрыть API-клиент и UI-сценарий тестами',
      'practice',
      30,
    ],
    ['Архитектура', 'Нарисовать границы frontend и backend', 'practice', 25],
    [
      'Практика',
      'Решить задачу на алгоритмы и объяснить решение',
      'practice',
      30,
    ],
    ['Практика', 'Провести короткое пробное интервью', 'practice', 30],
  ],
}

function localDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00`)
  value.setDate(value.getDate() + days)
  return localDate(value)
}

function daysBetween(from: string, to: string): number {
  const start = new Date(`${from}T00:00:00`)
  const end = new Date(`${to}T00:00:00`)
  return Math.round((end.getTime() - start.getTime()) / 86_400_000)
}

function readPlan(): Plan {
  const stored = window.localStorage.getItem(demoStorageKey)
  if (!stored) throw new ApiError(404, 'План ещё не создан.')

  let value: unknown
  try {
    value = JSON.parse(stored)
  } catch (error) {
    throw new Error(
      'Локальные демо-данные повреждены. Очисти данные сайта и повтори попытку.',
      {
        cause: error,
      },
    )
  }
  return planSchema.parse(value)
}

function summarizePlan(goal: Goal, tasks: PlanTask[]): Plan {
  const totalTasks = tasks.length
  const completedTasks = tasks.filter((task) => task.completed).length
  const topicNames = [...new Set(tasks.map((task) => task.topic))]
  const topics = topicNames.map((topic) => {
    const topicTasks = tasks.filter((task) => task.topic === topic)
    const topicCompleted = topicTasks.filter((task) => task.completed).length
    return {
      topic,
      total_tasks: topicTasks.length,
      completed_tasks: topicCompleted,
      progress_percent: Math.round((topicCompleted / topicTasks.length) * 100),
    }
  })
  const today = localDate(new Date())
  return planSchema.parse({
    goal,
    topics,
    tasks,
    today: tasks.filter(
      (task) =>
        task.scheduled_date === today ||
        (task.scheduled_date < today && !task.completed),
    ),
    total_tasks: totalTasks,
    completed_tasks: completedTasks,
    progress_percent:
      totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100),
  })
}

function createPlan(input: GoalInput): Plan {
  const today = localDate(new Date())
  const goal = goalSchema.parse({
    ...input,
    updated_at: new Date().toISOString(),
    days_until_interview: daysBetween(today, input.interview_date),
  })
  let scheduledDate = today
  let minutesScheduled = 0
  const tasks = templates[input.role].map(
    ([topic, title, kind, minutes], index) => {
      if (
        minutesScheduled > 0 &&
        minutesScheduled + minutes > input.daily_minutes
      ) {
        scheduledDate = addDays(scheduledDate, 1)
        minutesScheduled = 0
      }
      minutesScheduled += minutes
      return planTaskSchema.parse({
        id: index + 1,
        topic,
        title,
        kind,
        estimated_minutes: minutes,
        scheduled_date: scheduledDate,
        completed: false,
        completed_at: null,
      })
    },
  )
  return summarizePlan(goal, tasks)
}

export function createDemoApi(): PlanApi {
  return {
    isDemo: true,
    async getPlan() {
      return readPlan()
    },
    async saveGoal(input) {
      const plan = createPlan(input)
      window.localStorage.setItem(demoStorageKey, JSON.stringify(plan))
      if (!plan.goal) throw new Error('Демо-план не содержит цель.')
      return plan.goal
    },
    async setTaskCompleted(id, completed) {
      const plan = readPlan()
      const task = plan.tasks.find((item) => item.id === id)
      if (!task) throw new ApiError(404, 'Задача не найдена.')
      const updatedTask = planTaskSchema.parse({
        ...task,
        completed,
        completed_at: completed ? new Date().toISOString() : null,
      })
      const tasks = plan.tasks.map((item) =>
        item.id === id ? updatedTask : item,
      )
      if (!plan.goal) throw new Error('В сохранённом демо-плане нет цели.')
      window.localStorage.setItem(
        demoStorageKey,
        JSON.stringify(summarizePlan(plan.goal, tasks)),
      )
      return updatedTask
    },
  }
}
