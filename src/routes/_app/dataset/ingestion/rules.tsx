import { createFileRoute } from '@tanstack/react-router'
import { IngestRulePage } from '@/features/dataset/ingestion/IngestRulePage'

/** 项目接入规则配置页 */
export const Route = createFileRoute('/_app/dataset/ingestion/rules')({
  component: IngestRulePage,
})
