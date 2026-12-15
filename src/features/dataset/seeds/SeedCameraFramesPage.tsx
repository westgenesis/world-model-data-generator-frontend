import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import { Alert, Button, Empty, Result, Skeleton, Tag } from 'antd'
import { ArrowLeft, Camera } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  seedCameraFramesQueryOptions,
  seedOverviewQueryOptions,
  seedPreviewListQueryOptions,
} from '@/api/seeds'
import { EnumTag } from '@/components/EnumTag'
import { SeedDataType, SeedStatus } from '@/constants/enums'
import { EMPTY_TEXT, formatBytes, formatNumber } from '@/lib/format'
import { isHttpStatus } from '@/lib/http'
import { CameraFrameStageCard } from './frames/CameraFrameStageCard'
import { CameraFrameTable } from './frames/CameraFrameTable'
import { formatCameraLabel, getSeedDisplayName } from './seed-helpers'

const routeApi = getRouteApi('/_app/dataset/seed/$seedId/frames')

interface SeedCameraFramesViewProps {
  /** 种子数字 ID */
  seedId: number
  /** URL 查询参数指定的相机键 */
  cameraParam?: string
}

/**
 * 种子相机帧清单视图（接口：/overview + /preview + /preview/{camera} + /scene/{camera}/frames）
 * @param props - 种子数字 ID 与初始相机键
 */
