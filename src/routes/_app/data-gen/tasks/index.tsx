import { createFileRoute } from '@tanstack/react-router'
import { TaskListPage } from '@/features/data-gen/tasks/TaskListPage'

export const Route = createFileRoute('/_app/data-gen/tasks/')({
  component: TaskListPage,
})
