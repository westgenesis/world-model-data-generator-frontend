import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  Archive,
  BadgeCheck,
  BellRing,
  Boxes,
  Building2,
  CalendarClock,
  Clapperboard,
  Database,
  DatabaseZap,
  Factory,
  FolderInput,
  FolderKanban,
  FolderTree,
  HardDrive,
  KeyRound,
  LayoutTemplate,
  ListTodo,
  Mail,
  MessageSquareWarning,
  PencilRuler,
  Radar,
  ScrollText,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Tags,
  UserCog,
  UsersRound,
  WandSparkles,
  Workflow,
} from 'lucide-react'
import type { FileRouteTypes } from '@/routeTree.gen'
import type { PermissionCode } from '@/constants/permissions'
import { PERMISSION } from '@/constants/permissions'

/** 应用内可跳转的路由路径（由 TanStack Router 生成的路由树推导） */
export type AppPath = FileRouteTypes['to']

/**
 * 导航节点，支持任意层级嵌套：
 * - 有 `children` 的节点为目录，仅用于分组展开
 * - 有 `to` 的节点为页面（叶子）
 */
export interface NavNode {
  /** 全局唯一键；叶子节点默认使用路径 */
  key: string
  /** 菜单文案 */
  label: string
  /** 图标，各层级均可配置；一级节点用于收起态展示，必须配置 */
  icon?: LucideIcon
  /** 跳转路径（叶子节点必填） */
  to?: AppPath
  /** 子节点 */
  children?: NavNode[]
  /** 一级模块的一句话说明，用于模块切换面板 */
  description?: string
  /** 一级模块的强调色，取自全局语义 token */
  accent?: ModuleAccent
  /** 访问该页面所需的权限，任一命中即可；缺省表示不限制 */
  permission?: readonly PermissionCode[]
}

/** 模块强调色，对应 src/layouts/components/module-accent.ts 中的样式映射 */
export type ModuleAccent = 'primary' | 'purple' | 'warning' | 'success'

/** 叶子节点及其祖先链，用于搜索与面包屑 */
export interface NavLeaf {
  node: NavNode & { to: AppPath }
  /** 从一级到当前节点的完整链路（含自身） */
  trail: NavNode[]
}

/**
 * 创建页面节点
 * @param label - 菜单文案
 * @param to - 路由路径
 * @param icon - 菜单图标
 * @param permission - 访问该页面所需的权限
 * @returns 叶子导航节点
 */
const page = (
  label: string,
  to: AppPath,
  icon?: LucideIcon,
  permission?: readonly PermissionCode[],
): NavNode => ({
  key: to,
  label,
  to,
  icon,
  permission,
})

/** 全站导航树 */
export const NAV_TREE: NavNode[] = [
  {
    key: 'data-gen',
    label: '数据生成',
    icon: Sparkles,
    description: '场景准备、任务编排与质检归档的全流程生产',
    accent: 'primary',
    children: [
      {
        key: 'data-gen/prepare',
        label: '准备场景',
        icon: Clapperboard,
        children: [
          page('场景资源', '/data-gen/scene-resources', Boxes),
          page('场景编辑器', '/scene-editor', PencilRuler),
        ],
      },
      {
        key: 'data-gen/production',
        label: '生产编排',
        icon: Factory,
        children: [
          page('任务管理', '/data-gen/tasks', ListTodo),
          page('任务模板', '/data-gen/task-templates', LayoutTemplate),
          page('流程编排方案', '/data-gen/flows', Workflow),
        ],
      },
      {
        key: 'data-gen/monitoring',
        label: '执行监控',
        icon: Radar,
        children: [
          page('调度策略', '/data-gen/schedules', CalendarClock),
          page('任务监控', '/data-gen/monitor', Activity),
          page('日志与通知', '/data-gen/notifications', BellRing),
        ],
      },
      {
        key: 'data-gen/qc',
        label: '质检归档',
        icon: Archive,
        children: [
          page('数据质量检验', '/data-gen/quality', BadgeCheck),
          page('数据分类管理', '/data-gen/categories', Tags),
        ],
      },
    ],
  },
  {
    key: 'dataset',
    label: '数据集管理',
    icon: Database,
    description: '数据接入、处理、合成与质量反馈的资产管理',
    accent: 'purple',
    children: [
      page('数据分类', '/dataset/categories', FolderTree),
      page('场景标签', '/dataset/scene-tags', Tags),
      page('数据接入', '/dataset/ingestion', FolderInput),
      page('数据处理', '/dataset/processing', DatabaseZap),
      page('种子数据', '/dataset/seed', Sprout),
      page('合成数据', '/dataset/synthetic', WandSparkles),
      page('质量与反馈', '/dataset/feedback', MessageSquareWarning),
    ],
  },
  {
    key: 'user-service',
    label: '用户服务管理',
    icon: UsersRound,
    description: '用户、权限、项目与组织配置的统一管理',
    accent: 'warning',
    children: [
      page('用户管理', '/user-service/users', UserCog, [PERMISSION.userRead]),
      page('部门管理', '/user-service/departments', Building2, [PERMISSION.departmentRead]),
      page('权限管理', '/user-service/permissions', KeyRound, [
        PERMISSION.roleRead,
        PERMISSION.userPermissionRead,
      ]),
      page('日志管理', '/user-service/logs', ScrollText, [
        PERMISSION.logRead,
        PERMISSION.auditRead,
      ]),
      page('项目管理', '/user-service/projects', FolderKanban),
      page('告警与通知管理', '/user-service/alerts', BellRing),
      page('消息中心', '/user-service/messages', Mail),
      page('存储源管理', '/user-service/storage-sources', HardDrive),
      page('统一配置管理', '/user-service/config', SlidersHorizontal, [PERMISSION.settingRead]),
    ],
  },
]

