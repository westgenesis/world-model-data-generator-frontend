import { useQuery } from '@tanstack/react-query'
import type { SelectProps } from 'antd'
import { Select } from 'antd'
import { useMemo, useRef, useState } from 'react'
import { userOptionQueryOptions } from '@/api/users'
import { useDebouncedValue } from '@/hooks/use-list-params'
import { formatUserOptionLabel } from './user-option-label'

export interface UserMultiSelectProps extends Omit<
  SelectProps<number[]>,
  'options' | 'loading' | 'onSearch' | 'mode' | 'filterOption' | 'labelRender'
> {
  /** 是否发起用户搜索请求，弹窗内可传 open 延迟加载（默认 true） */
  enabled?: boolean
}

/** 下拉候选项，超出条数上限时追加一条不可选提示 */
interface UserMultiSelectOption {
  value: number | string
  label: string
  disabled?: boolean
}

/** 超出 limit 后追加的提示项，禁用后不会被选中 */
const MORE_HINT_VALUE = '__user_multi_option_more__'

/** 候选条数：批量选择场景尽量多展示，50 为后端上限 */
const OPTION_LIMIT = 50

/**
 * 用户多选器：按账号 / 姓名远程搜索用户，用于批量添加项目成员
 * @param props - 选中值、是否加载选项及其他 Select 配置
 */
export const UserMultiSelect = ({
  enabled = true,
  value,
  onChange,
  placeholder = '按姓名 / 账号搜索用户',
  ...rest
}: UserMultiSelectProps) => {
  const [keyword, setKeyword] = useState('')
  const debouncedKeyword = useDebouncedValue(keyword, 300)
  const { data, isFetching } = useQuery({
    ...userOptionQueryOptions(debouncedKeyword, OPTION_LIMIT),
    enabled,
  })

  /**
   * 已选用户的名称缓存：搜索词变化后候选列表可能不再包含已选用户，
   * 借助 labelRender 仍能展示姓名而不是用户 ID
   */
  const selectedLabelsRef = useRef(new Map<number, string>())

  const options = useMemo(() => {
    const list: UserMultiSelectOption[] = (data?.items ?? []).map((user) => ({
      value: user.user_id,
      label: formatUserOptionLabel(user),
    }))
    if (!data?.has_more) return list
    return [
      ...list,
      {
        value: MORE_HINT_VALUE,
        label: `仅展示前 ${OPTION_LIMIT} 条，输入关键词查看更多`,
        disabled: true,
      },
    ]
  }, [data])

  return (
    <Select<number[]>
      {...rest}
      mode="multiple"
      showSearch
      filterOption={false}
      value={value}
      placeholder={placeholder}
      loading={isFetching}
      options={options}
      maxTagCount="responsive"
      onSearch={setKeyword}
      labelRender={(option) => selectedLabelsRef.current.get(Number(option.value)) ?? option.label}
      onChange={(nextValue, option) => {
        const selectedOptions = Array.isArray(option) ? option : option ? [option] : []
        selectedOptions.forEach((item) => {
          const id = Number(item.value)
          if (Number.isInteger(id) && typeof item.label === 'string') {
            selectedLabelsRef.current.set(id, item.label)
          }
        })
        onChange?.(nextValue, option)
      }}
    />
  )
}
