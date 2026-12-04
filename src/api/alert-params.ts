import type { AlertTypeInfo } from './alerts'

/** 规则参数可选项值类型 */
export type AlertParamOptionValue = string | number

/** 规则参数可选项（对应 param_schema 字段或 items 中的 options 元素） */
export interface AlertParamOption {
  value: AlertParamOptionValue
  label: string
  description?: string
}

/** 动态规则参数控件类型 */
export type AlertParamFieldKind =
  'multi_select' | 'tags' | 'select' | 'number' | 'integer' | 'boolean' | 'text'

/** 归一化后的单个规则参数字段元数据 */
export interface NormalizedAlertParamField {
  /** 参数键名（如 states / operator / threshold） */
  key: string
  /** 控件渲染形态 */
  kind: AlertParamFieldKind
  /** 字段显示名 */
  label: string
  /** 字段辅助说明 */
  description?: string
  /** 是否必填 */
  required: boolean
  /** 枚举可选项（用于 multi_select / select） */
  options: AlertParamOption[]
  /** 数组项基础类型（用于 tags 模式） */
  itemType?: 'string' | 'number' | 'integer'
  /** 数组最少项数 */
  minItems?: number
  /** 数组最多项数 */
  maxItems?: number
  /** 数值最小值 */
  min?: number
  /** 数值最大值 */
  max?: number
  /** 数值步长 */
  step?: number
  /** 数值单位后缀（如 %） */
  unit?: string
  /** 默认值 */
  defaultValue?: unknown
}

/** 单条规则参数校验错误项 */
export interface AlertRuleParamIssue {
  key: string
  message: string
}

/** 判断值是否为普通键值对象 */
const isPlainRecord = (val: unknown): val is Record<string, unknown> =>
  Boolean(val) && typeof val === 'object' && !Array.isArray(val)

/** 解析 param_schema 中的 options 数组 */
const parseParamOptions = (rawOptions: unknown): AlertParamOption[] => {
  if (!Array.isArray(rawOptions)) return []
  const result: AlertParamOption[] = []
  for (const item of rawOptions) {
    if (
      isPlainRecord(item) &&
      (typeof item.value === 'string' || typeof item.value === 'number') &&
      typeof item.label === 'string'
    ) {
      result.push({
        value: item.value,
        label: item.label,
        description:
          typeof item.description === 'string' && item.description.trim()
            ? item.description.trim()
            : undefined,
      })
    }
  }
  return result
}

/** 从参数说明文案中提取单位后缀（如 "单位 %" → "%"） */
const extractUnitFromDescription = (description?: string): string | undefined => {
  if (!description) return undefined
  const match = /单位[：:\s]*([%a-zA-Z\u4e00-\u9fa5/]+?)(?:[，,。；;）)\s]|$)/.exec(description)
  return match?.[1]
}

/**
 * 提取规则参数 Schema 字段映射：
 * 原生支持后端 `/api/v1/alerts/types` 的扁平字段字典结构，同时兼容标准 JSON Schema 的 `properties` 包装结构。
 * @param paramSchema - 告警类型中的 param_schema
 */
const extractSchemaFieldRecord = (
  paramSchema?: Record<string, unknown>,
): Record<string, unknown> => {
  if (!paramSchema) return {}
  if (isPlainRecord(paramSchema.properties)) {
    const wrapperKeys = new Set([
      'type',
      'properties',
      'required',
      'title',
      'description',
      'additionalProperties',
    ])
    if (Object.keys(paramSchema).every((k) => wrapperKeys.has(k))) {
      return paramSchema.properties
    }
  }
  return paramSchema
}

/**
 * 从内置告警类型安全克隆默认参数，作为规则的初始 params 值
 * @param alertType - 内置告警类型元数据
 * @returns 默认参数副本
 */
