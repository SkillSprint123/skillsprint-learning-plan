import type { NanoContext } from '@skillsprint/contracts'
import type {
  goalInputSchema,
  goalSchema,
  planSchema,
  planTaskSchema,
} from './schemas'

export type Goal = ReturnType<typeof goalSchema.parse>
export type GoalInput = ReturnType<typeof goalInputSchema.parse>
export type Plan = ReturnType<typeof planSchema.parse>
export type PlanTask = ReturnType<typeof planTaskSchema.parse>

type PracticeSettings = { topic: string; difficulty: Goal['current_level'] }
export type PracticeLaunch = {
  topic: string
  difficulty?: Goal['current_level']
  sessionId?: number
}

export interface PlanApi {
  readonly isDemo: boolean
  getPlan(signal?: AbortSignal): Promise<Plan>
  saveGoal(goal: GoalInput): Promise<Goal>
  setTaskCompleted(id: number, completed: boolean): Promise<PlanTask>
  startPractice?(
    settings: PracticeSettings,
    signal: AbortSignal,
  ): Promise<{ id: number }>
}

export type LearningPlanUser = NanoContext['user']

export interface LearningPlanProps {
  api: PlanApi
  user: LearningPlanUser
  openTrainer?(launch: PracticeLaunch): void
}
