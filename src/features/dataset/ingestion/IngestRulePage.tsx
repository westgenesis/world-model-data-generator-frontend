import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Alert, App, Button, Checkbox, Form, InputNumber, Select, Skeleton, Switch } from 'antd'
import { ArrowLeft, RotateCcw, Save } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { currentUserQueryOptions } from '@/api/auth'
import {
  INGEST_RULES_QUERY_KEY,
  ingestRuleQueryOptions,
  ingestRuleUpdateSchema,
  updateIngestRule,
} from '@/api/ingest-rules'
import { projectDetailQueryOptions } from '@/api/projects'
import { PageHeader } from '@/components/PageHeader'
import { SectionCard } from '@/components/SectionCard'
import { IngestAllowedFormat, IngestNameCharset } from '@/constants/enums'
import { PERMISSION } from '@/constants/permissions'
import { usePermissions } from '@/hooks/use-permissions'
import { formatBytes, formatDateTime } from '@/lib/format'
import { parseApiError } from '@/lib/http'
import { useAppStore } from '@/stores/app-store'
import { formatIngestError } from './ingest-error'
import type { ByteUnit } from './ingest-helpers'
import { BYTE_UNIT_OPTIONS, bytesToUnitValue, unitValueToBytes } from './ingest-helpers'

/** 规则配置表单结构 */
interface IngestRuleFormValues {
  package_max_value: number
  package_max_unit: ByteUnit
  file_max_value: number
  file_max_unit: ByteUnit
  allowed_formats: IngestAllowedFormat[]
  name_charset: IngestNameCharset
  name_max_length: number
  verify_integrity: boolean
  verify_dir_structure: boolean
}

/**
 * 将后端规则值填充为表单结构
 * @param rule - 规则或默认值对象
 */
const toFormValues = (rule: {
  package_max_bytes: number
  file_max_bytes: number
  allowed_formats: IngestAllowedFormat[]
  name_charset: IngestNameCharset
  name_max_length: number
  verify_integrity: boolean
  verify_dir_structure: boolean
}): IngestRuleFormValues => {
  const pkg = bytesToUnitValue(rule.package_max_bytes)
  const file = bytesToUnitValue(rule.file_max_bytes)
  return {
    package_max_value: pkg.value,
    package_max_unit: pkg.unit,
    file_max_value: file.value,
    file_max_unit: file.unit,
    allowed_formats: rule.allowed_formats,
    name_charset: rule.name_charset,
    name_max_length: rule.name_max_length,
    verify_integrity: rule.verify_integrity,
    verify_dir_structure: rule.verify_dir_structure,
  }
}

/**
 * 项目接入规则配置页（接口：GET / PUT /v1/projects/{project_id}/ingest-rule）
 */
