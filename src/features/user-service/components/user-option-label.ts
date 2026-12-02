import type { UserOption } from '@/api/users'

/**
 * 拼接用户候选文案：姓名（账号 · 部门），无部门时省略部门
 * @param user - 用户候选
 * @returns 展示文案
 */
export const formatUserOptionLabel = (user: UserOption): string =>
  user.department_name
    ? `${user.full_name}（${user.username} · ${user.department_name}）`
    : `${user.full_name}（${user.username}）`
