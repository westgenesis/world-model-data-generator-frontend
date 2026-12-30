import { createFileRoute } from '@tanstack/react-router'
import { StorageSourceManagementPage } from '@/features/user-service/storage-sources/StorageSourceManagementPage'

export const Route = createFileRoute('/_app/user-service/storage-sources')({
  component: StorageSourceManagementPage,
})
