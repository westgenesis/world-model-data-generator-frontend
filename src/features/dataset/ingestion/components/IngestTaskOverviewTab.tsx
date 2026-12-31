import { Alert, Button, Descriptions, Tag } from 'antd'
import { RotateCw, ShieldCheck } from 'lucide-react'
import type { IngestFile, IngestTaskDetail } from '@/api/ingestion'
import { EnumTag } from '@/components/EnumTag'
import { SectionCard } from '@/components/SectionCard'
import { IngestNameCharset, IngestSourceType, IngestVerifyStatus } from '@/constants/enums'
import { EMPTY_TEXT, formatBytes, formatDateTime, formatDuration, formatSpeed } from '@/lib/format'
import { IngestTaskAlertEventsCard } from './IngestTaskAlertEventsCard'
import { IngestTaskRecognitionCard } from './IngestTaskRecognitionCard'
import { IngestTaskStorageUsageCard } from './IngestTaskStorageUsageCard'
import { LocalUploadPanel } from './LocalUploadPanel'

interface IngestTaskOverviewTabProps {
  /** 任务详情 */
  task: IngestTaskDetail
  /** 原始文件记录（若已查询到，用于续传面板与本地来源展示） */
  originalFile?: IngestFile | null
  /** 是否正在提交重试检测 */
  retrying?: boolean
  /** 触发人工重试检测（仅 status=failed 且 can_retry=true 时有效） */
  onRetry?: () => void
  /** 引导重新创建任务回调 */
  onRecreate: () => void
}

/**
 * 接入任务详情 · 概览 Tab：
 * 展示状态提示、本地上传控制面板、来源信息、时间统计、传输统计、核验结果、
 * 数据构成识别结果、存储容量、风险提示（告警事件）与只读规则快照
 * @param props - 任务详情、原始文件记录与操作回调
 */
