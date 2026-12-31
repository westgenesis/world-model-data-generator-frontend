import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Input, Select } from 'antd'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import type { StorageSourceRecord } from '@/api/storage-sources'
import {
  deleteStorageSource,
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
import { PERMISSION } from '@/constants/permissions'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { useDrawerState } from '@/hooks/use-drawer-state'
import { useListParams } from '@/hooks/use-list-params'
import { usePermissions } from '@/hooks/use-permissions'
import { getErrorMessage, parseApiError } from '@/lib/http'
import { StorageSourceDetailDrawer } from './components/StorageSourceDetailDrawer'
import { StorageSourceFormDrawer } from './components/StorageSourceFormDrawer'
import { StorageSourceTable } from './components/StorageSourceTable'
import { formatStorageSourceDeleteError } from './storage-source-error'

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
  const { has } = usePermissions()
  const canDelete = has(PERMISSION.storageSourceDelete)

  const { filters, setFilter, submit, reset, params, getPagination } =
    useListParams<StorageSourceFilters>(INITIAL_FILTERS, { manualSearch: true })

  const { data, isFetching } = useQuery(storageSourceListQueryOptions(params))

  const formDrawer = useDrawerState<StorageSourceRecord>()
  const detailDrawer = useDrawerState<StorageSourceRecord>()

  const [testingId, setTestingId] = useState<number | null>(null)
  const [togglingId, setTogglingId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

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

  const deleteMutation = useMutation({
    mutationFn: async (source: StorageSourceRecord) => {
      setDeletingId(source.id)
      try {
        await deleteStorageSource(source.id)
      } finally {
        setDeletingId(null)
      }
    },
    onSuccess: async (_, source) => {
      message.success(`存储源「${source.name}」已删除`)
      if (detailDrawer.record?.id === source.id) {
        detailDrawer.close()
      }
      await queryClient.invalidateQueries({ queryKey: STORAGE_SOURCES_QUERY_KEY })
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      message.error(formatStorageSourceDeleteError(error))
      if (parsed.status === 404 || parsed.status === 409) {
        void queryClient.invalidateQueries({ queryKey: STORAGE_SOURCES_QUERY_KEY })
      }
    },
  })

  /**
   * 删除已停用且非默认的存储源：二次确认并明确说明不删除桶内数据
   * @param source - 目标存储源
   */
  const handleDelete = (source: StorageSourceRecord) => {
    modal.confirm({
      title: `删除存储源「${source.name}」？`,
      content:
        '仅删除平台内的存储源配置，绝不会删除对象存储桶中的业务数据。删除前需确保该源为非默认、已停用且无接入任务或文件引用，删除后不可恢复。',
      okText: '确认删除',
      okButtonProps: { danger: true },
      onOk: () => deleteMutation.mutateAsync(source).catch(() => undefined),
    })
  }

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
        title="停用存储源不影响已创建的接入任务，仅在新建任务的下拉列表中不再出现；删除前需先停用并确认非默认源且无任务/文件引用，删除仅移除平台配置，不会删除桶内数据。"
      />

      <FilterBar onSearch={submit} onReset={reset}>
        <FilterField label="类型">
          <Select
            placeholder="全部"
            allowClear
            value={filters.type}
            onChange={(value) => setFilter('type', value)}
            options={StorageSourceTypeEnum.options}
          />
        </FilterField>
        <FilterField label="状态">
          <Select
            placeholder="全部"
            allowClear
            value={filters.state}
            onChange={(value) => setFilter('state', value)}
            options={EnabledStateEnum.options}
          />
        </FilterField>
        <FilterField label="连通状态">
          <Select
            placeholder="全部"
            allowClear
            value={filters.connectivity}
            onChange={(value) => setFilter('connectivity', value)}
            options={StorageConnectivityEnum.options}
          />
        </FilterField>
        <FilterField label="关键词">
          <Input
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
        deletingId={deletingId}
        canDelete={canDelete}
        onView={detailDrawer.show}
        onEdit={formDrawer.show}
        onTest={(source) => testMutation.mutate(source)}
        onToggleState={handleToggleState}
        onDelete={handleDelete}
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
        deleting={Boolean(detailDrawer.record && deletingId === detailDrawer.record.id)}
        canDelete={canDelete}
        onClose={detailDrawer.close}
        onEdit={formDrawer.show}
        onTest={(source) => testMutation.mutate(source)}
        onDelete={handleDelete}
      />
    </>
  )
}
