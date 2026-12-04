import type { FormRule } from 'antd'
import type { SettingItem, SettingUpdate } from '@/api/settings'

/** 配置分组区块的标题与说明 */
export interface SettingGroupMeta {
  /** 卡片标题 */
  title: string
  /** 标题旁辅助说明 */
  sub: string
}

/** 按后端分组聚合后的配置组 */
export interface SettingGroup {
  /** 分组标识（如 account_security） */
  group: string
  /** 分组显示名（如 账号安全，直接用于 Tab 标签） */
  groupName: string
  /** 该分组下的配置项（保持后端声明顺序） */
  items: SettingItem[]
}

/** 数值型配置项元数据 */
export interface NumberFieldMeta {
  kind: 'number'
  min: number
  max: number
  defaultValue: number
  description?: string
}

/** 开关型配置项元数据 */
export interface BooleanFieldMeta {
  kind: 'boolean'
  defaultValue: boolean
  description?: string
}

/** 文本型配置项元数据 */
export interface TextFieldMeta {
  kind: 'text'
  required?: boolean
  maxLength?: number
  defaultValue: string
  placeholder?: string
  /** 是否为地址/标识类输入（关闭浏览器自动纠错与首字母大写） */
  identifier?: boolean
  description?: string
}

/** 配置项前端展示与校验元数据 */
export type SettingFieldMeta = NumberFieldMeta | BooleanFieldMeta | TextFieldMeta

/** 表单字段值类型 */
export type SettingFormValue = number | boolean | string

/** 单个配置分组的表单值映射 */
export type SettingFormValues = Record<string, SettingFormValue>

/** 已知配置分组的卡片标题与说明 */
const GROUP_META: Record<string, SettingGroupMeta> = {
  account_security: {
    title: '账号安全策略',
    sub: '密码强度、登录失败锁定与会话有效期配置，修改后立即对全部账号生效',
  },
  data_security: {
    title: '数据安全策略',
    sub: '数据导出链接有效期、溯源水印与存储加密等安全保护配置',
  },
  task: {
    title: '任务运行参数',
    sub: '平台任务调度并发上限与单流程编排节点限制',
  },
  quality: {
    title: '质量检验参数',
    sub: '数据质量检验合格判定标准配置',
  },
  storage: {
    title: '存储服务配置',
    sub: '数据接入与分发所使用的对象存储服务参数',
  },
  audit: {
    title: '审计日志策略',
    sub: '安全审计与操作记录的存储留存周期配置',
  },
}

/** 已知配置项的控件类型、校验范围与辅助说明 */
const FIELD_META: Record<string, SettingFieldMeta> = {
  /* ------------------------------ 账号安全 ------------------------------ */
  'security.password.min_length': {
    kind: 'number',
    min: 6,
    max: 64,
    defaultValue: 10,
    description: '新建密码或修改密码时要求的最少字符数',
  },
  'security.password.expire_days': {
    kind: 'number',
    min: 1,
    max: 3650,
    defaultValue: 90,
    description: '超过有效期后需重新设置密码',
  },
  'security.login.max_failures': {
    kind: 'number',
    min: 1,
    max: 20,
    defaultValue: 5,
    description: '连续登录失败达到该次数后锁定账号',
  },
  'security.login.lock_minutes': {
    kind: 'number',
    min: 1,
    max: 1440,
    defaultValue: 30,
    description: '账号被锁定后自动解锁的等待时长',
  },
  'security.session.timeout_minutes': {
    kind: 'number',
    min: 1,
    max: 1440,
    defaultValue: 30,
    description: '无操作超过该时长后需要重新登录',
  },
  'security.session.refresh_expire_days': {
    kind: 'number',
    min: 1,
    max: 365,
    defaultValue: 7,
    description: '刷新令牌的有效期，超过后需重新登录',
  },

  /* ------------------------------ 数据安全 ------------------------------ */
  'security.data.download_link_expire_days': {
    kind: 'number',
    min: 1,
    max: 365,
    defaultValue: 7,
    description: '数据导出与分发任务生成下载链接的默认有效天数',
  },
  'security.data.watermark': {
    kind: 'boolean',
    defaultValue: true,
    description: '开启后导出的数据文件自动嵌入溯源水印',
  },
  'security.data.download_link_restriction': {
    kind: 'boolean',
    defaultValue: true,
    description: '开启后下载链接仅限授权用户或受控环境访问',
  },
  'security.data.storage_encryption': {
    kind: 'boolean',
    defaultValue: true,
    description: '开启后落盘存储的数据集与产物启用加密保护',
  },

  /* -------------------------------- 任务 -------------------------------- */
  'task.max_concurrency': {
    kind: 'number',
    min: 1,
    max: 10000,
    defaultValue: 512,
    description: '平台可同时调度执行的任务数量上限',
  },
  'task.max_nodes': {
    kind: 'number',
    min: 1,
    max: 256,
    defaultValue: 16,
    description: '单个流程编排方案允许配置的最大节点数',
  },

  /* -------------------------------- 质量 -------------------------------- */
  'quality.pass_score': {
    kind: 'number',
    min: 0,
    max: 100,
    defaultValue: 60,
    description: '低于该分值的数据判定为不合格并进入低效隔离',
  },

  /* -------------------------------- 存储 -------------------------------- */
  'storage.endpoint': {
    kind: 'text',
    required: false,
    maxLength: 255,
    defaultValue: '',
    placeholder: '如 https://obs.wmgen.cn，留空使用默认存储配置',
    identifier: true,
    description: '数据接入与分发所使用的对象存储服务地址',
  },

  /* ------------------------------ 审计日志 ------------------------------ */
  'audit.retention_days': {
    kind: 'number',
    min: 1,
    max: 3650,
    defaultValue: 180,
    description: '安全审计日志的最长保留天数，超期后按归档清理策略处理',
  },
}

