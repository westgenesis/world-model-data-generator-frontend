import { useQuery } from '@tanstack/react-query'
import { Image, Skeleton } from 'antd'
import { ImageOff } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { seedPreviewImageQueryOptions } from '@/api/seeds'
import { formatCameraLabel } from '../seed-helpers'

/** 引用计数的 Blob -> Object URL 注册表，兼容 React 19 严格模式并自动释放内存 */
interface BlobUrlEntry {
  url: string
  refs: number
}

const blobUrlRegistry = new Map<Blob, BlobUrlEntry>()

/**
 * 订阅并托管单个 Blob 的 Object URL 生命周期（引用计数归零时自动 revokeObjectURL）
 * @param blob - 图片二进制 Blob
 * @returns 可直接用于 img src 的 Object URL，无数据时返回 null
 */
const useBlobObjectUrl = (blob: Blob | undefined): string | null =>
  useSyncExternalStore(
    (onStoreChange) => {
      if (!blob) return () => {}
      let entry = blobUrlRegistry.get(blob)
      if (!entry) {
        entry = { url: URL.createObjectURL(blob), refs: 0 }
        blobUrlRegistry.set(blob, entry)
      }
      entry.refs += 1
      onStoreChange()

      return () => {
        const current = blobUrlRegistry.get(blob)
        if (!current) return
        current.refs -= 1
        if (current.refs <= 0) {
          URL.revokeObjectURL(current.url)
          blobUrlRegistry.delete(blob)
        }
      }
    },
    () => (blob ? (blobUrlRegistry.get(blob)?.url ?? null) : null),
    () => null,
  )

interface SeedPreviewImageProps {
  /** 种子 ID */
  seedId: number
  /** 相机键 */
  camera: string
  /** 首帧预签名直连 URL（优先使用，避免额外字节代理请求） */
  src?: string | null
  /** 是否存在有效首帧产物（无 src 且为 false 时不发起字节请求，直接显示占位） */
  available: boolean
  /** 容器自定义类名（控制宽高比） */
  className?: string
  /** 是否允许点击放大预览 */
  previewable?: boolean
}

/**
 * 种子相机首帧预览图组件：优先直连预签名 URL，缺失时回退通过带 Bearer 令牌的 ky 请求加载图片字节
 * @param props - 种子 ID、相机键、预签名 URL、产物可用状态与样式配置
 */
export const SeedPreviewImage = ({
  seedId,
  camera,
  src,
  available,
  className = 'aspect-video w-full',
  previewable = true,
}: SeedPreviewImageProps) => {
  const directUrl = src?.trim() || null
  const [failedDirectUrl, setFailedDirectUrl] = useState<string | null>(null)
  const shouldFetchBlob = !directUrl && available

  const {
    data: blob,
    isPending,
    isError,
  } = useQuery(seedPreviewImageQueryOptions(seedId, camera, shouldFetchBlob))

  const objectUrl = useBlobObjectUrl(shouldFetchBlob ? blob : undefined)
  const cameraLabel = formatCameraLabel(camera)

  if (!directUrl && !available) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-1.5 bg-sunken text-fg-3 ${className}`}
      >
        <ImageOff size={18} strokeWidth={1.75} aria-hidden />
        <span className="text-xs">暂无首帧图像</span>
      </div>
    )
  }

  if (directUrl) {
    if (failedDirectUrl === directUrl) {
      return (
        <div
          className={`flex flex-col items-center justify-center gap-1.5 bg-sunken text-fg-3 ${className}`}
        >
          <ImageOff size={18} strokeWidth={1.75} aria-hidden />
          <span className="text-xs">预览图暂不可用</span>
        </div>
      )
    }

    return (
      <div className={`overflow-hidden bg-sunken ${className}`}>
        <Image
          src={directUrl}
          alt={`${cameraLabel} 首帧预览`}
          preview={previewable ? { mask: '放大查看' } : false}
          rootClassName="block h-full w-full"
          className="h-full w-full object-cover"
          onError={() => setFailedDirectUrl(directUrl)}
        />
      </div>
    )
  }

  if (isPending) {
    return (
      <div className={`flex items-center justify-center bg-sunken ${className}`}>
        <Skeleton.Image active />
      </div>
    )
  }

  if (isError || !objectUrl) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-1.5 bg-sunken text-fg-3 ${className}`}
      >
        <ImageOff size={18} strokeWidth={1.75} aria-hidden />
        <span className="text-xs">预览图暂不可用</span>
      </div>
    )
  }

  return (
    <div className={`overflow-hidden bg-sunken ${className}`}>
      <Image
        src={objectUrl}
        alt={`${cameraLabel} 首帧预览`}
        preview={previewable ? { mask: '放大查看' } : false}
        rootClassName="block h-full w-full"
        className="h-full w-full object-cover"
      />
    </div>
  )
}
