import { useMutation } from '@tanstack/react-query'
import { Alert, Button, Form, Input, Radio, Select, Switch } from 'antd'
import { PlugZap } from 'lucide-react'
import { useMemo, useState } from 'react'
import type {
  StorageConnectivityResult,
  StorageSourceFormValues,
  StorageSourceRecord,
} from '@/api/storage-sources'
import {
  createStorageSource,
  STORAGE_SOURCES_QUERY_KEY,
  storageSourceFormSchema,
  testStorageSourceDraft,
  toStorageSourceCreateInput,
  toStorageSourceTestDraftInput,
  toStorageSourceUpdateInput,
  updateStorageSource,
} from '@/api/storage-sources'
import { FormDrawer } from '@/components/FormDrawer'
import { StorageAuthType, StorageSourceType, StorageTestStage } from '@/constants/enums'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { zodRule } from '@/lib/form'
import { getErrorMessage } from '@/lib/http'

interface StorageSourceFormDrawerProps {
  /** 是否打开 */
  open: boolean
  /** 编辑的存储源；为空时为新建 */
  source?: StorageSourceRecord
  /** 关闭回调 */
  onClose: () => void
}

/** 新建存储源默认表单值 */
const CREATE_INITIAL_VALUES: StorageSourceFormValues = {
  name: '',
  type: 'object_storage',
  endpoint_url: '',
  region: '',
  default_bucket: '',
  auth_type: 'ak_sk',
  access_key_id: '',
  secret_access_key: '',
  description: '',
  is_default: false,
}

/**
 * 根据编辑对象生成初始表单值
 * @param source - 待编辑的存储源记录
 * @returns 表单初始值
 */
const buildInitialValues = (source?: StorageSourceRecord): StorageSourceFormValues => {
  if (!source) return CREATE_INITIAL_VALUES
  return {
    name: source.name,
    type: source.type,
    endpoint_url: source.endpoint_url,
    region: source.region,
    default_bucket: source.default_bucket,
    auth_type: source.auth_type,
    access_key_id: source.access_key_id ?? '',
    secret_access_key: '',
    description: source.description ?? '',
    is_default: source.is_default,
  }
}

/**
 * 新建 / 编辑平台存储源表单抽屉，支持保存前实时测试连接（POST /v1/storage-sources/test）
 * @param props - 抽屉开关、编辑对象与关闭回调
 */
