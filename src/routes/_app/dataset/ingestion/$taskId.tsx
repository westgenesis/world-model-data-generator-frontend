import { createFileRoute } from '@tanstack/react-router'
import { IngestTaskDetailPage } from '@/features/dataset/ingestion/IngestTaskDetailPage'

/** 数据接入任务详情页 */
export const Route = createFileRoute('/_app/dataset/ingestion/$taskId')({
  component: IngestTaskDetailPage,
})
