import type { TableProps } from 'antd'
import { Alert, App, Button, Empty, Table, Tag, Tooltip } from 'antd'
import { Copy } from 'lucide-react'
import { useMemo } from 'react'
import type { GenTaskRow, TaskRowAppearance } from '@/api/tasks'
import { EnumTag } from '@/components/EnumTag'
import { SectionCard } from '@/components/SectionCard'
import {
  TaskCameraKey,
  TaskGeographicSetting,
  TaskRowStatus,
  TaskTimeOfDay,
  TaskWeather,
} from '@/constants/enums'
import { EMPTY_TEXT, formatDateTime, formatNumber } from '@/lib/format'

interface TaskConfigSnapshotTabProps {
  /** 任务配置行列表 */
  configRows: GenTaskRow[]
  /** 提交时冻结的只读配置快照 */
  freezeSnapshot: Record<string, unknown>
}

/**
 * 渲染泛化外观配置标签摘要
 * @param appearance - 泛化外观配置
 */
const renderAppearanceSummary = (appearance: TaskRowAppearance) => {
  const captionCount = Object.keys(appearance.captions).length
  return (
    <div className="flex flex-wrap items-center gap-1">
      <EnumTag enumDef={TaskTimeOfDay} value={appearance.time_of_day} />
      <EnumTag enumDef={TaskWeather} value={appearance.weather} />
      <Tag className="me-0 tabular-nums">强度 {appearance.intensity}</Tag>
      <EnumTag enumDef={TaskGeographicSetting} value={appearance.geographic_setting} />
      {captionCount > 0 && <Tag className="me-0 text-fg-2">{captionCount} 路视角描述</Tag>}
    </div>
  )
}

/** 判断相机键是否为已知 6 路固定键 */
const isKnownCameraKey = (key: string): key is TaskCameraKey =>
  (TaskCameraKey.values as readonly string[]).includes(key)

/**
 * 展开行内容：展示 6 路相机视角英文描述（captions）
 * @param props.appearance - 泛化外观配置
 */
const AppearanceCaptionsPanel = ({ appearance }: { appearance: TaskRowAppearance }) => {
  const entries = Object.entries(appearance.captions)
  return (
    <div className="grid gap-3 py-1 md:grid-cols-2">
      {entries.map(([camera, caption]) => (
        <div key={camera} className="rounded-lg border border-line bg-sunken p-3">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
            {isKnownCameraKey(camera) ? (
              <>
                <span className="text-xs font-medium text-fg">
                  {TaskCameraKey.getLabel(camera)}
                </span>
                <span className="font-mono text-[11px] text-fg-3">{camera}</span>
              </>
            ) : (
              <span className="font-mono text-xs font-medium text-fg">{camera}</span>
            )}
          </div>
          <p className="text-xs leading-relaxed break-words whitespace-pre-wrap text-fg-2">
            {caption || EMPTY_TEXT}
          </p>
        </div>
      ))}
    </div>
  )
}

/**
 * 任务详情「任务配置（快照）」页签：只读展示配置行明细与提交时冻结的配置快照
 * @param props - 配置行列表与冻结快照对象
 */