export const resolveRuleDefaultParams = (alertType?: AlertTypeInfo): Record<string, unknown> => {
  if (!alertType) return {}
  try {
    return structuredClone(alertType.default_params)
  } catch {
    return { ...alertType.default_params }
  }
}

/**
 * 合并告警类型默认参数与当前规则参数：
 * 未显式设置的字段自动补齐 default_params，已显式编辑的字段（含清空后的 null / 空数组）原样保留。
 * @param alertType - 内置告警类型元数据
 * @param params - 当前受控规则参数
 */
export const resolveEffectiveRuleParams = (
  alertType?: AlertTypeInfo,
  params?: Record<string, unknown>,
): Record<string, unknown> => ({
  ...resolveRuleDefaultParams(alertType),
  ...(params ?? {}),
})

/**
 * 判断两份规则参数在语义上是否一致（用于判断是否已偏离默认参数）
 * @param current - 当前有效参数
 * @param defaults - 默认参数
 */
export const areRuleParamsEqual = (
  current: Record<string, unknown>,
  defaults: Record<string, unknown>,
): boolean => {
  const keys = new Set([...Object.keys(current), ...Object.keys(defaults)])
  for (const key of keys) {
    const a = current[key]
    const b = defaults[key]
    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length || a.some((item, idx) => item !== b[idx])) {
        return false
      }
      continue
    }
    if (a !== b) return false
  }
  return true
}

/**
 * 将告警类型的 param_schema 归一化为有序动态表单字段定义列表
 * @param alertType - 内置告警类型元数据
 * @param fallbackParams - 当告警类型缺失 param_schema 时用于推断兜底控件的参数对象
 * @returns 动态表单字段列表
 */
export const normalizeAlertParamFields = (
  alertType?: AlertTypeInfo,
  fallbackParams?: Record<string, unknown>,
): NormalizedAlertParamField[] => {
  const schemaRecord = extractSchemaFieldRecord(alertType?.param_schema)
  const defaultParams = alertType?.default_params ?? {}
  const topRequiredSet = Array.isArray(alertType?.param_schema?.required)
    ? new Set(
        (alertType.param_schema.required as unknown[]).filter(
          (item): item is string => typeof item === 'string',
        ),
      )
    : undefined

  const schemaKeys = Object.keys(schemaRecord).filter((key) => isPlainRecord(schemaRecord[key]))

  if (schemaKeys.length > 0) {
    return schemaKeys.map((key) => {
      const raw = schemaRecord[key] as Record<string, unknown>
      const rawType = typeof raw.type === 'string' ? raw.type : undefined
      const label =
        (typeof raw.label === 'string' && raw.label.trim()) ||
        (typeof raw.title === 'string' && raw.title.trim()) ||
        key
      const description =
        typeof raw.description === 'string' && raw.description.trim()
          ? raw.description.trim()
          : undefined
      const required =
        typeof raw.required === 'boolean'
          ? raw.required
          : topRequiredSet
            ? topRequiredSet.has(key)
            : true
      const itemsObj = isPlainRecord(raw.items) ? raw.items : undefined
      const directOptions = parseParamOptions(raw.options)
      const itemOptions = parseParamOptions(itemsObj?.options)
      const defaultValue = key in defaultParams ? defaultParams[key] : raw.default

      if (rawType === 'array' || (!rawType && Array.isArray(defaultValue))) {
        const options = itemOptions.length > 0 ? itemOptions : directOptions
        const rawItemType = typeof itemsObj?.type === 'string' ? itemsObj.type : undefined
        return {
          key,
          kind: options.length > 0 ? 'multi_select' : 'tags',
          label,
          description,
          required,
          options,
          itemType: rawItemType === 'number' || rawItemType === 'integer' ? rawItemType : 'string',
          minItems: typeof raw.minItems === 'number' ? raw.minItems : required ? 1 : 0,
          maxItems: typeof raw.maxItems === 'number' ? raw.maxItems : undefined,
          defaultValue,
        }
      }

      if (directOptions.length > 0) {
        return {
          key,
          kind: 'select',
          label,
          description,
          required,
          options: directOptions,
          defaultValue,
        }
      }

      if (rawType === 'boolean' || (!rawType && typeof defaultValue === 'boolean')) {
        return { key, kind: 'boolean', label, description, required, options: [], defaultValue }
      }

      if (
        rawType === 'integer' ||
        rawType === 'number' ||
        (!rawType && typeof defaultValue === 'number')
      ) {
        const kind: AlertParamFieldKind = rawType === 'integer' ? 'integer' : 'number'
        const min =
          typeof raw.minimum === 'number'
            ? raw.minimum
            : typeof raw.min === 'number'
              ? raw.min
              : undefined
        const max =
          typeof raw.maximum === 'number'
            ? raw.maximum
            : typeof raw.max === 'number'
              ? raw.max
              : undefined
        const unit =
          (typeof raw.unit === 'string' && raw.unit.trim()) ||
          extractUnitFromDescription(description)
        return {
          key,
          kind,
          label,
          description,
          required,
          options: [],
          min,
          max,
          step: typeof raw.step === 'number' ? raw.step : undefined,
          unit,
          defaultValue,
        }
      }

      return { key, kind: 'text', label, description, required, options: [], defaultValue }
    })
  }

  // 当 param_schema 为空对象但存在默认参数或回显参数时，按值形态推断基础配置控件
  const inferredSource =
    Object.keys(defaultParams).length > 0 ? defaultParams : (fallbackParams ?? {})
  return Object.entries(inferredSource).map(([key, val]) => {
    if (typeof val === 'boolean') {
      return { key, kind: 'boolean', label: key, required: false, options: [], defaultValue: val }
    }
    if (typeof val === 'number') {
      return {
        key,
        kind: Number.isInteger(val) ? 'integer' : 'number',
        label: key,
        required: true,
        options: [],
        defaultValue: val,
      }
    }
    if (Array.isArray(val)) {
      return {
        key,
        kind: 'tags',
        label: key,
        required: true,
        options: [],
        itemType: val.every((item) => typeof item === 'number') ? 'number' : 'string',
        minItems: 1,
        defaultValue: val,
      }
    }
    return { key, kind: 'text', label: key, required: false, options: [], defaultValue: val }
  })
}

