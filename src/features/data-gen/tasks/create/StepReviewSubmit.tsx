import { useQuery } from '@tanstack/react-query'
import type { TableProps } from 'antd'
import { Alert, Button, Descriptions, Table, Tag } from 'antd'
import { Pencil } from 'lucide-react'
import type { RefObject } from 'react'
import type { Dataset } from '@/api/datasets'
import { seedOverviewQueryOptions } from '@/api/seeds'
import { EnumTag } from '@/components/EnumTag'
import {
  formatSeedDurationAndFrames,
  getSeedDisplayName,
  isSeedDetail,
  isSeedScene,
} from '@/components/seed-picker/seed-display'
import {
  SeedDataType,
  TaskCameraKey,
  TaskGeographicSetting,
  TaskPriority,
  TaskResolution,
  TaskTimeOfDay,
  TaskType,
  TaskWeather,
} from '@/constants/enums'
import { EMPTY_TEXT, formatBytes, formatNumber } from '@/lib/format'
import type { DraftConfigRow, TaskCreateDraft, TaskCreateStep } from './types'
import { countFilledCaptions } from './types'

interface StepReviewSubmitProps {
  /** 聚合后的任务草稿 */
  draft: TaskCreateDraft
  /** 所属项目名称 */
  projectName: string
  /** 目标数据集对象（若已加载） */
  selectedDataset: Dataset | null
  /** 快捷跳回对应步骤进行修改 */
  onJumpStep: (step: TaskCreateStep) => void
  /** 步骤标题引用 */
  headingRef?: RefObject<HTMLHeadingElement | null>
}

/**
 * 第 4 步：确认与提交（只读汇总全部配置，确认后调用 POST /api/v1/tasks 提交入队）
 * @param props - 任务草稿、项目与数据集展示信息及跳步回调
 */
