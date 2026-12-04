import { createFileRoute } from '@tanstack/react-router'
import { AlertManagementPage } from '@/features/user-service/alerts/AlertManagementPage'

export const Route = createFileRoute('/_app/user-service/alerts')({
  component: AlertManagementPage,
})