/**
 * 按告警类型的 param_schema 校验规则参数值
 * @param alertType - 内置告警类型元数据
 * @param params - 当前受控参数对象
 * @returns 校验问题列表（为空表示通过）
 */
export const validateAlertRuleParams = (
  alertType?: AlertTypeInfo,
  params?: Record<string, unknown>,
): AlertRuleParamIssue[] => {
  if (!alertType) return []
  const fields = normalizeAlertParamFields(alertType, params)
  if (fields.length === 0) return []

  const effective = resolveEffectiveRuleParams(alertType, params)
  const issues: AlertRuleParamIssue[] = []

  for (const field of fields) {
    const val = effective[field.key]

    if (field.kind === 'multi_select' || field.kind === 'tags') {
      const minItems = field.minItems ?? (field.required ? 1 : 0)
      if (!Array.isArray(val) || val.length < minItems) {
        issues.push({
          key: field.key,
          message:
            minItems <= 1
              ? `请至少选择一项${field.label}`
              : `${field.label}至少选择 ${minItems} 项`,
        })
        continue
      }
      if (field.maxItems !== undefined && val.length > field.maxItems) {
        issues.push({ key: field.key, message: `${field.label}最多选择 ${field.maxItems} 项` })
      }
      continue
    }

    if (field.kind === 'select') {
      if (val === undefined || val === null || val === '') {
        if (field.required) issues.push({ key: field.key, message: `请选择${field.label}` })
        continue
      }
      if (field.options.length > 0 && !field.options.some((opt) => opt.value === val)) {
        issues.push({ key: field.key, message: `请选择有效的${field.label}` })
      }
      continue
    }

    if (field.kind === 'number' || field.kind === 'integer') {
      if (val === undefined || val === null || val === '') {
        if (field.required) issues.push({ key: field.key, message: `请输入${field.label}` })
        continue
      }
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        issues.push({ key: field.key, message: `请输入有效的${field.label}` })
        continue
      }
      if (field.kind === 'integer' && !Number.isInteger(val)) {
        issues.push({ key: field.key, message: `${field.label}须为整数` })
        continue
      }
      if (field.min !== undefined && val < field.min) {
        issues.push({ key: field.key, message: `${field.label}不能小于 ${field.min}` })
        continue
      }
      if (field.max !== undefined && val > field.max) {
        issues.push({ key: field.key, message: `${field.label}不能大于 ${field.max}` })
      }
      continue
    }

    if (field.kind === 'text' && field.required && (typeof val !== 'string' || !val.trim())) {
      issues.push({ key: field.key, message: `请输入${field.label}` })
      continue
    }

    if (field.kind === 'boolean' && field.required && typeof val !== 'boolean') {
      issues.push({ key: field.key, message: `请配置${field.label}` })
    }
  }

  return issues
}

