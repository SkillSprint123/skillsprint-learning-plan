import { z } from 'zod'

const levelSchema = z.enum(['junior', 'middle', 'senior'])
const countSchema = z.number().int().nonnegative()
const roleSchema = z.enum(['frontend', 'backend', 'fullstack'])

export const goalSchema = z.object({
  role: roleSchema,
  current_level: levelSchema,
  target_level: levelSchema,
  interview_date: z.string().date(),
  daily_minutes: z.number().int().min(5).max(480),
  updated_at: z.string(),
  days_until_interview: z.number().int(),
})

export const goalInputSchema = z
  .object({
    role: roleSchema,
    current_level: levelSchema,
    target_level: levelSchema,
    interview_date: z.string().date(),
    daily_minutes: z.number().int().min(5).max(480),
  })
  .superRefine((goal, context) => {
    const levelOrder = { junior: 1, middle: 2, senior: 3 }
    if (levelOrder[goal.target_level] < levelOrder[goal.current_level]) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Целевой уровень не может быть ниже текущего.',
        path: ['target_level'],
      })
    }
  })

export const planTaskSchema = z.object({
  id: z.number().int().positive().safe(),
  topic: z.string().min(1),
  title: z.string().min(1),
  kind: z.string().min(1),
  estimated_minutes: z.number().int().positive(),
  scheduled_date: z.string().date(),
  completed: z.boolean(),
  completed_at: z.string().nullable(),
  from_review: z.boolean().optional(),
})

export const launchedPracticeSchema = z.object({
  id: z.number().int().positive().safe(),
})

export const planTopicSchema = z.object({
  topic: z.string().min(1),
  total_tasks: countSchema,
  completed_tasks: countSchema,
  progress_percent: z.number().min(0).max(100),
})

export const planSchema = z.object({
  goal: goalSchema.nullable(),
  topics: z.array(planTopicSchema),
  tasks: z.array(planTaskSchema),
  today: z.array(planTaskSchema),
  total_tasks: countSchema,
  completed_tasks: countSchema,
  progress_percent: z.number().min(0).max(100),
})