/**
 * 获取配置分组的卡片标题与说明；未知分组回退到后端返回的 group_name
 * @param group - 分组标识
 * @param groupName - 后端返回的分组名称
 * @returns 分组标题与说明
 */
export const resolveGroupMeta = (group: string, groupName: string): SettingGroupMeta =>
  GROUP_META[group] ?? {
    title: `${groupName}配置`,
    sub: '修改后对本系统全部用户生效',
  }

/**
 * 获取单条配置项的前端控件元数据；未知配置项按当前值形态自动推断控件类型
 * @param item - 后端返回的配置项
 * @returns 控件元数据
 */
export const resolveFieldMeta = (item: SettingItem): SettingFieldMeta => {
  const known = FIELD_META[item.key]
  if (known) return known

  const normalized = item.value.trim().toLowerCase()
  if (normalized === 'true' || normalized === 'false') {
    return {
      kind: 'boolean',
      defaultValue: normalized === 'true',
    }
  }
  return {
    kind: 'text',
    required: false,
    maxLength: 255,
    defaultValue: item.value,
  }
}

/**
 * 按后端返回的 group 聚合配置项，保留首次出现的分组顺序与组内声明顺序
 * @param items - 后端返回的全部配置项
 * @returns 分组列表
 */
export const groupSettings = (items: SettingItem[]): SettingGroup[] => {
  const map = new Map<string, SettingGroup>()
  for (const item of items) {
    let bucket = map.get(item.group)
    if (!bucket) {
      bucket = { group: item.group, groupName: item.group_name, items: [] }
      map.set(item.group, bucket)
    }
    bucket.items.push(item)
  }
  return Array.from(map.values())
}

/**
 * 将后端字符串值解析为对应控件的表单值
 * @param meta - 字段元数据
 * @param raw - 后端返回的字符串值
 * @returns 解析后的表单值
 */
export const parseSettingValue = (meta: SettingFieldMeta, raw?: string): SettingFormValue => {
  if (meta.kind === 'number') {
    if (!raw?.trim()) return meta.defaultValue
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? parsed : meta.defaultValue
  }
  if (meta.kind === 'boolean') {
    if (!raw?.trim()) return meta.defaultValue
    const normalized = raw.trim().toLowerCase()
    if (normalized === 'true' || normalized === '1') return true
    if (normalized === 'false' || normalized === '0') return false
    return meta.defaultValue
  }
  return raw ?? meta.defaultValue
}

/**
 * 生成指定分组的表单初始值
 * @param groupItems - 当前分组的配置项列表
 * @param sourceItems - 最新配置项数据源（缺省使用 groupItems 自身）
 * @returns 以配置 key 为键的表单值对象
 */
export const buildGroupFormValues = (
  groupItems: SettingItem[],
  sourceItems: SettingItem[] = groupItems,
): SettingFormValues => {
  const stored = new Map(sourceItems.map((item) => [item.key, item.value]))
  return Object.fromEntries(
    groupItems.map((item) => {
      const meta = resolveFieldMeta(item)
      return [item.key, parseSettingValue(meta, stored.get(item.key))]
    }),
  )
}

/**
 * 将分组表单值序列化为后端批量更新接口所需的字符串键值对
 * @param groupItems - 当前分组的配置项列表
 * @param values - 表单提交值
 * @returns 待提交的 SettingUpdate 数组
 */
export const serializeGroupFormValues = (
  groupItems: SettingItem[],
  values: SettingFormValues,
): SettingUpdate[] =>
  groupItems.map((item) => {
    const meta = resolveFieldMeta(item)
    const raw = values[item.key]
    if (meta.kind === 'boolean') {
      return { key: item.key, value: raw ? 'true' : 'false' }
    }
    if (meta.kind === 'number') {
      return { key: item.key, value: String(raw ?? meta.defaultValue) }
    }
    return { key: item.key, value: typeof raw === 'string' ? raw.trim() : '' }
  })

/**
 * 根据字段元数据生成 antd Form 校验规则（与后端 SettingUpdate 约束对齐）
 * @param display - 配置项显示名称
 * @param meta - 字段元数据
 * @returns 校验规则列表
 */
export const buildFieldRules = (display: string, meta: SettingFieldMeta): FormRule[] => {
  if (meta.kind === 'number') {
    return [
      { required: true, message: `请输入${display}` },
      {
        type: 'number',
        min: meta.min,
        max: meta.max,
        message: `${display}需在 ${meta.min} ~ ${meta.max} 之间`,
      },
    ]
  }
  if (meta.kind === 'text') {
    const maxLength = meta.maxLength ?? 255
    const rules: FormRule[] = []
    if (meta.required) {
      rules.push({ required: true, whitespace: true, message: `请输入${display}` })
    }
    rules.push({ max: maxLength, message: `${display}不超过 ${maxLength} 个字符` })
    return rules
  }
  return []
}