export const StepReviewSubmit = ({
  draft,
  projectName,
  selectedDataset,
  onJumpStep,
  headingRef,
}: StepReviewSubmitProps) => {
  const { data: overview } = useQuery(
    seedOverviewQueryOptions(draft.seed_id ?? undefined, draft.seed_id !== null),
  )

  const columns: TableProps<DraftConfigRow>['columns'] = [
    {
      title: '序号',
      key: 'seq',
      width: 68,
      render: (_value, _row, index) => (
        <span className="font-mono text-fg-2 tabular-nums">{index + 1}</span>
      ),
    },
    {
      title: '分辨率',
      dataIndex: 'resolution',
      width: 148,
      render: (resolution: DraftConfigRow['resolution']) => (
        <EnumTag enumDef={TaskResolution} value={resolution} />
      ),
    },
    {
      title: '时段',
      key: 'time_of_day',
      width: 92,
      render: (_, row) => <EnumTag enumDef={TaskTimeOfDay} value={row.appearance.time_of_day} />,
    },
    {
      title: '天气',
      key: 'weather',
      width: 92,
      render: (_, row) => <EnumTag enumDef={TaskWeather} value={row.appearance.weather} />,
    },
    {
      title: '天气强度',
      key: 'intensity',
      width: 96,
      align: 'end',
      render: (_, row) => (
        <span className="font-mono text-fg-2 tabular-nums">
          {row.appearance.intensity.toFixed(2)}
        </span>
      ),
    },
    {
      title: '地域场景',
      key: 'geographic_setting',
      width: 96,
      render: (_, row) => (
        <EnumTag enumDef={TaskGeographicSetting} value={row.appearance.geographic_setting} />
      ),
    },
    {
      title: '生成点云',
      dataIndex: 'generate_point_cloud',
      width: 96,
      render: (enabled: boolean) => (
        <Tag color={enabled ? 'processing' : 'default'} className="me-0">
          {enabled ? '是' : '否'}
        </Tag>
      ),
    },
    {
      title: '视角描述',
      key: 'captions',
      width: 108,
      render: (_, row) => {
        const filled = countFilledCaptions(row.appearance.captions)
        return (
          <Tag color="success" className="me-0 tabular-nums">
            {filled} 路已填
          </Tag>
        )
      },
    },
    {
      title: '计划片段',
      key: 'clip_count',
      width: 90,
      align: 'end',
      render: () => <span className="tabular-nums">1</span>,
    },
  ]

  return (
    <div className="space-y-5">
      <div>
        <h2 ref={headingRef} tabIndex={-1} className="text-base font-semibold text-fg outline-none">
          确认与提交
        </h2>
        <p className="mt-1 text-sm text-fg-2">
          提交后任务将立即开始排队执行且配置不可修改，请核对以下信息。
        </p>
      </div>

      <Alert
        type="info"
        showIcon
        title={`本次将提交 1 个增强泛化任务，共 ${formatNumber(draft.config_rows.length)} 条配置行，预计产出 ${formatNumber(draft.config_rows.length)} 个合成片段。`}
      />

      {/* 基础信息核对 */}
      <div className="rounded-xl border border-line bg-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-fg">基础信息</h3>
          <Button
            size="small"
            type="link"
            icon={<Pencil size={13} strokeWidth={1.75} />}
            onClick={() => onJumpStep(1)}
          >
            修改
          </Button>
        </div>

        <Descriptions size="small" column={{ xs: 1, sm: 2 }} bordered>
          <Descriptions.Item label="任务类型">
            <EnumTag enumDef={TaskType} value={draft.task_type} />
          </Descriptions.Item>
          <Descriptions.Item label="任务名称">
            <span className="font-medium text-fg">{draft.name.trim() || EMPTY_TEXT}</span>
          </Descriptions.Item>
          <Descriptions.Item label="所属项目">{projectName || EMPTY_TEXT}</Descriptions.Item>
          <Descriptions.Item label="优先级">
            <EnumTag enumDef={TaskPriority} value={draft.priority} />
          </Descriptions.Item>
          <Descriptions.Item label="目标数据集" span={2}>
            {selectedDataset ? (
              <span>
                {selectedDataset.name}{' '}
                <span className="font-mono text-xs text-fg-3 tabular-nums">
                  （ID {selectedDataset.id}）
                </span>
              </span>
            ) : draft.dataset_id !== undefined ? (
              <span className="font-mono tabular-nums">数据集 {draft.dataset_id}</span>
            ) : (
              EMPTY_TEXT
            )}
          </Descriptions.Item>
          <Descriptions.Item label="任务描述" span={2}>
            <span className="whitespace-pre-wrap text-fg-2">
              {draft.description.trim() || EMPTY_TEXT}
            </span>
          </Descriptions.Item>
        </Descriptions>
      </div>

      {/* 输入种子与配置行核对 */}
      <div className="rounded-xl border border-line bg-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-fg">输入种子数据</h3>
          <Button
            size="small"
            type="link"
            icon={<Pencil size={13} strokeWidth={1.75} />}
            onClick={() => onJumpStep(2)}
          >
            修改
          </Button>
        </div>

        <Descriptions size="small" column={{ xs: 1, sm: 2 }} bordered>
          <Descriptions.Item label="种子片段">
            {draft.selectedSeed ? (
              <span>
                <span className="font-medium text-fg">
                  {getSeedDisplayName(draft.selectedSeed)}
                </span>{' '}
                <span className="font-mono text-xs text-fg-3 tabular-nums">
                  （ID {draft.selectedSeed.id}）
                </span>
              </span>
            ) : draft.seed_id !== null ? (
              <span className="font-mono tabular-nums">种子 {draft.seed_id}</span>
            ) : (
              EMPTY_TEXT
            )}
          </Descriptions.Item>
          <Descriptions.Item label="数据形态">
            {overview ? (
              <EnumTag enumDef={SeedDataType} value={overview.data_type} />
            ) : draft.selectedSeed ? (
              <EnumTag enumDef={SeedDataType} value={draft.selectedSeed.data_type} />
            ) : (
              <span className="text-fg-3">{EMPTY_TEXT}</span>
            )}
          </Descriptions.Item>
          <Descriptions.Item label="时长 / 帧数">
            <span className="tabular-nums">
              {overview
                ? formatSeedDurationAndFrames(
                    overview.composition.duration_sec,
                    overview.composition.frames,
                  )
                : draft.selectedSeed &&
                    (isSeedScene(draft.selectedSeed) || isSeedDetail(draft.selectedSeed))
                  ? formatSeedDurationAndFrames(
                      draft.selectedSeed.duration_sec,
                      draft.selectedSeed.frames,
                    )
                  : EMPTY_TEXT}
            </span>
          </Descriptions.Item>
          <Descriptions.Item label="分辨率 / 体积">
            <span className="tabular-nums">
              {overview
                ? [
                    overview.composition.resolution,
                    overview.composition.size_bytes !== null
                      ? formatBytes(overview.composition.size_bytes)
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || EMPTY_TEXT
                : draft.selectedSeed && isSeedDetail(draft.selectedSeed)
                  ? formatBytes(draft.selectedSeed.size_bytes)
                  : EMPTY_TEXT}
            </span>
          </Descriptions.Item>
        </Descriptions>
      </div>

      {/* 泛化配置明细 */}
      <div className="rounded-xl border border-line bg-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-fg">
            泛化配置明细
            <span className="ms-2 text-xs font-normal text-fg-3">
              共 {formatNumber(draft.config_rows.length)} 行
            </span>
          </h3>
          <Button
            size="small"
            type="link"
            icon={<Pencil size={13} strokeWidth={1.75} />}
            onClick={() => onJumpStep(2)}
          >
            修改
          </Button>
        </div>

        <Table<DraftConfigRow>
          rowKey="key"
          size="small"
          columns={columns}
          dataSource={draft.config_rows}
          pagination={false}
          scroll={{ x: 920 }}
          expandable={{
            expandedRowRender: (row) => (
              <div className="grid gap-3 py-1 md:grid-cols-2">
                {TaskCameraKey.items.map((camera) => (
                  <div key={camera.value} className="rounded-lg border border-line bg-sunken p-3">
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-1 text-xs">
                      <span className="font-medium text-fg">{camera.label}</span>
                      <span className="font-mono text-[11px] text-fg-3">{camera.value}</span>
                    </div>
                    <p className="text-xs leading-relaxed break-words whitespace-pre-wrap text-fg-2">
                      {row.appearance.captions[camera.value].trim() || EMPTY_TEXT}
                    </p>
                  </div>
                ))}
              </div>
            ),
          }}
        />
      </div>
    </div>
  )
}
