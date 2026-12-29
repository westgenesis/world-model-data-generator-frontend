import { createFileRoute } from '@tanstack/react-router'
import { IngestTaskListPage } from '@/features/dataset/ingestion/IngestTaskListPage'

/** 数据接入任务列表页 */
export const Route = createFileRoute('/_app/dataset/ingestion/')({
  component: IngestTaskListPage,
})
