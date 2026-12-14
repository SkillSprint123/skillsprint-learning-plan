import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ApiError, getErrorMessage, isNotFoundError } from './errors'
import { goalInputSchema } from './schemas'
import type { GoalInput, LearningPlanProps, Plan, PlanTask } from './types'
import { createLearningPlanStyles, useCss } from './styles'

type LoadState =
  | { status: 'loading' }
  | { status: 'setup'; plan?: Plan }
  | { status: 'failed'; message: string }
  | { status: 'ready'; plan: Plan }

const defaultGoal: GoalInput = {
  role: 'frontend',
  current_level: 'junior',
  target_level: 'middle',
  interview_date: '',
  daily_minutes: 60,
}

const roleOptions: { value: GoalInput['role']; label: string }[] = [
  { value: 'frontend', label: 'Frontend Developer' },
  { value: 'backend', label: 'Backend Developer' },
  { value: 'fullstack', label: 'Fullstack Developer' },
]

const levelOptions: { value: GoalInput['current_level']; label: string }[] = [
  { value: 'junior', label: 'Junior' },
  { value: 'middle', label: 'Middle' },
  { value: 'senior', label: 'Senior' },
]

const roleLabels: Record<GoalInput['role'], string> = {
  frontend: 'Frontend Developer',
  backend: 'Backend Developer',
  fullstack: 'Fullstack Developer',
}

const topicDescriptions: Record<string, string> = {
  javascript: 'Замыкания, прототипы, асинхронность',
  react: 'Хуки, рендеринг, управление состоянием',
  typescript: 'Типы, generics и безопасная работа с данными',
  'html и css': 'Доступность, семантика и адаптивная вёрстка',
  архитектура: 'Микрофронтенды, API и границы модулей',
  практика: 'Задачи и пробные вопросы для закрепления',
}

const levelOrder: Record<GoalInput['current_level'], number> = {
  junior: 1,
  middle: 2,
  senior: 3,
}

function localDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function tomorrow(): string {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  return localDate(date)
}

function dispatchProgressUpdated() {
  window.dispatchEvent(new Event('skillsprint:progress'))
}

