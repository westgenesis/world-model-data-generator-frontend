import { createFileRoute } from '@tanstack/react-router'
import { TaskDetailPage } from '@/features/data-gen/tasks/TaskDetailPage'

export const Route = createFileRoute('/_app/data-gen/tasks/$taskId')({
  component: TaskDetailPage,
})
