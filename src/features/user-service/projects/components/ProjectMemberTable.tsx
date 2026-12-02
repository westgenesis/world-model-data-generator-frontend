import type { TablePaginationConfig, TableProps } from 'antd'
import { Button, Table, Tag, Tooltip } from 'antd'
import dayjs from 'dayjs'
import type { ProjectMember } from '@/api/project-members'
import { EnumTag } from '@/components/EnumTag'
import { ProjectDataRange } from '@/constants/enums'
import { EMPTY_TEXT, formatDateTime } from '@/lib/format'

interface ProjectMemberTableProps {
  data: ProjectMember[]
  loading: boolean
  pagination: TablePaginationConfig
  /** 项目负责人用户 ID：负责人行不提供移除操作 */
  ownerId: number
  /** 编辑成员 */
  onEdit: (member: ProjectMember) => void
  /** 移除成员 */
  onRemove: (member: ProjectMember) => void
}

/**
 * 项目成员表格（列对应后端 ProjectMemberRead）
 * @param props - 数据、分页与行操作回调
 */
export const ProjectMemberTable = ({
  data,
  loading,
  pagination,
  ownerId,
  onEdit,
  onRemove,
}: ProjectMemberTableProps) => {
  const columns: TableProps<ProjectMember>['columns'] = [
    {
      title: '成员',
      dataIndex: 'full_name',
      width: 150,
      render: (_, member) => (
        <div className="flex items-center gap-1.5">
          <span className="font-medium text-fg">{member.full_name}</span>
          {member.user_id === ownerId && (
            <Tag variant="filled" color="error" className="me-0">
              负责人
            </Tag>
          )}
        </div>
      ),
    },
    {
      title: '账号',
      dataIndex: 'username',
      width: 150,
      render: (username: string) => (
        <span className="font-mono text-[13px] text-fg-2">{username}</span>
      ),
    },
    {
      title: '数据范围',
      dataIndex: 'data_range',
      width: 130,
      render: (value: ProjectMember['data_range']) => (
        <EnumTag enumDef={ProjectDataRange} value={value} />
      ),
    },
    {
      title: '有效期',
      dataIndex: 'expired_at',
      width: 170,
      render: (value: string | null) => {
        if (!value) return <span className="text-fg-3">长期有效</span>
        const expired = dayjs(value).isBefore(dayjs())
        return (
          <div className="flex items-center gap-1.5">
            <span className="text-[13px] text-fg-2 tabular-nums">{formatDateTime(value)}</span>
            {expired && (
              <Tag variant="filled" className="me-0">
                已到期
              </Tag>
            )}
          </div>
        )
      },
    },
    {
      title: '加入时间',
      dataIndex: 'joined_at',
      width: 150,
      render: (value: string) => (
        <span className="text-[13px] text-fg-2 tabular-nums">{formatDateTime(value)}</span>
      ),
    },
    {
      title: '最近活跃',
      dataIndex: 'last_login_at',
      width: 130,
      render: (value: string | null) => (
        <span className="text-fg-2 tabular-nums">
          {value ? formatDateTime(value, 'MM-DD HH:mm') : EMPTY_TEXT}
        </span>
      ),
    },
    {
      title: '备注',
      dataIndex: 'description',
      width: 180,
      render: (value: string | null) =>
        value ? (
          <Tooltip title={value}>
            <span className="block max-w-44 truncate text-[13px] text-fg-2">{value}</span>
          </Tooltip>
        ) : (
          <span className="text-fg-3">{EMPTY_TEXT}</span>
        ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 120,
      fixed: 'end',
      render: (_, member) => (
        <div className="-ms-2 flex items-center">
          <Button type="link" size="small" onClick={() => onEdit(member)}>
            编辑
          </Button>
          {member.user_id === ownerId ? (
            <Tooltip title="项目负责人不可移除">
              <span>
                <Button type="link" size="small" disabled>
                  移除
                </Button>
              </span>
            </Tooltip>
          ) : (
            <Button type="link" size="small" danger onClick={() => onRemove(member)}>
              移除
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <Table<ProjectMember>
      rowKey="user_id"
      columns={columns}
      dataSource={data}
      loading={loading}
      pagination={pagination}
      scroll={{ x: 1180 }}
    />
  )
}
