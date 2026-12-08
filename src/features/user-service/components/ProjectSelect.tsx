import { useQuery } from '@tanstack/react-query'
import type { SelectProps } from 'antd'
import { Select } from 'antd'
import { useMemo } from 'react'
import { projectOptionsQueryOptions } from '@/api/projects'

export interface ProjectSelectProps extends Omit<
  SelectProps<number>,
  'options' | 'loading' | 'showSearch'
> {
  /** 是否发起项目选项查询，抽屉内可传 open 延迟加载（默认 true） */
  enabled?: boolean
  /** 选中项目变化时的额外回调（与 Form.Item 注入的 onChange 分离） */
  onProjectChange?: (projectId: number | undefined) => void
}

/**
 * 项目单选器（接口：GET /api/v1/projects/options），支持按名称模糊搜索，可直接作为 Form.Item 受控组件使用
 * @param props - 选中值、是否加载选项及其他 Select 配置
 */
export const ProjectSelect = ({
  enabled = true,
  value,
  onChange,
  onProjectChange,
  placeholder = '请选择所属项目',
  ...rest
}: ProjectSelectProps) => {
  const { data = [], isFetching } = useQuery({
    ...projectOptionsQueryOptions,
    enabled,
  })

  const options = useMemo(
    () =>
      data.map((project) => ({
        value: project.id,
        label: project.archived ? `${project.name}（已归档）` : project.name,
      })),
    [data],
  )

  return (
    <Select<number>
      {...rest}
      showSearch={{ optionFilterProp: 'label' }}
      value={value}
      placeholder={placeholder}
      loading={isFetching}
      options={options}
      notFoundContent={isFetching ? undefined : '暂无可选项目'}
      onChange={(nextValue, option) => {
        onChange?.(nextValue, option)
        onProjectChange?.(nextValue)
      }}
    />
  )
}
