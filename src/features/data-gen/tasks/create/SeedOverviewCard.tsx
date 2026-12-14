import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Collapse, Skeleton, Tag } from 'antd'
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'
import { seedOverviewQueryOptions } from '@/api/seeds'
import { EnumTag } from '@/components/EnumTag'
import { SeedStatus } from '@/constants/enums'
import { EMPTY_TEXT, formatDuration, formatNumber } from '@/lib/format'

/** 片段形态文案映射 */
const ENTRY_LABELS: Record<string, string> = {
  scene: '原始几何',
  control: '控制视频',
}

/** 预检项键名对应的中文说明 */
const PRECHECK_LABELS: Record<string, string> = {
  registered: '种子已注册',
  entry_scene: '数据文件完整',
  required_fields: '必要信息齐全',
  scene_fields: '场景信息齐全',
  pose_dims: '自车位姿完整',
  camera_calib: '相机标定完整',
  tracks_alignment: '目标轨迹与帧对齐',
  map_elements: '地图元素可用',
  fps_duration: '帧率与时长合规',
  frames: '有效帧数检查',
  pose_ts: '帧与位姿同步检查',
  controls_complete: '控制视频通道完整',
}

interface SeedOverviewCardProps {
  /** 已选中的种子 ID */
  seedId: number
}

/**
 * 种子概览与增强泛化预检卡片（接口：GET /api/v1/seeds/{seed_id}/overview）
 * 当 eligible === false 时展示风险提示，允许用户知情后继续配置与提交
 * @param props.seedId - 选中的种子 ID
 */
export const SeedOverviewCard = ({ seedId }: SeedOverviewCardProps) => {
  const {
    data: overview,
    isPending,
    isError,
    refetch,
  } = useQuery(seedOverviewQueryOptions(seedId, true))

  if (isPending) {
    return (
      <div className="rounded-xl border border-line bg-sunken/40 p-4">
        <Skeleton active paragraph={{ rows: 3 }} />
      </div>
    )
  }

  if (isError || !overview) {
    return (
      <Alert
        type="warning"
        showIcon
        title="种子概览与预检信息加载失败"
        description="暂时无法获取该种子的预检详情，你仍可重试加载或谨慎继续配置。"
        action={
          <Button size="small" onClick={() => void refetch()}>
            重试
          </Button>
        }
      />
    )
  }

  const passedCount = overview.precheck.filter((item) => item.ok).length
  const failedItems = overview.precheck.filter((item) => !item.ok)
  const entryLabel = overview.entry
    ? (ENTRY_LABELS[overview.entry] ?? overview.entry)
    : '无处理产物'

  const fpsAndFrames = (() => {
    const parts: string[] = []
    if (overview.frames !== null) parts.push(`${formatNumber(overview.frames)} 帧`)
    if (overview.fps !== null) parts.push(`${overview.fps} Hz`)
    if (overview.duration_s !== null) parts.push(formatDuration(overview.duration_s))
    return parts.length > 0 ? parts.join(' · ') : EMPTY_TEXT
  })()

  return (
    <div className="space-y-3 rounded-xl border border-line bg-sunken/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-fg">种子概览与预检</span>
          <span className="font-mono text-xs text-fg-3 tabular-nums">ID {overview.seed_id}</span>
          <EnumTag enumDef={SeedStatus} value={overview.status} />
          <Tag className="me-0">{entryLabel}</Tag>
        </div>

        {overview.eligible ? (
          <Tag
            color="success"
            icon={<CheckCircle2 size={13} strokeWidth={1.75} className="me-1 inline" />}
            className="me-0"
          >
            预检可用（{passedCount}/{overview.precheck.length}）
          </Tag>
        ) : (
          <Tag
            color="warning"
            icon={<AlertTriangle size={13} strokeWidth={1.75} className="me-1 inline" />}
            className="me-0"
          >
            预检未通过（{failedItems.length} 项异常）
          </Tag>
        )}
      </div>

      {!overview.eligible && (
        <Alert
          type="warning"
          showIcon
          title="预检风险提示：该种子未完全满足增强泛化输入要求"
          description={
            failedItems.length > 0
              ? `未通过项：${failedItems.map((item) => PRECHECK_LABELS[item.key] ?? item.key).join('、')}。继续提交可能影响生成效果或导致任务执行失败，请核对下方明细。`
              : '该种子未通过全部增强泛化预检项，继续提交可能影响生成效果或导致任务执行失败，请确认后操作。'
          }
        />
      )}

      {/* 核心指标概览 */}
      <dl className="grid gap-3 rounded-lg border border-line bg-card p-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-xs text-fg-3">归属种子数据集</dt>
          <dd className="mt-1 truncate text-sm font-medium text-fg">
            {overview.dataset ? overview.dataset.name : '未归类'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-fg-3">帧数 / 帧率 / 时长</dt>
          <dd className="mt-1 text-sm font-medium text-fg tabular-nums">{fpsAndFrames}</dd>
        </div>
        <div>
          <dt className="text-xs text-fg-3">自车位姿 / 目标轨迹</dt>
          <dd className="mt-1 text-sm font-medium text-fg tabular-nums">
            {overview.ego_pose_count !== null ? formatNumber(overview.ego_pose_count) : EMPTY_TEXT}
            {' / '}
            {overview.track_count !== null
              ? `${formatNumber(overview.track_count)} 条`
              : EMPTY_TEXT}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-fg-3">传感器配置</dt>
          <dd className="mt-1 text-sm font-medium text-fg tabular-nums">
            {overview.cameras ? `${overview.cameras.length} 路相机` : EMPTY_TEXT}
            {overview.has_lidar_to_vehicle !== null &&
              ` · ${overview.has_lidar_to_vehicle ? '含点云外参' : '无点云外参'}`}
          </dd>
        </div>
      </dl>

      {overview.tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-fg-3">种子标签：</span>
          {overview.tags.map((tag, index) => (
            <Tag key={`${tag}-${index}`} className="me-0 text-xs">
              {tag}
            </Tag>
          ))}
        </div>
      )}

      {overview.precheck.length > 0 && (
        <Collapse
          size="small"
          defaultActiveKey={overview.eligible ? [] : ['precheck']}
          items={[
            {
              key: 'precheck',
              label: (
                <span className="text-xs font-medium text-fg-2">
                  数据体检明细（通过 {passedCount} / 共 {overview.precheck.length} 项）
                </span>
              ),
              children: (
                <ul className="space-y-1.5">
                  {overview.precheck.map((item) => (
                    <li
                      key={item.key}
                      className="flex items-start gap-2 rounded-md border border-line bg-card px-3 py-2 text-xs"
                    >
                      {item.ok ? (
                        <CheckCircle2
                          size={14}
                          strokeWidth={2}
                          className="mt-0.5 shrink-0 text-success"
                          aria-hidden
                        />
                      ) : (
                        <XCircle
                          size={14}
                          strokeWidth={2}
                          className="mt-0.5 shrink-0 text-warning"
                          aria-hidden
                        />
                      )}
                      <span className="w-36 shrink-0 font-medium text-fg">
                        {PRECHECK_LABELS[item.key] ?? item.key}
                      </span>
                      <span className="min-w-0 flex-1 text-fg-2">{item.detail}</span>
                    </li>
                  ))}
                </ul>
              ),
            },
          ]}
        />
      )}
    </div>
  )
}