export const StorageSourceFormDrawer = ({
  open,
  source,
  onClose,
}: StorageSourceFormDrawerProps) => {
  const isEdit = Boolean(source)
  const [form] = Form.useForm<StorageSourceFormValues>()
  const shape = storageSourceFormSchema.shape

  const watchedAuthType = Form.useWatch('auth_type', form) ?? source?.auth_type ?? 'ak_sk'
  const watchedEndpointUrl = Form.useWatch('endpoint_url', form)
  const watchedRegion = Form.useWatch('region', form)
  const watchedBucket = Form.useWatch('default_bucket', form)
  const watchedAccessKeyId = Form.useWatch('access_key_id', form)
  const watchedSecretKey = Form.useWatch('secret_access_key', form)

  const isAkSk = watchedAuthType === 'ak_sk'

  /** 编辑态且未改 AK / 鉴权方式、且服务端已存密钥时，留空 Secret Access Key 可沿用原密钥 */
  const canReuseSavedSecret = Boolean(
    source &&
    source.has_secret_key &&
    source.auth_type === 'ak_sk' &&
    isAkSk &&
    (watchedAccessKeyId ?? '').trim() === (source.access_key_id ?? ''),
  )

  const [draftTestState, setDraftTestState] = useState<{
    fingerprint: string
    result: StorageConnectivityResult
  } | null>(null)
  const [draftTestError, setDraftTestError] = useState<string | null>(null)

  const connectionFingerprint = useMemo(
    () =>
      JSON.stringify({
        sourceId: source?.id ?? null,
        endpoint_url: (watchedEndpointUrl ?? '').trim(),
        region: (watchedRegion ?? '').trim(),
        default_bucket: (watchedBucket ?? '').trim(),
        auth_type: watchedAuthType,
        access_key_id: isAkSk ? (watchedAccessKeyId ?? '').trim() : '',
        secret_access_key: isAkSk ? (watchedSecretKey ?? '').trim() : '',
      }),
    [
      source?.id,
      watchedEndpointUrl,
      watchedRegion,
      watchedBucket,
      watchedAuthType,
      isAkSk,
      watchedAccessKeyId,
      watchedSecretKey,
    ],
  )

  const isTestStale =
    draftTestState !== null && draftTestState.fingerprint !== connectionFingerprint

  const handleClose = () => {
    setDraftTestState(null)
    setDraftTestError(null)
    onClose()
  }

  const saveMutation = useActionMutation({
    mutationFn: (values: StorageSourceFormValues) =>
      source
        ? updateStorageSource(source.id, toStorageSourceUpdateInput(values))
        : createStorageSource(toStorageSourceCreateInput(values)),
    successMessage: isEdit ? '存储源配置已更新' : '存储源已创建',
    invalidateKeys: [STORAGE_SOURCES_QUERY_KEY],
    onSuccess: handleClose,
  })

  const draftTestMutation = useMutation({
    mutationFn: async () => {
      const fieldsToValidate: Array<keyof StorageSourceFormValues> = [
        'endpoint_url',
        'region',
        'default_bucket',
        'auth_type',
      ]
      if (isAkSk) {
        fieldsToValidate.push('access_key_id', 'secret_access_key')
      }
      await form.validateFields(fieldsToValidate)
      const values = form.getFieldsValue([
        'endpoint_url',
        'region',
        'default_bucket',
        'auth_type',
        'access_key_id',
        'secret_access_key',
      ])
      const reuseSourceId =
        canReuseSavedSecret && !values.secret_access_key?.trim() ? (source?.id ?? null) : null
      const payload = toStorageSourceTestDraftInput(values, reuseSourceId)
      const fingerprint = connectionFingerprint
      const result = await testStorageSourceDraft(payload)
      return { result, fingerprint }
    },
    onMutate: () => {
      setDraftTestError(null)
    },
    onSuccess: ({ result, fingerprint }) => {
      setDraftTestState({ result, fingerprint })
      setDraftTestError(null)
    },
    onError: (error) => {
      // 忽略表单校验未通过错误（AntD 已在字段下方高亮提示）
      if (typeof error === 'object' && error !== null && 'errorFields' in error) return
      setDraftTestState(null)
      setDraftTestError(getErrorMessage(error, '连通测试请求失败，请稍后重试'))
    },
  })

  return (
    <FormDrawer<StorageSourceFormValues>
      open={open}
      form={form}
      width={640}
      title={isEdit ? `编辑存储源 · ${source?.name}` : '新建存储源'}
      onClose={handleClose}
      onSubmit={(values) => saveMutation.mutate(values)}
      submitting={saveMutation.isPending}
      submitText={isEdit ? '保存' : '创建'}
      initialValues={buildInitialValues(source)}
      header={
        <Alert
          type="info"
          showIcon
          className="mb-4!"
          title="保存前建议先执行「测试连接」验证配置；仅启用且最近连通性测试正常的存储源会出现在数据接入下拉列表中。"
        />
      }
      footerExtra={
        <Button
          htmlType="button"
          icon={<PlugZap size={15} strokeWidth={1.75} />}
          loading={draftTestMutation.isPending}
          onClick={() => draftTestMutation.mutate()}
        >
          测试连接
        </Button>
      }
      footer={
        <div className="mt-2 space-y-2">
          {draftTestError && (
            <Alert type="error" showIcon title="连通测试请求失败" description={draftTestError} />
          )}
          {draftTestState && (
            <Alert
              type={draftTestState.result.healthy ? 'success' : 'error'}
              showIcon
              title={
                draftTestState.result.healthy
                  ? '连接测试通过'
                  : `连接测试失败${draftTestState.result.stage ? `（失败环节：${StorageTestStage.getLabel(draftTestState.result.stage)}）` : ''}`
              }
              description={
                <div className="space-y-1">
                  <div>
                    {draftTestState.result.healthy
                      ? '接入地址可达、鉴权校验通过且默认存储桶可读。'
                      : (draftTestState.result.message ?? '请检查接入地址、凭据与默认存储桶配置。')}
                  </div>
                  {isTestStale && (
                    <div className="text-xs text-warning">
                      连接参数已变更，当前测试结果可能已过期，建议重新测试连接。
                    </div>
                  )}
                </div>
              }
            />
          )}
        </div>
      }
    >
      <Form.Item name="name" label="存储源名称" required rules={[zodRule(shape.name)]}>
        <Input placeholder="例如：生产集群 OSS" maxLength={64} showCount />
      </Form.Item>

      <Form.Item
        name="type"
        label="存储源类型"
        required
        rules={[zodRule(shape.type)]}
        extra={isEdit ? '存储源类型创建后不可变更' : undefined}
      >
        <Select options={StorageSourceType.options} disabled={isEdit} />
      </Form.Item>

      <Form.Item
        name="endpoint_url"
        label="接入地址"
        required
        rules={[zodRule(shape.endpoint_url)]}
        className="sm:col-span-2"
        extra="S3 兼容对象存储接入地址，需以 http:// 或 https:// 开头"
      >
        <Input
          placeholder="例如：https://oss.example.com:9000"
          maxLength={512}
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
        />
      </Form.Item>

      <Form.Item
        name="region"
        label="存储区域"
        rules={[zodRule(shape.region)]}
        extra="选填，留空时使用服务端默认区域"
      >
        <Input
          placeholder="选填，例如：us-east-1"
          maxLength={64}
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
        />
      </Form.Item>

      <Form.Item
        name="default_bucket"
        label="默认存储桶"
        required
        rules={[zodRule(shape.default_bucket)]}
        extra="用于连通性测试，并作为数据接入时的默认桶参考"
      >
        <Input
          placeholder="例如：wmdata-raw"
          maxLength={255}
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
        />
      </Form.Item>

      <Form.Item
        name="auth_type"
        label="鉴权方式"
        required
        rules={[zodRule(shape.auth_type)]}
        className="sm:col-span-2"
      >
        <Radio.Group options={StorageAuthType.options} />
      </Form.Item>

      {isAkSk && (
        <>
          <Form.Item
            name="access_key_id"
            label="Access Key ID"
            required
            rules={[
              {
                validator: async (_rule, value: string | undefined) => {
                  const trimmed = value?.trim() ?? ''
                  if (!trimmed) throw new Error('请输入 Access Key ID')
                  if (trimmed.length > 256) throw new Error('Access Key ID 不超过 256 个字符')
                },
              },
            ]}
          >
            <Input
              placeholder="请输入 Access Key ID"
              maxLength={256}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
            />
          </Form.Item>

          <Form.Item
            name="secret_access_key"
            label="Secret Access Key"
            required={!canReuseSavedSecret}
            dependencies={['access_key_id', 'auth_type']}
            rules={[
              {
                validator: async (_rule, value: string | undefined) => {
                  const trimmed = value?.trim() ?? ''
                  if (!trimmed && !canReuseSavedSecret) {
                    throw new Error(
                      isEdit
                        ? '修改 Access Key ID 或切换鉴权方式时必须填写 Secret Access Key'
                        : '请输入 Secret Access Key',
                    )
                  }
                  if (trimmed.length > 512) throw new Error('Secret Access Key 不超过 512 个字符')
                },
              },
            ]}
            extra={
              canReuseSavedSecret
                ? '留空表示沿用已保存密钥；修改 Access Key ID 时需重新填写'
                : '密钥仅用于加密保存或实时连接测试，接口永不回显'
            }
          >
            <Input.Password
              placeholder={
                canReuseSavedSecret ? '已保存密钥，留空沿用原密钥' : '请输入 Secret Access Key'
              }
              maxLength={512}
              autoComplete="new-password"
            />
          </Form.Item>
        </>
      )}

      <Form.Item
        name="description"
        label="用途说明"
        rules={[zodRule(shape.description)]}
        className="sm:col-span-2"
      >
        <Input.TextArea
          rows={2}
          placeholder="选填，说明该存储源的用途或数据范围"
          maxLength={512}
          showCount
        />
      </Form.Item>

      <Form.Item
        name="is_default"
        label="设为平台默认存储源"
        valuePropName="checked"
        className="sm:col-span-2"
        extra="本地数据包上传任务将写入平台默认存储源；开启后将自动取消原默认存储源的默认标记。"
      >
        <Switch checkedChildren="是" unCheckedChildren="否" />
      </Form.Item>
    </FormDrawer>
  )
}