/**
 * 生成可读性强的单条规则触发条件摘要（用于参数面板实时预览及规则卡片折叠态展示）
 * @param alertType - 内置告警类型元数据
 * @param params - 当前规则参数
 */
export const summarizeRuleCondition = (
  alertType?: AlertTypeInfo,
  params?: Record<string, unknown>,
): string => {
  if (!alertType) return '待选择告警规则'
  const fields = normalizeAlertParamFields(alertType, params)
  if (fields.length === 0) return '满足事件条件时立即触发'

  const effective = resolveEffectiveRuleParams(alertType, params)
  const operatorField = fields.find((f) => f.key === 'operator' && f.kind === 'select')
  const thresholdField = fields.find(
    (f) => f.key === 'threshold' && (f.kind === 'number' || f.kind === 'integer'),
  )

  if (operatorField && thresholdField && fields.length === 2) {
    const opVal = effective.operator
    const thVal = effective.threshold
    if (
      (typeof opVal === 'string' || typeof opVal === 'number') &&
      typeof thVal === 'number' &&
      Number.isFinite(thVal)
    ) {
      return `当前值 ${String(opVal)} ${thVal}${thresholdField.unit ?? ''} 时触发`
    }
  }

  const parts: string[] = []
  for (const field of fields) {
    const val = effective[field.key]
    if (field.kind === 'multi_select') {
      const list = Array.isArray(val) ? val : []
      if (list.length === 0) {
        parts.push(`${field.label}：未选择`)
      } else {
        const labels = list.map(
          (item) => field.options.find((opt) => opt.value === item)?.label ?? String(item),
        )
        const preview =
          labels.length > 3
            ? `${labels.slice(0, 3).join('、')} 等 ${labels.length} 项`
            : labels.join('、')
        parts.push(`${field.label}：${preview}`)
      }
    } else if (field.kind === 'select') {
      const matched = field.options.find((opt) => opt.value === val)
      if (matched) parts.push(`${field.label}：${matched.label}`)
    } else if ((field.kind === 'number' || field.kind === 'integer') && typeof val === 'number') {
      parts.push(`${field.label}：${val}${field.unit ?? ''}`)
    } else if (field.kind === 'boolean' && typeof val === 'boolean') {
      parts.push(`${field.label}：${val ? '是' : '否'}`)
    } else if (field.kind === 'tags' && Array.isArray(val) && val.length > 0) {
      parts.push(`${field.label}：${val.join('、')}`)
    } else if (field.kind === 'text' && typeof val === 'string' && val.trim()) {
      parts.push(`${field.label}：${val.trim()}`)
    }
  }

  return parts.length > 0 ? parts.join(' · ') : '请完善触发条件参数'
}
