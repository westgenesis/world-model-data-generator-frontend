import { useQuery } from '@tanstack/react-query'
import type { SelectProps } from 'antd'
import { Select } from 'antd'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ProjectMember } from '@/api/project-members'
import { projectMemberOptionQueryOptions } from '@/api/project-members'
import { useDebouncedValue } from '@/hooks/use-list-params'

export interface ProjectMemberMultiSelectProps extends Omit<
  SelectProps<number[]>,
  'options' | 'loading' | 'onSearch' | 'mode' | 'filterOption' | 'labelRender'
> {
  /** 所属项目 ID */
  projectId: number
  /** 是否发起项目成员查询请求（默认 true） */
  enabled?: boolean
}

interface MemberSelectOption {
  value: number | string
  label: string
  disabled?: boolean
}

/** 超出单页上限后追加的不可选提示项 */
const MORE_HINT_VALUE = '__project_member_multi_option_more__'

/** 候选条数上限（对应后端 GET /v1/projects/{id}/members 的最大 size=100） */
const OPTION_LIMIT = 100

/**
 * 拼接项目成员候选展示文案：姓名（账号）
 * @param member - 项目成员
 */
const formatMemberLabel = (member: Pick<ProjectMember, 'full_name' | 'username'>): string =>
  `${member.full_name}（${member.username}）`

/**
 * 项目成员多选器：按姓名 / 账号在指定项目成员范围内远程搜索并多选成员
 * @param props - 项目 ID、受控选中值及其他 Select 配置
 */
export const ProjectMemberMultiSelect = ({
  projectId,
  enabled = true,
  value,
  onChange,
  placeholder = '按姓名 / 账号搜索项目成员',
  ...rest
}: ProjectMemberMultiSelectProps) => {
  const [keyword, setKeyword] = useState('')
  const debouncedKeyword = useDebouncedValue(keyword, 300)
  const { data, isFetching } = useQuery({
    ...projectMemberOptionQueryOptions(projectId, debouncedKeyword, OPTION_LIMIT),
    enabled: enabled && Number.isInteger(projectId) && projectId > 0,
  })

  /** 缓存已加载过的项目成员标签，确保输入关键词过滤后已选标签仍展示姓名而非裸 ID */
  const memberLabelsRef = useRef(new Map<number, string>())

  useEffect(() => {
    for (const member of data?.items ?? []) {
      memberLabelsRef.current.set(member.user_id, formatMemberLabel(member))
    }
  }, [data])

  const options = useMemo(() => {
    const items = data?.items ?? []
    const list: MemberSelectOption[] = items.map((member) => ({
      value: member.user_id,
      label: formatMemberLabel(member),
    }))
    const hasMore = (data?.total ?? 0) > items.length
    if (!hasMore) return list
    return [
      ...list,
      {
        value: MORE_HINT_VALUE,
        label: `仅展示前 ${OPTION_LIMIT} 名成员，输入关键词查看更多`,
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
      notFoundContent={isFetching ? undefined : '未找到匹配的项目成员'}
      loading={isFetching}
      options={options}
      maxTagCount="responsive"
      onSearch={setKeyword}
      labelRender={(option) => memberLabelsRef.current.get(Number(option.value)) ?? option.label}
      onChange={(nextValue, option) => {
        const selectedOptions = Array.isArray(option) ? option : option ? [option] : []
        selectedOptions.forEach((item) => {
          const id = Number(item.value)
          if (Number.isInteger(id) && typeof item.label === 'string') {
            memberLabelsRef.current.set(id, item.label)
          }
        })
        onChange?.(nextValue, option)
      }}
    />
  )
}