export const IngestRulePage = () => {
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const [form] = Form.useForm<IngestRuleFormValues>()
  const globalProjectId = useAppStore((s) => s.currentProjectId)
  const { isSuperAdmin, has } = usePermissions()

  const { data: currentUser } = useQuery(currentUserQueryOptions)

  /** 直接使用顶栏当前选中的项目 ID */
  const selectedProjectId = Number(globalProjectId) || undefined

  const ruleQuery = useQuery(ingestRuleQueryOptions(selectedProjectId))
  const projectDetailQuery = useQuery({
    ...projectDetailQueryOptions(selectedProjectId ?? 0),
    enabled: selectedProjectId !== undefined && selectedProjectId > 0,
  })

  // 仅系统管理员或项目 owner（且拥有规则更新权限）可编辑保存
  const canEdit = useMemo(() => {
    if (isSuperAdmin) return true
    if (!has(PERMISSION.ingestRuleUpdate)) return false
    const ownerId = projectDetailQuery.data?.owner_id
    const currentUserId = currentUser?.user_id
    return ownerId !== undefined && currentUserId !== undefined && ownerId === currentUserId
  }, [isSuperAdmin, has, projectDetailQuery.data?.owner_id, currentUser?.user_id])

  const rule = ruleQuery.data?.rule ?? null
  const defaults = ruleQuery.data?.defaults
  const displayRule = rule ?? defaults
  const canEditRule = canEdit && Boolean(rule)

  // 规则加载或版本号变更时同步表单（项目未配置自定义规则时以平台默认值作为只读参考）
  useEffect(() => {
    if (!displayRule) return
    form.setFieldsValue(toFormValues(displayRule))
  }, [displayRule, form])

  const saveMutation = useMutation({
    mutationFn: async (values: IngestRuleFormValues) => {
      if (!selectedProjectId || !rule) throw new Error('请先选择项目')
      const candidate = {
        package_max_bytes: unitValueToBytes(values.package_max_value, values.package_max_unit),
        file_max_bytes: unitValueToBytes(values.file_max_value, values.file_max_unit),
        allowed_formats: values.allowed_formats,
        name_charset: values.name_charset,
        name_max_length: values.name_max_length,
        verify_integrity: values.verify_integrity,
        verify_dir_structure: values.verify_dir_structure,
        rule_version: rule.rule_version,
      }
      const parsed = ingestRuleUpdateSchema.safeParse(candidate)
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? '规则参数校验失败')
      }
      return updateIngestRule(selectedProjectId, parsed.data)
    },
    onSuccess: async () => {
      message.success('接入规则已保存，对后续新建接入任务生效')
      await queryClient.invalidateQueries({
        queryKey: [...INGEST_RULES_QUERY_KEY, selectedProjectId],
      })
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      if (parsed.code === 'ingest_rule_version_conflict') {
        message.warning('规则已被他人更新，已为您刷新最新配置，请确认后重新保存')
        void ruleQuery.refetch()
        return
      }
      message.error(formatIngestError(error, '保存接入规则失败'))
    },
  })

  const handleResetDefaults = () => {
    if (!defaults) return
    form.setFieldsValue(toFormValues(defaults))
    message.info('已填入平台默认值，请核对后点击「保存规则」生效')
  }

  return (
    <div className="w-full">
      <div className="mb-3">
        <Link to="/dataset/ingestion">
          <Button
            type="text"
            size="small"
            icon={<ArrowLeft size={15} strokeWidth={1.75} aria-hidden />}
            className="-ms-1.5"
          >
            返回接入任务列表
          </Button>
        </Link>
      </div>

      <PageHeader
        title="接入规则配置"
        description={
          projectDetailQuery.data?.name
            ? `当前项目：${projectDetailQuery.data.name}。配置单包/单文件大小上限、允许格式、命名规范及默认校验项；修改仅影响之后新建的接入任务。`
            : '按当前顶部所选项目配置单包/单文件大小上限、允许格式、命名规范及默认校验项；修改仅影响之后新建的接入任务。'
        }
        extra={
          canEditRule && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                icon={<RotateCcw size={15} strokeWidth={1.75} />}
                disabled={!defaults || saveMutation.isPending}
                onClick={handleResetDefaults}
              >
                恢复默认
              </Button>
              <Button
                type="primary"
                icon={<Save size={15} strokeWidth={1.75} />}
                loading={saveMutation.isPending}
                disabled={!rule}
                onClick={() => form.submit()}
              >
                保存规则
              </Button>
            </div>
          )
        }
      />

      {!selectedProjectId && (
        <Alert
          type="info"
          showIcon
          className="mb-4"
          title="请先在顶部切换栏选择一个项目以查看或配置接入规则"
        />
      )}

      {selectedProjectId && !ruleQuery.isPending && !ruleQuery.isError && !rule && defaults && (
        <Alert
          type="info"
          showIcon
          className="mb-4"
          title="当前项目尚未配置自定义接入规则，以下展示平台默认规则参考。"
        />
      )}

      {!canEdit && rule && (
        <Alert
          type="info"
          showIcon
          className="mb-4"
          title="当前为只读模式：仅项目负责人或系统管理员可编辑并保存项目接入规则。"
        />
      )}

      {selectedProjectId && ruleQuery.isError && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          title={formatIngestError(ruleQuery.error, '项目接入规则加载失败')}
          action={
            <Button size="small" onClick={() => void ruleQuery.refetch()}>
              重试
            </Button>
          }
        />
      )}

      {selectedProjectId && ruleQuery.isPending ? (
        <div className="rounded-xl border border-line bg-card p-6 shadow-card">
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      ) : displayRule ? (
        <Form<IngestRuleFormValues>
          form={form}
          layout="vertical"
          disabled={!canEditRule}
          onFinish={(values) => saveMutation.mutate(values)}
          className="space-y-4"
        >
          <SectionCard
            title="文件与容量限制"
            extra={
              rule?.updated_at ? (
                <span className="text-xs text-fg-3 tabular-nums">
                  最近更新 {formatDateTime(rule.updated_at)}
                </span>
              ) : null
            }
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Form.Item
                label="单个数据包大小上限"
                required
                extra={
                  defaults
                    ? `平台默认：${formatBytes(defaults.package_max_bytes)}；本地上传选择文件时将实时校验此上限`
                    : undefined
                }
              >
                <div className="flex items-center gap-2">
                  <Form.Item
                    name="package_max_value"
                    noStyle
                    rules={[
                      { required: true, message: '请输入单个数据包大小上限' },
                      { type: 'number', min: 1, message: '数值必须大于 0' },
                    ]}
                  >
                    <InputNumber min={1} className="w-36!" />
                  </Form.Item>
                  <Form.Item name="package_max_unit" noStyle>
                    <Select
                      aria-label="数据包大小单位"
                      className="w-24"
                      options={BYTE_UNIT_OPTIONS}
                    />
                  </Form.Item>
                </div>
              </Form.Item>

              <Form.Item
                label="单个文件大小上限"
                required
                extra={
                  defaults
                    ? `平台默认：${formatBytes(defaults.file_max_bytes)}；不能大于单个数据包大小上限`
                    : '不能大于单个数据包大小上限'
                }
              >
                <div className="flex items-center gap-2">
                  <Form.Item
                    name="file_max_value"
                    noStyle
                    dependencies={['package_max_value', 'package_max_unit', 'file_max_unit']}
                    rules={[
                      { required: true, message: '请输入单个文件大小上限' },
                      { type: 'number', min: 1, message: '数值必须大于 0' },
                      ({ getFieldValue }) => ({
                        validator: async (_, value: number | undefined) => {
                          if (value === undefined) return
                          const pkgVal = getFieldValue('package_max_value') as number | undefined
                          const pkgUnit = getFieldValue('package_max_unit') as ByteUnit | undefined
                          const fileUnit = getFieldValue('file_max_unit') as ByteUnit | undefined
                          if (!pkgVal || !pkgUnit || !fileUnit) return
                          if (
                            unitValueToBytes(value, fileUnit) > unitValueToBytes(pkgVal, pkgUnit)
                          ) {
                            throw new Error('单个文件大小上限不能大于单个数据包大小上限')
                          }
                        },
                      }),
                    ]}
                  >
                    <InputNumber min={1} className="w-36!" />
                  </Form.Item>
                  <Form.Item name="file_max_unit" noStyle>
                    <Select
                      aria-label="单文件大小单位"
                      className="w-24"
                      options={BYTE_UNIT_OPTIONS}
                    />
                  </Form.Item>
                </div>
              </Form.Item>
            </div>
          </SectionCard>

          <SectionCard title="文件格式与命名规范">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Form.Item
                name="allowed_formats"
                label="允许的文件格式"
                required
                className="sm:col-span-2"
                rules={[
                  {
                    validator: async (_, value: string[] | undefined) => {
                      if (!value || value.length === 0) {
                        throw new Error('请至少选择一种允许的文件格式')
                      }
                    },
                  },
                ]}
              >
                <Checkbox.Group options={IngestAllowedFormat.options} />
              </Form.Item>

              <Form.Item
                name="name_charset"
                label="允许的文件名字符集"
                required
                rules={[{ required: true, message: '请选择允许的文件名字符集' }]}
              >
                <Select options={IngestNameCharset.options} />
              </Form.Item>

              <Form.Item
                name="name_max_length"
                label="文件名长度上限（字符）"
                required
                rules={[
                  { required: true, message: '请输入文件名长度上限' },
                  { type: 'number', min: 1, max: 255, message: '长度上限范围为 1 至 255' },
                ]}
              >
                <InputNumber min={1} max={255} precision={0} className="w-40!" />
              </Form.Item>
            </div>
          </SectionCard>

          <SectionCard title="默认核验开关">
            <div className="divide-y divide-line">
              <div className="flex items-center justify-between gap-4 py-3 first:pt-0">
                <div>
                  <div className="text-sm font-medium text-fg">完整性校验</div>
                  <div className="mt-0.5 text-xs text-fg-3">
                    传输完成后核验文件完整性与声明大小是否一致
                  </div>
                </div>
                <Form.Item name="verify_integrity" valuePropName="checked" noStyle>
                  <Switch aria-label="完整性校验" />
                </Form.Item>
              </div>

              <div className="flex items-center justify-between gap-4 py-3 last:pb-0">
                <div>
                  <div className="text-sm font-medium text-fg">目录结构规范</div>
                  <div className="mt-0.5 text-xs text-fg-3">
                    接入核验阶段检查数据包目录结构是否符合平台规范
                  </div>
                </div>
                <Form.Item name="verify_dir_structure" valuePropName="checked" noStyle>
                  <Switch aria-label="目录结构规范" />
                </Form.Item>
              </div>
            </div>
          </SectionCard>
        </Form>
      ) : null}
    </div>
  )
}
