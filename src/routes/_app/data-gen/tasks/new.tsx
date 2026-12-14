import { createFileRoute } from '@tanstack/react-router'
import { TaskCreatePage } from '@/features/data-gen/tasks/create/TaskCreatePage'

export const Route = createFileRoute('/_app/data-gen/tasks/new')({
  component: TaskCreatePage,
})
