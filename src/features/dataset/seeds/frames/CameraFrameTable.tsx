import { App, Button, Empty, Input, Table, Tooltip } from 'antd'
import type { TableProps } from 'antd'
import { Copy, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { SeedFrame } from '@/api/seeds'
import { SectionCard } from '@/components/SectionCard'
import { formatBytes, formatNumber } from '@/lib/format'
import { formatFrameOffset, formatFrameTimestamp } from '../seed-helpers'

/** 带原始帧序号（1-based）的表格行 */
interface IndexedFrame extends SeedFrame {
  /** 原始升序索引（0-based） */
  index: number
}

interface CameraFrameTableProps {
  /** 当前相机全部帧列表（按毫秒时间戳升序） */
  frames: SeedFrame[]
  /** 是否正在加载 */
  loading: boolean
  /** 当前定位帧索引（0-based） */
  activeIndex: number
  /** 点击行切换当前定位帧回调 */
  onSelectIndex: (index: number) => void
}

/**
 * 相机完整帧清单表格：支持按时间戳 / 对象 Key 本地搜索、按时间戳或大小排序、一键复制对象 Key 及总体积统计
 * @param props - 帧列表、加载态与当前定位索引
 */
export const CameraFrameTable = ({
  frames,
  loading,
  activeIndex,
  onSelectIndex,
}: CameraFrameTableProps) => {
  const { message } = App.useApp()
  const [keyword, setKeyword] = useState('')

  const firstTs = frames[0]?.ts

  const indexedFrames = useMemo<IndexedFrame[]>(
    () => frames.map((frame, index) => ({ ...frame, index })),
    [frames],
  )

  const filteredFrames = useMemo(() => {
    const trimmed = keyword.trim().toLowerCase()
    if (!trimmed) return indexedFrames
    return indexedFrames.filter(
      (item) =>
        String(item.ts).includes(trimmed) ||
        item.key.toLowerCase().includes(trimmed) ||
        String(item.index + 1) === trimmed,
    )
  }, [indexedFrames, keyword])

  const totalBytes = useMemo(() => frames.reduce((sum, frame) => sum + frame.size, 0), [frames])
  const avgBytes = frames.length > 0 ? Math.round(totalBytes / frames.length) : 0

  const handleCopyKey = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key)
      void message.success('已复制对象 Key')
    } catch {
      void message.error('复制失败，请手动选中复制')
    }
  }

  const columns: TableProps<IndexedFrame>['columns'] = [
    {
      title: '帧序号',
      dataIndex: 'index',
      width: 92,
      sorter: (a, b) => a.index - b.index,
      render: (index: number) => (
        <span className="font-mono text-fg tabular-nums">{formatNumber(index + 1)}</span>
      ),
    },
    {
      title: '毫秒时间戳 (ts)',
      dataIndex: 'ts',
      width: 196,
      sorter: (a, b) => a.ts - b.ts,
      render: (ts: number) => (
        <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
          <span className="text-fg">{ts}</span>
          <span className="text-fg-3">{formatFrameOffset(ts, firstTs)}</span>
        </div>
      ),
    },
    {
      title: '格式化时间',
      key: 'formatted_time',
      width: 196,
      render: (_, row) => (
        <span className="font-mono text-xs text-fg-2 tabular-nums">
          {formatFrameTimestamp(row.ts)}
        </span>
      ),
    },
    {
      title: 'MinIO 对象 Key',
      dataIndex: 'key',
      ellipsis: true,
      render: (key: string) => (
        <Tooltip title={key}>
          <span className="font-mono text-xs text-fg-2">{key}</span>
        </Tooltip>
      ),
    },
    {
      title: '文件大小',
      dataIndex: 'size',
      width: 118,
      align: 'end',
      sorter: (a, b) => a.size - b.size,
      render: (size: number) => (
        <span className="whitespace-nowrap text-fg-2 tabular-nums">{formatBytes(size)}</span>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 96,
      align: 'center',
      render: (_, row) => (
        <Button
          type="link"
          size="small"
          aria-label={`复制第 ${row.index + 1} 帧对象 Key`}
          icon={<Copy size={13} strokeWidth={1.75} aria-hidden />}
          onClick={(event) => {
            event.stopPropagation()
            void handleCopyKey(row.key)
          }}
        >
          复制
        </Button>
      ),
    },
  ]

  return (
    <SectionCard
      title="完整帧清单"
      sub={`共 ${formatNumber(frames.length)} 帧 · 总大小 ${formatBytes(totalBytes)} · 平均 ${formatBytes(avgBytes)}/帧`}
      extra={
        <Input
          allowClear
          size="small"
          className="w-64"
          placeholder="搜索帧序号 / 时间戳 / 对象 Key"
          prefix={<Search size={13} strokeWidth={2} className="text-fg-3" />}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
        />
      }
    >
      <div
        role="region"
        aria-label="相机帧清单表格"
        tabIndex={0}
        className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <Table<IndexedFrame>
          rowKey="key"
          size="small"
          columns={columns}
          dataSource={filteredFrames}
          loading={loading}
          scroll={{ x: 860 }}
          pagination={{
            defaultPageSize: 20,
            showSizeChanger: true,
            pageSizeOptions: [20, 50, 100],
            showTotal: (total) => `共 ${formatNumber(total)} 帧`,
          }}
          locale={{
            emptyText: (
              <Empty
                description={
                  keyword
                    ? '没有匹配的帧记录'
                    : '当前相机暂无帧清单（可能未生成产物或未配置 MinIO）'
                }
              />
            ),
          }}
          onRow={(row) => ({
            onClick: () => onSelectIndex(row.index),
            className: `cursor-pointer ${row.index === activeIndex ? 'bg-primary-soft/50' : ''}`,
          })}
        />
      </div>
    </SectionCard>
  )
}