/**
 * 深度优先展开导航树，收集所有叶子页面及其祖先链
 * @param nodes - 导航节点列表
 * @param parents - 当前祖先链
 * @returns 叶子列表
 */
export const flattenLeaves = (nodes: NavNode[], parents: NavNode[] = []): NavLeaf[] =>
  nodes.flatMap((node) => {
    const trail = [...parents, node]
    if (node.children?.length) return flattenLeaves(node.children, trail)
    return node.to ? [{ node: node as NavLeaf['node'], trail }] : []
  })

/** 全部叶子页面（静态缓存） */
export const NAV_LEAVES = flattenLeaves(NAV_TREE)

/** 顶级模块列表，模块切换器与侧栏导航共用 */
export const NAV_MODULES = NAV_TREE

/** 权限判定函数：传入所需权限，返回是否任一命中 */
export type PermissionHasAny = (codes: readonly PermissionCode[]) => boolean

/**
 * 判断导航节点是否可访问；未配置权限的节点始终可访问
 * @param node - 导航节点
 * @param hasAny - 权限判定函数
 * @returns 是否可访问
 */
export const canAccessNode = (node: NavNode, hasAny: PermissionHasAny): boolean =>
  !node.permission?.length || hasAny(node.permission)

/**
 * 按权限裁剪导航树：移除无权叶子；目录下已无可见页面时目录本身一并移除
 * @param nodes - 导航树
 * @param hasAny - 权限判定函数
 * @returns 裁剪后的导航树
 */
export const filterNavTree = (nodes: NavNode[], hasAny: PermissionHasAny): NavNode[] =>
  nodes.flatMap((node) => {
    if (node.children?.length) {
      const children = filterNavTree(node.children, hasAny)
      return children.length ? [{ ...node, children }] : []
    }
    return node.to && canAccessNode(node, hasAny) ? [node] : []
  })

/**
 * 第一处可访问的叶子页面，按导航树深度优先顺序
 * @param nodes - 导航树
 * @param hasAny - 权限判定函数
 * @returns 可访问的叶子；全部不可访问时为 undefined
 */
export const firstAccessibleLeaf = (
  nodes: NavNode[],
  hasAny: PermissionHasAny,
): NavLeaf['node'] | undefined => flattenLeaves(filterNavTree(nodes, hasAny))[0]?.node

/**
 * 根据当前路径找到匹配的叶子页面；子路由（如详情页）匹配其最长前缀页面
 * @param pathname - 当前路由路径
 * @param leaves - 叶子列表，默认全站
 * @returns 匹配的叶子，未匹配时返回 undefined
 */
export const matchLeaf = (pathname: string, leaves: NavLeaf[] = NAV_LEAVES): NavLeaf | undefined =>
  leaves
    .filter(({ node }) => pathname === node.to || pathname.startsWith(`${node.to}/`))
    .sort((a, b) => b.node.to.length - a.node.to.length)[0]

/**
 * 找到当前路径所属的顶级模块
 * @param pathname - 当前路由路径
 * @param leaves - 叶子列表，默认全站
 * @returns 顶级模块，未匹配时返回 undefined
 */
export const moduleOf = (pathname: string, leaves: NavLeaf[] = NAV_LEAVES): NavNode | undefined =>
  matchLeaf(pathname, leaves)?.trail[0]

/**
 * 模块的默认落地页（深度优先的第一个叶子页面）
 * @param module - 顶级模块
 * @returns 默认页面节点，模块下无页面时返回 undefined
 */
export const firstLeafOf = (module: NavNode): NavLeaf['node'] | undefined =>
  flattenLeaves(module.children ?? [])[0]?.node