function dateLabel(value: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${value}T00:00:00`))
}

function minutesLabel(value: number): string {
  if (value < 60) return `${value} мин`
  const hours = Math.floor(value / 60)
  const minutes = value % 60
  return minutes === 0 ? `${hours} ч` : `${hours} ч ${minutes} мин`
}

function pluralForm(
  value: number,
  forms: readonly [one: string, few: string, many: string],
): string {
  const absolute = Math.abs(value)
  const lastTwo = absolute % 100
  const last = absolute % 10
  if (lastTwo >= 11 && lastTwo <= 14) return forms[2]
  if (last === 1) return forms[0]
  if (last >= 2 && last <= 4) return forms[1]
  return forms[2]
}

function daysUntilLabel(days: number): string {
  if (days < 0) return 'Дата собеседования прошла'
  if (days === 0) return 'Собеседование сегодня'
  if (days === 1) return 'Остался 1 день'
  return `Осталось ${days} ${pluralForm(days, ['день', 'дня', 'дней'])}`
}

function levelLabel(value: GoalInput['current_level']): string {
  return levelOptions.find((option) => option.value === value)?.label ?? value
}

function topicProgress(tasks: PlanTask[], topic: string): number {
  const topicTasks = tasks.filter((task) => task.topic === topic)
  if (topicTasks.length === 0) return 0
  return Math.round(
    (topicTasks.filter((task) => task.completed).length / topicTasks.length) *
      100,
  )
}

function updatePlan(plan: Plan, updatedTask: PlanTask): Plan {
  const tasks = plan.tasks.map((task) =>
    task.id === updatedTask.id ? updatedTask : task,
  )
  const completedTasks = tasks.filter((task) => task.completed).length
  const today = localDate(new Date())
  const topics = plan.topics.map((topic) => {
    const topicTasks = tasks.filter((task) => task.topic === topic.topic)
    const topicCompleted = topicTasks.filter((task) => task.completed).length
    return {
      ...topic,
      total_tasks: topicTasks.length,
      completed_tasks: topicCompleted,
      progress_percent:
        topicTasks.length === 0
          ? 0
          : Math.round((topicCompleted / topicTasks.length) * 100),
    }
  })

  return {
    ...plan,
    tasks,
    today: tasks.filter(
      (task) =>
        task.scheduled_date === today ||
        (task.scheduled_date < today && !task.completed),
    ),
    topics,
    completed_tasks: completedTasks,
    progress_percent:
      tasks.length === 0
        ? 0
        : Math.round((completedTasks / tasks.length) * 100),
  }
}

function GoalForm({
  initialGoal,
  saving,
  onSave,
  onCancel,
}: {
  initialGoal: GoalInput
  saving: boolean
  onSave(goal: GoalInput): Promise<void>
  onCancel?: () => void
}) {
  const css = useCss()
  const styles = useMemo(() => createLearningPlanStyles(css), [css])
  const [values, setValues] = useState(initialGoal)
  const [error, setError] = useState('')

  function update<K extends keyof GoalInput>(key: K, value: GoalInput[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!values.interview_date) {
      setError('Укажи дату собеседования.')
      return
    }
    const result = goalInputSchema.safeParse({
      ...values,
      daily_minutes: Number(values.daily_minutes),
    })
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Проверь данные цели.')
      return
    }
    if (result.data.interview_date <= localDate(new Date())) {
      setError('Выбери дату собеседования не раньше завтрашнего дня.')
      return
    }

    setError('')
    try {
      await onSave(result.data)
    } catch (saveError) {
      setError(getErrorMessage(saveError))
    }
  }

  return (
    <form
      className={styles.formCard}
      aria-label="Настройки цели подготовки"
      onSubmit={submit}
      noValidate
    >
      <div className={styles.formGrid}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="goal-role">
            Роль
          </label>
          <select
            className={styles.select}
            id="goal-role"
            onChange={(event) =>
              update('role', event.currentTarget.value as GoalInput['role'])
            }
            value={values.role}
          >
            {roleOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="current-level">
            Уровень
          </label>
          <div className={styles.levelPair} role="group" aria-label="Уровень">
            <select
              className={styles.select}
              id="current-level"
              aria-label="Текущий уровень"
              onChange={(event) => {
                const currentLevel = event.currentTarget
                  .value as GoalInput['current_level']
                setValues((current) => ({
                  ...current,
                  current_level: currentLevel,
                  target_level:
                    levelOrder[current.target_level] < levelOrder[currentLevel]
                      ? currentLevel
                      : current.target_level,
                }))
                setError('')
              }}
              value={values.current_level}
            >
              {levelOptions.map((level) => (
                <option key={level.value} value={level.value}>
                  {level.label}
                </option>
              ))}
            </select>
            <span className={styles.levelArrow} aria-hidden="true">
              →
            </span>
            <select
              className={styles.select}
              id="target-level"
              aria-label="Целевой уровень"
              onChange={(event) =>
                update(
                  'target_level',
                  event.currentTarget.value as GoalInput['target_level'],
                )
              }
              value={values.target_level}
            >
              {levelOptions
                .filter(
                  (level) =>
                    levelOrder[level.value] >= levelOrder[values.current_level],
                )
                .map((level) => (
                  <option key={level.value} value={level.value}>
                    {level.label}
                  </option>
                ))}
            </select>
          </div>
        </div>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="interview-date">
            Дата собеседования
          </label>
          <input
            className={styles.dateInput}
            id="interview-date"
            min={tomorrow()}
            onChange={(event) =>
              update('interview_date', event.currentTarget.value)
            }
            required
            type="date"
            value={values.interview_date}
          />
        </div>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="daily-minutes">
            Время в день
          </label>
          <div className={styles.numberField}>
            <input
              className={styles.numberInput}
              id="daily-minutes"
              max={480}
              min={5}
              onChange={(event) =>
                update('daily_minutes', Number(event.currentTarget.value))
              }
              step={5}
              type="number"
              value={values.daily_minutes}
            />
            <span className={styles.numberSuffix}>минут</span>
          </div>
        </div>
      </div>

      {error && (
        <p className={styles.formError} role="alert">
          {error}
        </p>
      )}
      <div className={styles.formActions}>
        {onCancel && (
          <button
            className={styles.secondaryButton}
            disabled={saving}
            onClick={onCancel}
            type="button"
          >
            Отмена
          </button>
        )}
        <button
          className={styles.primaryButton}
          disabled={saving}
          type="submit"
        >
          {saving ? 'Сохраняем…' : 'Сохранить цель'}
          {!saving && (
            <svg
              aria-hidden="true"
              fill="none"
              height="14"
              viewBox="0 0 16 16"
              width="14"
            >
              <path
                d="m3.5 8.2 2.8 2.7 6.2-6"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
            </svg>
          )}
        </button>
      </div>
    </form>
  )
}

function TaskRow({
  task,
  pending,
  onToggle,
  styles,
  practiceAction,
}: {
  task: PlanTask
  pending: boolean
  onToggle(task: PlanTask): void
  styles: ReturnType<typeof createLearningPlanStyles>
  practiceAction?: ReactNode
}) {
  const action = task.completed
    ? 'Отметить невыполненной'
    : 'Отметить выполненной'
  const kindLabel =
    task.kind === 'practice'
      ? 'Практика'
      : task.kind === 'theory'
        ? 'Теория'
        : task.kind

  return (
    <div className={styles.taskRow} data-completed={task.completed}>
      <button
        aria-label={`${action}: ${task.title}`}
        aria-pressed={task.completed}
        className={styles.taskToggle}
        disabled={pending}
        onClick={() => onToggle(task)}
        type="button"
      >
        {task.completed ? (
          <svg
            aria-hidden="true"
            fill="none"
            height="14"
            viewBox="0 0 16 16"
            width="14"
          >
            <path
              d="m3.5 8.2 2.8 2.7 6.2-6"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
        ) : null}
      </button>
      <div className={styles.taskBody}>
        <span className={styles.taskTitle} data-completed={task.completed}>
          {task.title}
        </span>
        <span className={styles.taskMeta}>
          <span className={styles.taskKind}>{kindLabel}</span>
          {dateLabel(task.scheduled_date)}
        </span>
      </div>
      <span className={styles.taskTime}>
        {minutesLabel(task.estimated_minutes)}
      </span>
      {practiceAction}
    </div>
  )
}

function LoadingPanel({
  styles,
  message,
}: {
  styles: ReturnType<typeof createLearningPlanStyles>
  message: string
}) {
  return (
    <div className={styles.statusPanel} role="status">
      <span aria-hidden="true" className={styles.spinner} />
      <p>{message}</p>
    </div>
  )
}

export function LearningPlanApp({ api, user, openTrainer }: LearningPlanProps) {
  const css = useCss()
  const styles = useMemo(() => createLearningPlanStyles(css), [css])
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [editing, setEditing] = useState(false)
  const [savingGoal, setSavingGoal] = useState(false)
  const [pendingTaskIds, setPendingTaskIds] = useState<Set<number>>(
    () => new Set(),
  )
  const [taskError, setTaskError] = useState('')
  const [practicingTaskId, setPracticingTaskId] = useState<number>()
  const practiceRequest = useRef<AbortController | null>(null)
  const [openTopic, setOpenTopic] = useState<string | null>(null)

  const loadPlan = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const plan = await api.getPlan(signal)
        if (signal?.aborted) return
        if (!plan.goal) {
          setState({ status: 'setup', plan })
          setTaskError('')
          return
        }
        setState({ status: 'ready', plan })
        setOpenTopic((current) =>
          plan.topics.some((topic) => topic.topic === current)
            ? current
            : (plan.topics[0]?.topic ?? null),
        )
        setTaskError('')
      } catch (error) {
        if (signal?.aborted) return
        if (isNotFoundError(error)) {
          if (api.isDemo) {
            setState({ status: 'setup' })
          } else {
            setState({
              status: 'failed',
              message:
                'Не удалось загрузить план: маршрут GET /plan не найден. Проверь режим API и адрес backend.',
            })
          }
          return
        }
        setState({ status: 'failed', message: getErrorMessage(error) })
      }
    },
    [api],
  )

  useEffect(() => {
    const controller = new AbortController()
    void loadPlan(controller.signal)
    return () => controller.abort()
  }, [loadPlan])

  useEffect(() => () => practiceRequest.current?.abort(), [api])

  const saveGoal = useCallback(
    async (goal: GoalInput) => {
      setSavingGoal(true)
      try {
        await api.saveGoal(goal)
        dispatchProgressUpdated()
        const plan = await api.getPlan()
        if (!plan.goal) throw new Error('Сохранённая цель не найдена в плане.')
        setState({ status: 'ready', plan })
        setEditing(false)
        setTaskError('')
      } finally {
        setSavingGoal(false)
      }
    },
    [api],
  )

  const toggleTask = useCallback(
    async (task: PlanTask) => {
      setTaskError('')
      setPendingTaskIds((current) => new Set(current).add(task.id))
      try {
        const updatedTask = await api.setTaskCompleted(task.id, !task.completed)
        dispatchProgressUpdated()
        setState((current) =>
          (current.status === 'ready' || current.status === 'setup') &&
          current.plan
            ? { ...current, plan: updatePlan(current.plan, updatedTask) }
            : current,
        )
      } catch (error) {
        setTaskError(getErrorMessage(error))
      } finally {
        setPendingTaskIds((current) => {
          const next = new Set(current)
          next.delete(task.id)
          return next
        })
      }
    },
    [api],
  )

  const plan = state.status === 'ready' ? state.plan : null
  const savedTasks = state.status === 'setup' ? state.plan?.tasks : undefined
  const savedTasksTitle = useId()
  const lastScheduledDate = plan?.tasks.reduce(
    (latest, task) =>
      task.scheduled_date > latest ? task.scheduled_date : latest,
    '',
  )
  const scheduleExtendsPastGoal =
    Boolean(plan?.goal) &&
    lastScheduledDate !== undefined &&
    lastScheduledDate.length > 0 &&
    lastScheduledDate > (plan?.goal?.interview_date ?? '')
  const initialGoal = useMemo<GoalInput>(() => {
    if (!plan?.goal) return defaultGoal
    return {
      role: plan.goal.role,
      current_level: plan.goal.current_level,
      target_level: plan.goal.target_level,
      interview_date: plan.goal.interview_date,
      daily_minutes: plan.goal.daily_minutes,
    }
  }, [plan?.goal])

  const shouldShowForm = state.status === 'setup' || (plan !== null && editing)
  const firstName = user?.displayName.trim().split(/\s+/)[0]

  async function trainTopic(task: PlanTask) {
    if (!openTrainer || !api.startPractice || practiceRequest.current) return
    const topic = task.topic
    const difficulty = plan?.goal?.current_level
    if (!difficulty) {
      openTrainer({ topic })
      return
    }

    const controller = new AbortController()
    practiceRequest.current = controller
    setTaskError('')
    setPracticingTaskId(task.id)
    try {
      const { id } = await api.startPractice(
        { topic, difficulty },
        controller.signal,
      )
      if (!controller.signal.aborted)
        openTrainer({ topic, difficulty, sessionId: id })
    } catch (error) {
      if (!controller.signal.aborted) {
        setTaskError(
          error instanceof ApiError && error.status === 503
            ? 'AI не смог подготовить вопросы. Попробуй запустить тренажёр ещё раз.'
            : getErrorMessage(error),
        )
      }
    } finally {
      if (practiceRequest.current === controller) practiceRequest.current = null
      if (!controller.signal.aborted) setPracticingTaskId(undefined)
    }
  }

  function renderTask(task: PlanTask) {
    const launching = practicingTaskId === task.id
    return (
      <TaskRow
        key={task.id}
        onToggle={(value) => void toggleTask(value)}
        pending={pendingTaskIds.has(task.id)}
        styles={styles}
        task={task}
        practiceAction={
          task.from_review && openTrainer && api.startPractice ? (
            <button
              type="button"
              className={styles.taskPractice}
              aria-label={`Запустить тренажёр по теме «${task.topic}»`}
              aria-busy={launching}
              disabled={practicingTaskId !== undefined}
              onClick={() => void trainTopic(task)}
            >
              {launching ? 'Генерируем вопросы…' : 'Запустить тренажёр'}
            </button>
          ) : undefined
        }
      />
    )
  }

  return (
    <div className={styles.root}>
      <div className={styles.container}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>SkillSprint · Обучение</span>
            <h1 className={styles.title}>План подготовки</h1>
            <p className={styles.subtitle}>
              {shouldShowForm
                ? 'Настрой цель, чтобы сформировать персональный маршрут подготовки.'
                : `Уверенно двигайся к цели — шаг за шагом${firstName ? `, ${firstName}` : ''}.`}
            </p>
          </div>
          {plan && !editing && (
            <button
              className={styles.secondaryButton}
              onClick={() => setEditing(true)}
              type="button"
            >
              Изменить цель
            </button>
          )}
        </header>

        {savedTasks && savedTasks.length > 0 && (
          <section className={styles.panel} aria-labelledby={savedTasksTitle}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle} id={savedTasksTitle}>
                Темы на повторение
              </h2>
            </div>
            {taskError && (
              <p className={styles.notice} role="alert">
                {taskError}
              </p>
            )}
            <div className={styles.taskList}>{savedTasks.map(renderTask)}</div>
          </section>
        )}

        {shouldShowForm && (
          <GoalForm
            initialGoal={initialGoal}
            onCancel={plan ? () => setEditing(false) : undefined}
            onSave={saveGoal}
            saving={savingGoal}
          />
        )}

        {!shouldShowForm && state.status === 'loading' && (
          <LoadingPanel message="Загружаем твой план…" styles={styles} />
        )}

        {!shouldShowForm && state.status === 'failed' && (
          <div className={styles.statusPanel} role="alert">
            <p>{state.message}</p>
            <button
              className={styles.primaryButton}
              onClick={() => void loadPlan()}
              type="button"
            >
              Повторить загрузку
            </button>
          </div>
        )}

        {plan && !editing && (
          <>
            <section className={styles.hero} aria-label="Цель и общий прогресс">
              <div>
                <span className={styles.heroEyebrow}>ТВОЙ ПЛАН ОБУЧЕНИЯ</span>
                <h2 className={styles.heroTitle}>Твой маршрут к цели</h2>
                <p className={styles.heroText}>
                  {roleLabels[plan.goal?.role ?? 'frontend']} ·{' '}
                  {levelLabel(plan.goal?.current_level ?? 'junior')} →{' '}
                  {levelLabel(plan.goal?.target_level ?? 'middle')}
                </p>
                <div className={styles.goalFacts}>
                  {daysUntilLabel(plan.goal?.days_until_interview ?? 0)} ·{' '}
                  {plan.goal?.daily_minutes ?? 0} минут в день · собеседование{' '}
                  {plan.goal ? dateLabel(plan.goal.interview_date) : ''}
                </div>
                <div className={styles.heroActions}>
                  <a className={styles.heroLink} href="#today-title">
                    К занятиям на сегодня
                  </a>
                  <span className={styles.goalFacts}>
                    {plan.topics.length}{' '}
                    {pluralForm(plan.topics.length, ['тема', 'темы', 'тем'])} ·{' '}
                    {plan.total_tasks}{' '}
                    {pluralForm(plan.total_tasks, [
                      'задача',
                      'задачи',
                      'задач',
                    ])}
                  </span>
                </div>
              </div>
              <div
                className={styles.ring}
                role="img"
                aria-label={`Выполнено ${Math.round(plan.progress_percent)} процентов плана`}
              >
                <svg className={styles.ringSvg} viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    fill="none"
                    r="42"
                    stroke="rgba(46,112,178,0.14)"
                    strokeWidth="8"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    fill="none"
                    r="42"
                    stroke="#2e70b2"
                    strokeDasharray={`${(Math.round(plan.progress_percent) / 100) * 263.9} 263.9`}
                    strokeLinecap="round"
                    strokeWidth="8"
                  />
                </svg>
                <span className={styles.ringValue}>
                  {Math.round(plan.progress_percent)}%
                </span>
                <span className={styles.ringCaption}>готово</span>
              </div>
            </section>

            {scheduleExtendsPastGoal && (
              <aside className={styles.deadlineWarning} role="status">
                <span>
                  <strong>Часть плана выходит за дату собеседования</strong>
                  Последняя задача запланирована на{' '}
                  {lastScheduledDate ? dateLabel(lastScheduledDate) : ''} —
                  увеличь время подготовки в день или перенеси дату цели.
                </span>
                <button
                  className={styles.secondaryButton}
                  onClick={() => setEditing(true)}
                  type="button"
                >
                  Настроить цель
                </button>
              </aside>
            )}

            {taskError && (
              <p className={styles.notice} role="alert">
                {taskError}
              </p>
            )}

            <div className={styles.contentGrid}>
              <section className={styles.panel} aria-labelledby="topics-title">
                <div className={styles.panelHeader}>
                  <div>
                    <h2 className={styles.panelTitle} id="topics-title">
                      Темы маршрута
                    </h2>
                    <p className={styles.panelDescription}>
                      Открывай тему, чтобы посмотреть задачи и прогресс
                    </p>
                  </div>
                </div>
                {plan.topics.length > 0 ? (
                  <div className={styles.topicList}>
                    {plan.topics.map((topic) => {
                      const topicTasks = plan.tasks.filter(
                        (task) => task.topic === topic.topic,
                      )
                      const percent = topicProgress(plan.tasks, topic.topic)
                      return (
                        <details
                          className={styles.topic}
                          key={topic.topic}
                          onToggle={(event) => {
                            if (event.currentTarget.open) {
                              setOpenTopic(topic.topic)
                            } else if (openTopic === topic.topic) {
                              setOpenTopic(null)
                            }
                          }}
                          open={openTopic === topic.topic}
                        >
                          <summary className={styles.topicSummary}>
                            <span
                              className={styles.topicIcon}
                              aria-hidden="true"
                            >
                              {topic.topic
                                .slice(0, 2)
                                .toLocaleUpperCase('ru-RU')}
                            </span>
                            <span className={styles.topicInfo}>
                              <span className={styles.topicName}>
                                {topic.topic}
                              </span>
                              <span className={styles.topicDescription}>
                                {topicDescriptions[
                                  topic.topic.toLocaleLowerCase('ru-RU')
                                ] ??
                                  `${topic.total_tasks} ${pluralForm(topic.total_tasks, ['задача', 'задачи', 'задач'])} в плане`}
                              </span>
                            </span>
                            <span className={styles.topicPercent}>
                              {percent}%
                            </span>
                            <span
                              className={styles.topicProgress}
                              aria-label={`Прогресс темы ${topic.topic}: ${percent}%`}
                              role="progressbar"
                              aria-valuemax={100}
                              aria-valuemin={0}
                              aria-valuenow={percent}
                            >
                              <span style={{ width: `${percent}%` }} />
                            </span>
                          </summary>
                          <div className={styles.topicTasks}>
                            {topicTasks.map(renderTask)}
                          </div>
                        </details>
                      )
                    })}
                  </div>
                ) : (
                  <div className={styles.emptyToday}>
                    <strong>Пока нет тем</strong>
                    <span>
                      Измени цель, чтобы сформировать план подготовки.
                    </span>
                  </div>
                )}
              </section>

              <section className={styles.panel} aria-labelledby="today-title">
                <div className={styles.panelHeader}>
                  <div>
                    <h2 className={styles.panelTitle} id="today-title">
                      Сегодня
                    </h2>
                    <p className={styles.panelDescription}>
                      {plan.today.length
                        ? `${plan.today.length} ${pluralForm(plan.today.length, ['задача', 'задачи', 'задач'])} · ${minutesLabel(plan.today.reduce((total, task) => total + task.estimated_minutes, 0))}`
                        : 'Твой план на этот день'}
                    </p>
                  </div>
                  <span className={styles.todayBadge}>
                    {new Intl.DateTimeFormat('ru-RU', {
                      day: 'numeric',
                      month: 'short',
                    }).format(new Date())}
                  </span>
                </div>
                {plan.today.length > 0 ? (
                  <>
                    <div className={styles.taskList}>
                      {plan.today.map(renderTask)}
                    </div>
                    <a className={styles.todayFooter} href="#topics-title">
                      Все темы <span aria-hidden="true">→</span>
                    </a>
                  </>
                ) : (
                  <div className={styles.emptyToday}>
                    <strong>На сегодня всё выполнено</strong>
                    <span>
                      Отличная работа — можно продолжить любую тему ниже.
                    </span>
                  </div>
                )}
              </section>
            </div>
            <footer className={styles.footer}>
              <span>
                Выполнено {plan.completed_tasks} из {plan.total_tasks} задач
              </span>
              <span>
                План рассчитан на {plan.goal?.daily_minutes ?? 0} минут в день
              </span>
            </footer>
          </>
        )}
      </div>
    </div>
  )
}
