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

export interface PlanApi {
  readonly isDemo: boolean
  getPlan(signal?: AbortSignal): Promise<Plan>
  saveGoal(goal: GoalInput): Promise<Goal>
  setTaskCompleted(id: number, completed: boolean): Promise<PlanTask>
}

export type LearningPlanUser = NanoContext['user']

export interface LearningPlanProps {
  api: PlanApi
  user: LearningPlanUser
}
