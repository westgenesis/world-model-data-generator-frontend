import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Input, Select } from 'antd'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import type { StorageSourceRecord } from '@/api/storage-sources'
import {
  STORAGE_SOURCES_QUERY_KEY,
  storageSourceListQueryOptions,
  testStorageSource,
  updateStorageSourceState,
} from '@/api/storage-sources'
import { FilterBar, FilterField } from '@/components/FilterBar'
import { PageHeader } from '@/components/PageHeader'
import type { EnabledState, StorageConnectivity, StorageSourceType } from '@/constants/enums'
import {
  EnabledState as EnabledStateEnum,
  StorageConnectivity as StorageConnectivityEnum,
  StorageSourceType as StorageSourceTypeEnum,
  StorageTestStage,
} from '@/constants/enums'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { useDrawerState } from '@/hooks/use-drawer-state'
import { useListParams } from '@/hooks/use-list-params'
import { getErrorMessage } from '@/lib/http'
import { StorageSourceDetailDrawer } from './components/StorageSourceDetailDrawer'
import { StorageSourceFormDrawer } from './components/StorageSourceFormDrawer'
import { StorageSourceTable } from './components/StorageSourceTable'

/** 存储源列表筛选条件 */
interface StorageSourceFilters {
  type?: StorageSourceType
  state?: EnabledState
  connectivity?: StorageConnectivity
  keyword: string
}

const INITIAL_FILTERS: StorageSourceFilters = { keyword: '' }

/** 平台存储源管理页面（接口：/v1/storage-sources） */
export const StorageSourceManagementPage = () => {
  const { message, modal } = App.useApp()
  const queryClient = useQueryClient()

  const { filters, setFilter, submit, reset, params, getPagination } =
    useListParams<StorageSourceFilters>(INITIAL_FILTERS, { manualSearch: true })

  const { data, isFetching } = useQuery(storageSourceListQueryOptions(params))

  const formDrawer = useDrawerState<StorageSourceRecord>()
  const detailDrawer = useDrawerState<StorageSourceRecord>()

  const [testingId, setTestingId] = useState<number | null>(null)
  const [togglingId, setTogglingId] = useState<number | null>(null)

  const toggleStateMutation = useActionMutation({
    mutationFn: async (source: StorageSourceRecord) => {
      setTogglingId(source.id)
      const nextState: EnabledState = source.state === 'enabled' ? 'disabled' : 'enabled'
      try {
        return await updateStorageSourceState(source.id, nextState)
      } finally {
        setTogglingId(null)
      }
    },
    successMessage: (_, source) =>
      source.state === 'enabled'
        ? `存储源「${source.name}」已停用`
        : `存储源「${source.name}」已启用`,
    invalidateKeys: [STORAGE_SOURCES_QUERY_KEY],
  })

  const testMutation = useMutation({
    mutationFn: async (source: StorageSourceRecord) => {
      setTestingId(source.id)
      try {
        return await testStorageSource(source.id)
      } finally {
        setTestingId(null)
      }
    },
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: STORAGE_SOURCES_QUERY_KEY })
      if (updated.connectivity_status === 'healthy') {
        message.success(`存储源「${updated.name}」连通正常`)
        return
      }
      const stagePrefix = updated.last_test_stage
        ? `（${StorageTestStage.getLabel(updated.last_test_stage)}）`
        : ''
      const reason = updated.last_test_message ? `：${updated.last_test_message}` : ''
      message.warning(`存储源「${updated.name}」连接异常${stagePrefix}${reason}`)
    },
    onError: (error) => {
      message.error(getErrorMessage(error, '连通测试失败，请稍后重试'))
    },
  })

  /**
   * 启停存储源：停用前二次确认，启用直接执行
   * @param source - 目标存储源
   */
  const handleToggleState = (source: StorageSourceRecord) => {
    if (source.state === 'disabled') {
      toggleStateMutation.mutate(source)
      return
    }
    modal.confirm({
      title: `停用存储源「${source.name}」？`,
      content: source.is_default
        ? '该存储源当前为平台默认存储源。停用后不影响已创建的接入任务，但新建对象存储接入及本地数据包上传将无法使用该存储源。'
        : '停用后不影响已创建的接入任务，仅在新建接入任务的存储源下拉列表中不再出现。',
      okText: '停用',
      okButtonProps: { danger: true },
      onOk: () => toggleStateMutation.mutateAsync(source),
    })
  }

  return (
    <>
      <PageHeader
        title="存储源管理"
        description="登记并维护平台可用的对象存储源。新建接入任务时仅「启用」且「连通正常」的存储源可选；默认存储源用于本地数据包上传。"
        extra={
          <Button
            type="primary"
            icon={<Plus size={16} strokeWidth={1.75} />}
            onClick={() => formDrawer.show()}
          >
            新建存储源
          </Button>
        }
      />

      <Alert
        type="info"
        showIcon
        className="mb-4!"
        title="停用存储源不影响已创建的接入任务，仅在新建任务的下拉列表中不再出现；修改凭据或接入地址后请重新执行连通性测试。"
      />

      <FilterBar onSearch={submit} onReset={reset}>
        <FilterField label="类型">
          <Select
            className="w-32"
            placeholder="全部"
            allowClear
            value={filters.type}
            onChange={(value) => setFilter('type', value)}
            options={StorageSourceTypeEnum.options}
          />
        </FilterField>
        <FilterField label="状态">
          <Select
            className="w-32"
            placeholder="全部"
            allowClear
            value={filters.state}
            onChange={(value) => setFilter('state', value)}
            options={EnabledStateEnum.options}
          />
        </FilterField>
        <FilterField label="连通状态">
          <Select
            className="w-32"
            placeholder="全部"
            allowClear
            value={filters.connectivity}
            onChange={(value) => setFilter('connectivity', value)}
            options={StorageConnectivityEnum.options}
          />
        </FilterField>
        <FilterField label="关键词">
          <Input
            className="w-56"
            placeholder="存储源名称"
            allowClear
            maxLength={64}
            value={filters.keyword}
            onChange={(event) => setFilter('keyword', event.target.value)}
            onPressEnter={submit}
          />
        </FilterField>
      </FilterBar>

      <StorageSourceTable
        data={data?.items ?? []}
        loading={isFetching}
        pagination={getPagination(data?.total)}
        testingId={testingId}
        togglingId={togglingId}
        onView={detailDrawer.show}
        onEdit={formDrawer.show}
        onTest={(source) => testMutation.mutate(source)}
        onToggleState={handleToggleState}
      />

      <StorageSourceFormDrawer
        open={formDrawer.open}
        source={formDrawer.record}
        onClose={formDrawer.close}
      />

      <StorageSourceDetailDrawer
        open={detailDrawer.open}
        source={detailDrawer.record}
        testing={Boolean(detailDrawer.record && testingId === detailDrawer.record.id)}
        onClose={detailDrawer.close}
        onEdit={formDrawer.show}
        onTest={(source) => testMutation.mutate(source)}
      />
    </>
  )
}