export const SeedCameraFramesView = ({ seedId, cameraParam }: SeedCameraFramesViewProps) => {
  const navigate = useNavigate()
  const validId = Number.isInteger(seedId) && seedId > 0
  const [selectedCameraState, setSelectedCameraState] = useState<string | undefined>(cameraParam)
  const [activeIndex, setActiveIndex] = useState(0)

  const {
    data: overview,
    isPending: overviewPending,
    error: overviewError,
    refetch: refetchOverview,
  } = useQuery(seedOverviewQueryOptions(validId ? seedId : undefined, validId))

  const { data: previewList = [], isPending: previewPending } = useQuery(
    seedPreviewListQueryOptions(validId ? seedId : undefined, validId),
  )

  /** 优先使用 /preview 返回的固定相机清单，回退到 overview.preview */
  const cameras = useMemo(() => {
    if (previewList.length > 0) return previewList
    return overview?.preview ?? []
  }, [previewList, overview])

  /** 推导当前激活相机：优先命中 URL/交互选择，否则回退首个有产物的相机或首项 */
  const activeCamera = useMemo(() => {
    const preferred = selectedCameraState ?? cameraParam
    if (preferred && cameras.some((item) => item.camera === preferred)) {
      return preferred
    }
    const firstAvailable = cameras.find((item) => Boolean(item.first_key))
    return firstAvailable?.camera ?? cameras[0]?.camera
  }, [cameras, selectedCameraState, cameraParam])

  const activePreviewMeta = useMemo(
    () => cameras.find((item) => item.camera === activeCamera),
    [cameras, activeCamera],
  )

  const {
    data: frameList,
    isFetching: framesFetching,
    isError: framesError,
    refetch: refetchFrames,
  } = useQuery(
    seedCameraFramesQueryOptions(validId ? seedId : undefined, activeCamera, Boolean(activeCamera)),
  )

  /** 切换相机并同步更新 URL 查询参数，同时将帧索引归零 */
  const handleSelectCamera = (camera: string) => {
    setSelectedCameraState(camera)
    setActiveIndex(0)
    void navigate({
      to: '/dataset/seed/$seedId/frames',
      params: { seedId: String(seedId) },
      search: { camera },
      replace: true,
    })
  }

  if (!validId || (overviewError && isHttpStatus(overviewError, 404))) {
    return (
      <Result
        status="404"
        title="种子片段不存在"
        subTitle="无法加载该种子的相机帧清单，请返回列表重试"
        extra={
          <Link to="/dataset/seed">
            <Button type="primary">返回种子数据列表</Button>
          </Link>
        }
      />
    )
  }

  if (overviewPending && previewPending) {
    return (
      <div className="space-y-4">
        <Skeleton.Button active size="small" shape="round" className="!w-28" />
        <div className="rounded-2xl border border-line bg-card p-6 shadow-card">
          <Skeleton active paragraph={{ rows: 4 }} />
        </div>
      </div>
    )
  }

  if (overviewError || !overview) {
    return (
      <Result
        status="error"
        title="相机帧清单加载失败"
        subTitle="请稍后重试"
        extra={
          <div className="flex justify-center gap-2">
            <Button onClick={() => void refetchOverview()}>重试</Button>
            <Link to="/dataset/seed">
              <Button type="primary">返回种子数据列表</Button>
            </Link>
          </div>
        }
      />
    )
  }

  const displayName = getSeedDisplayName(overview.name)
  const frames = frameList?.frames ?? []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link to="/dataset/seed/$seedId" params={{ seedId: String(overview.seed_id) }}>
          <Button
            type="text"
            size="small"
            icon={<ArrowLeft size={15} strokeWidth={1.75} aria-hidden />}
            className="-ms-1.5"
          >
            返回片段详情
          </Button>
        </Link>
      </div>

      {/* 页面标题头 */}
      <div className="rounded-2xl border border-line bg-card p-5 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold text-fg">相机帧清单 · {displayName}</h1>
          <EnumTag enumDef={SeedStatus} value={overview.status} />
          <EnumTag enumDef={SeedDataType} value={overview.data_type} />
          {overview.composition.fps !== null && (
            <Tag className="me-0 tabular-nums">{overview.composition.fps} fps</Tag>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-fg-2">
          <span>
            片段 ID：
            <strong className="font-mono font-medium text-fg tabular-nums">
              {overview.seed_id}
            </strong>
          </span>
          <span>
            总帧数：
            <strong className="font-medium text-fg tabular-nums">
              {overview.composition.frames !== null
                ? `${formatNumber(overview.composition.frames)} 帧`
                : EMPTY_TEXT}
            </strong>
          </span>
          <span>
            分辨率：
            <strong className="font-mono font-medium text-fg">
              {overview.composition.resolution || EMPTY_TEXT}
            </strong>
          </span>
          <span>
            总容量：
            <strong className="font-medium text-fg tabular-nums">
              {formatBytes(overview.composition.size_bytes)}
            </strong>
          </span>
        </div>

        {/* 相机切换条 */}
        {cameras.length > 0 && (
          <div className="mt-4 border-t border-line pt-4">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-fg-2">
              <Camera size={14} strokeWidth={1.75} aria-hidden />
              <span>选择相机视角（共 {cameras.length} 路）</span>
            </div>
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="相机视角切换">
              {cameras.map((item) => {
                const isActive = item.camera === activeCamera
                const hasFrame = Boolean(item.first_key)
                const label = formatCameraLabel(item.camera)
                return (
                  <button
                    key={item.camera}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleSelectCamera(item.camera)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                      isActive
                        ? 'border-primary bg-primary-soft font-medium text-primary'
                        : 'border-line bg-card text-fg-2 hover:border-line-strong hover:bg-sunken'
                    }`}
                  >
                    <span
                      className={`size-1.5 rounded-full ${hasFrame ? 'bg-success' : 'bg-fg-3/50'}`}
                      aria-hidden
                    />
                    <span>{label}</span>
                    <span className="font-mono text-[11px] opacity-70">{item.camera}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {!activeCamera ? (
        <div className="rounded-xl border border-line bg-card py-12 shadow-card">
          <Empty description="该种子片段暂无可用相机通道" />
        </div>
      ) : (
        <>
          {framesError && (
            <Alert
              type="error"
              showIcon
              title="相机帧清单加载失败"
              description="当前相机的帧元数据请求失败（可能是存储服务未就绪或无产物）。"
              action={
                <Button size="small" onClick={() => void refetchFrames()}>
                  重试
                </Button>
              }
            />
          )}

          <CameraFrameStageCard
            seedId={overview.seed_id}
            camera={activeCamera}
            previewMeta={activePreviewMeta}
            prefix={frameList?.prefix}
            frames={frames}
            loading={framesFetching}
            activeIndex={activeIndex}
            onChangeIndex={setActiveIndex}
          />

          <CameraFrameTable
            frames={frames}
            loading={framesFetching}
            activeIndex={activeIndex}
            onSelectIndex={setActiveIndex}
          />
        </>
      )}
    </div>
  )
}

/** 相机帧清单路由页（参数：seedId，查询参数：camera） */
export const SeedCameraFramesPage = () => {
  const { seedId } = routeApi.useParams()
  const { camera } = routeApi.useSearch()
  return <SeedCameraFramesView seedId={Number(seedId)} cameraParam={camera} />
}