export const TaskConfigSnapshotTab = ({
  configRows,
  freezeSnapshot,
}: TaskConfigSnapshotTabProps) => {
  const { message } = App.useApp()

  const snapshotKeys = useMemo(() => Object.keys(freezeSnapshot), [freezeSnapshot])
  const snapshotJson = useMemo(() => JSON.stringify(freezeSnapshot, null, 2), [freezeSnapshot])

  /** 复制冻结快照 JSON 到剪贴板 */
  const handleCopySnapshot = async () => {
    try {
      await navigator.clipboard.writeText(snapshotJson)
      message.success('已复制配置快照 JSON')
    } catch {
      message.error('复制失败，请手动选中复制')
    }
  }

  const columns: TableProps<GenTaskRow>['columns'] = [
    {
      title: '序号',
      dataIndex: 'seq',
      width: 72,
      render: (seq: number) => <span className="font-mono text-fg-2 tabular-nums">{seq}</span>,
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 96,
      render: (status: GenTaskRow['status']) => <EnumTag enumDef={TaskRowStatus} value={status} />,
    },
    {
      title: '场景 ID',
      dataIndex: 'scene_id',
      width: 96,
      render: (sceneId: number) => (
        <span className="font-mono text-fg-2 tabular-nums">{sceneId}</span>
      ),
    },
    {
      title: '分辨率',
      dataIndex: 'resolution',
      width: 92,
      render: (resolution: string | null) =>
        resolution ? (
          <span className="font-mono text-fg-2 tabular-nums">
            {resolution.endsWith('p') ? resolution : `${resolution}p`}
          </span>
        ) : (
          <span className="text-fg-3">{EMPTY_TEXT}</span>
        ),
    },
    {
      title: '生成点云',
      dataIndex: 'generate_point_cloud',
      width: 92,
      render: (enabled: boolean | null) => {
        if (enabled === null) return <span className="text-fg-3">{EMPTY_TEXT}</span>
        return (
          <Tag color={enabled ? 'processing' : 'default'} className="me-0">
            {enabled ? '是' : '否'}
          </Tag>
        )
      },
    },
    {
      title: '环境配置 / 参数',
      key: 'env_config',
      width: 280,
      render: (_, row) => {
        if (row.appearance) return renderAppearanceSummary(row.appearance)
        if (row.env_param) {
          return (
            <Tooltip title={row.env_param}>
              <span className="block max-w-64 truncate text-xs text-fg-2">{row.env_param}</span>
            </Tooltip>
          )
        }
        return <span className="text-fg-3">{EMPTY_TEXT}</span>
      },
    },
    {
      title: '计划片段',
      dataIndex: 'clip_count',
      width: 92,
      align: 'end',
      render: (count: number) => <span className="tabular-nums">{formatNumber(count)}</span>,
    },
    {
      title: '产出片段 ID',
      dataIndex: 'clip_id',
      width: 112,
      render: (clipId: number | null) => (
        <span className="font-mono text-fg-2 tabular-nums">{clipId ?? EMPTY_TEXT}</span>
      ),
    },
    {
      title: '请求标识',
      dataIndex: 'request_id',
      width: 160,
      render: (requestId: string | null) =>
        requestId ? (
          <Tooltip title={requestId}>
            <span className="block max-w-36 truncate font-mono text-xs text-fg-2">{requestId}</span>
          </Tooltip>
        ) : (
          <span className="text-fg-3">{EMPTY_TEXT}</span>
        ),
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      width: 148,
      render: (value: string) => (
        <span className="whitespace-nowrap text-fg-2 tabular-nums">{formatDateTime(value)}</span>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <Alert
        type="info"
        showIcon
        title="以下为提交时冻结的配置行与配置快照，只读展示，运行中不可修改。"
      />

      <SectionCard title="配置行明细" sub={`共 ${formatNumber(configRows.length)} 行`}>
        <Table<GenTaskRow>
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={configRows}
          pagination={false}
          scroll={{ x: 1220 }}
          locale={{ emptyText: <Empty description="暂无配置行数据" /> }}
          expandable={{
            rowExpandable: (row) =>
              Boolean(row.appearance && Object.keys(row.appearance.captions).length > 0),
            expandedRowRender: (row) =>
              row.appearance ? <AppearanceCaptionsPanel appearance={row.appearance} /> : null,
          }}
        />
      </SectionCard>

      <SectionCard
        title="冻结配置快照"
        sub="提交时冻结，只读"
        extra={
          snapshotKeys.length > 0 && (
            <Button
              size="small"
              icon={<Copy size={14} strokeWidth={1.75} aria-hidden />}
              onClick={() => void handleCopySnapshot()}
            >
              复制 JSON
            </Button>
          )
        }
      >
        {snapshotKeys.length === 0 ? (
          <Empty description="暂无冻结快照数据" />
        ) : (
          <pre className="max-h-96 overflow-auto rounded-lg border border-line bg-sunken p-4 font-mono text-xs leading-relaxed text-fg-2">
            {snapshotJson}
          </pre>
        )}
      </SectionCard>
    </div>
  )
}