export const IngestTaskOverviewTab = ({
  task,
  originalFile,
  retrying = false,
  onRetry,
  onRecreate,
}: IngestTaskOverviewTabProps) => {
  const stats = task.transfer_stats
  const snapshot = task.rule_snapshot
  const canRetryTask = task.status === 'failed' && task.can_retry === true

  return (
    <div className="space-y-4">
      {/* 状态提示横幅（严格区分 verifying/pending 与 completed，不误报成功） */}
      {task.status === 'verifying' && (
        <Alert
          type="info"
          showIcon
          title={
            task.source_type === 'local_upload'
              ? '分片已合并完成，正在等待后端核验与处理'
              : '对象存储文件已就绪，正在执行后端核验'
          }
          description="当前任务处于核验阶段（校验格式、大小、哈希与 ZIP 完整性），核验通过进入「已完成」后文件才可下载。"
        />
      )}

      {task.source_type === 'object_storage' && task.status === 'pending' && (
        <Alert
          type="info"
          showIcon
          title="对象存储拉取任务已创建，正在等待后端处理"
          description="当前文件列表为空，待后端列举发现对象并完成核验后将自动更新进度与文件清单。"
        />
      )}

      {(task.status === 'failed' || task.error_message) && (
        <Alert
          type="error"
          showIcon
          title="任务执行失败"
          description={
            <div className="space-y-1">
              <div>{task.error_message || '任务处理发生异常，请检查数据后重试或重新创建任务'}</div>
              {task.error_code && (
                <div className="font-mono text-xs text-fg-3">错误码：{task.error_code}</div>
              )}
            </div>
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              {canRetryTask && onRetry && (
                <Button
                  size="small"
                  type="primary"
                  icon={<RotateCw size={13} strokeWidth={1.75} />}
                  loading={retrying}
                  onClick={onRetry}
                >
                  重试检测
                </Button>
              )}
              <Button size="small" type={canRetryTask ? 'default' : 'primary'} onClick={onRecreate}>
                重新创建任务
              </Button>
            </div>
          }
        />
      )}

      {/* 本地上传控制 / 续传面板 */}
      <LocalUploadPanel task={task} originalFile={originalFile} onRecreate={onRecreate} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* 左两列：基本信息、来源、传输统计、核验结果、数据构成识别结果 */}
        <div className="space-y-4 lg:col-span-2">
          <SectionCard title="任务与时间信息">
            <Descriptions column={{ xs: 1, sm: 2 }} size="small">
              <Descriptions.Item label="任务编号">
                <span className="font-mono">{task.task_no}</span>
              </Descriptions.Item>
              <Descriptions.Item label="所属项目">{task.project_name}</Descriptions.Item>
              <Descriptions.Item label="创建人">
                {task.created_by_name || EMPTY_TEXT}
              </Descriptions.Item>
              <Descriptions.Item label="耗时">
                <span className="tabular-nums">{formatDuration(task.duration_seconds)}</span>
              </Descriptions.Item>
              <Descriptions.Item label="创建时间">
                <span className="tabular-nums">{formatDateTime(task.created_at)}</span>
              </Descriptions.Item>
              <Descriptions.Item label="开始时间">
                <span className="tabular-nums">{formatDateTime(task.started_at)}</span>
              </Descriptions.Item>
              <Descriptions.Item label="结束时间">
                <span className="tabular-nums">{formatDateTime(task.finished_at)}</span>
              </Descriptions.Item>
              <Descriptions.Item label="最近更新">
                <span className="tabular-nums">{formatDateTime(task.updated_at)}</span>
              </Descriptions.Item>
              <Descriptions.Item label="任务描述" span={{ xs: 1, sm: 2 }}>
                {task.description || '无'}
              </Descriptions.Item>
            </Descriptions>
          </SectionCard>

          <SectionCard title="接入来源信息">
            {task.source_type === 'local_upload' ? (
              <Descriptions column={{ xs: 1, sm: 2 }} size="small">
                <Descriptions.Item label="来源类型">
                  <EnumTag enumDef={IngestSourceType} value="local_upload" />
                </Descriptions.Item>
                <Descriptions.Item label="数据包文件">
                  {originalFile?.file_name || '本地上传数据包'}
                </Descriptions.Item>
                <Descriptions.Item label="声明大小">
                  <span className="tabular-nums">
                    {formatBytes(originalFile?.declared_size_bytes)}
                  </span>
                </Descriptions.Item>
                <Descriptions.Item label="已传输大小">
                  <span className="tabular-nums">
                    {formatBytes(originalFile?.transferred_size_bytes)}
                  </span>
                </Descriptions.Item>
              </Descriptions>
            ) : (
              <Descriptions column={{ xs: 1, sm: 2 }} size="small">
                <Descriptions.Item label="来源类型">
                  <EnumTag enumDef={IngestSourceType} value="object_storage" />
                </Descriptions.Item>
                <Descriptions.Item label="平台存储源">
                  {task.source_storage_source_name || EMPTY_TEXT}
                </Descriptions.Item>
                <Descriptions.Item label="存储桶">
                  <span className="font-mono">{task.source_bucket || EMPTY_TEXT}</span>
                </Descriptions.Item>
                <Descriptions.Item label="路径前缀">
                  <span className="font-mono">{task.source_prefix || '/'}</span>
                </Descriptions.Item>
                <Descriptions.Item label="拉取并发通道">
                  <span className="tabular-nums">{task.concurrency_channels ?? EMPTY_TEXT}</span>
                </Descriptions.Item>
                <Descriptions.Item label="排除文件">
                  {task.file_filters && task.file_filters.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {task.file_filters.map((pattern) => (
                        <Tag key={pattern} className="me-0 font-mono text-xs">
                          {pattern}
                        </Tag>
                      ))}
                    </div>
                  ) : (
                    '不排除'
                  )}
                </Descriptions.Item>
              </Descriptions>
            )}
          </SectionCard>

          <SectionCard
            title="传输统计"
            extra={<span className="text-xs text-fg-3">服务端采样</span>}
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-line bg-sunken/60 p-3">
                <div className="text-xs text-fg-3">当前速率</div>
                <div className="mt-1 text-base font-semibold text-fg tabular-nums">
                  {formatSpeed(stats?.current_speed_bytes_per_second)}
                </div>
              </div>
              <div className="rounded-lg border border-line bg-sunken/60 p-3">
                <div className="text-xs text-fg-3">平均速率</div>
                <div className="mt-1 text-base font-semibold text-fg tabular-nums">
                  {formatSpeed(stats?.average_speed_bytes_per_second)}
                </div>
              </div>
              <div className="rounded-lg border border-line bg-sunken/60 p-3">
                <div className="text-xs text-fg-3">峰值速率</div>
                <div className="mt-1 text-base font-semibold text-fg tabular-nums">
                  {formatSpeed(stats?.peak_speed_bytes_per_second)}
                </div>
              </div>
              <div className="rounded-lg border border-line bg-sunken/60 p-3">
                <div className="text-xs text-fg-3">预计剩余时间</div>
                <div className="mt-1 text-base font-semibold text-fg tabular-nums">
                  {formatDuration(stats?.remaining_seconds)}
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title={
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={16} strokeWidth={1.75} className="text-primary" />
                核验结果
              </span>
            }
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-lg border border-line bg-sunken/40 px-4 py-3">
                <div>
                  <div className="text-sm font-medium text-fg">目录结构规范</div>
                  <div className="mt-0.5 text-xs text-fg-3">
                    {snapshot.verify_dir_structure ? '已开启校验' : '规则未开启'}
                  </div>
                </div>
                <EnumTag enumDef={IngestVerifyStatus} value={task.directory_structure_status} />
              </div>

              <div className="flex items-center justify-between rounded-lg border border-line bg-sunken/40 px-4 py-3">
                <div>
                  <div className="text-sm font-medium text-fg">数据完整性校验</div>
                  <div className="mt-0.5 text-xs text-fg-3">
                    {snapshot.verify_integrity ? '已开启校验' : '规则未开启'}
                  </div>
                </div>
                <EnumTag enumDef={IngestVerifyStatus} value={task.integrity_status} />
              </div>
            </div>
          </SectionCard>

          <IngestTaskRecognitionCard taskId={task.id} />
        </div>

        {/* 右列：存储容量、风险提示（告警事件）、只读规则快照 */}
        <div className="space-y-4">
          <IngestTaskStorageUsageCard taskId={task.id} />

          <IngestTaskAlertEventsCard taskId={task.id} />

          <SectionCard title="接入规则快照（只读）">
            <p className="mb-3 text-xs text-fg-3">
              任务创建时固化当前项目接入规则（版本 {task.rule_version}
              ），后续修改项目规则不影响本任务。
            </p>
            <Descriptions column={1} size="small">
              <Descriptions.Item label="单包大小上限">
                <span className="tabular-nums">{formatBytes(snapshot.package_max_bytes)}</span>
              </Descriptions.Item>
              <Descriptions.Item label="单文件大小上限">
                <span className="tabular-nums">{formatBytes(snapshot.file_max_bytes)}</span>
              </Descriptions.Item>
              <Descriptions.Item label="允许格式">
                <div className="flex flex-wrap gap-1">
                  {snapshot.allowed_formats.map((fmt) => (
                    <Tag key={fmt} className="me-0 font-mono text-xs uppercase">
                      {fmt}
                    </Tag>
                  ))}
                </div>
              </Descriptions.Item>
              <Descriptions.Item label="命名字符集">
                {IngestNameCharset.getLabel(snapshot.name_charset)}
              </Descriptions.Item>
              <Descriptions.Item label="名称长度上限">
                <span className="tabular-nums">{snapshot.name_max_length} 字符</span>
              </Descriptions.Item>
              <Descriptions.Item label="完整性校验">
                {snapshot.verify_integrity ? '开启' : '关闭'}
              </Descriptions.Item>
              <Descriptions.Item label="目录结构规范">
                {snapshot.verify_dir_structure ? '开启' : '关闭'}
              </Descriptions.Item>
            </Descriptions>
          </SectionCard>
        </div>
      </div>
    </div>
  )
}
