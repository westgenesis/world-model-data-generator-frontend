/**
 * 全局业务枚举：统一维护取值、中文文案与标签色调。
 * 取值为与后端约定的接口值；接口联调时若后端取值不同，只需修改此处。
 */
import type { EnumValue } from '@/lib/enum'
import { defineEnum } from '@/lib/enum'

/* ---------------------------------- 用户 ---------------------------------- */

/** 用户账号状态：待激活 → 启用 ⇄ 停用（对应后端 UserStatus） */
export const UserStatus = defineEnum([
  { value: 'pending', label: '待激活', tone: 'warning' },
  { value: 'active', label: '启用', tone: 'success' },
  { value: 'disabled', label: '停用', tone: 'default' },
])
export type UserStatus = EnumValue<typeof UserStatus>

/** 所属部门（后端提供组织架构接口后可改为动态获取） */
export const Department = defineEnum([
  { value: 'data_platform', label: '数据平台部' },
  { value: 'algorithm', label: '算法研发部' },
  { value: 'data_operation', label: '数据运营部' },
  { value: 'platform_ops', label: '平台运维部' },
])
export type Department = EnumValue<typeof Department>

/** 临时授权状态：未生效 → 生效中 → 已过期 / 已撤销 */
export const UserGrantStatus = defineEnum([
  { value: 'pending', label: '未生效', tone: 'warning' },
  { value: 'active', label: '生效中', tone: 'success' },
  { value: 'expired', label: '已过期', tone: 'default' },
  { value: 'revoked', label: '已撤销', tone: 'danger' },
])
export type UserGrantStatus = EnumValue<typeof UserGrantStatus>

/** 部门状态（接口用 is_active 布尔值，这里用于筛选与标签展示） */
export const DepartmentStatus = defineEnum([
  { value: 'active', label: '启用', tone: 'success' },
  { value: 'inactive', label: '停用', tone: 'default' },
])
export type DepartmentStatus = EnumValue<typeof DepartmentStatus>

/* ---------------------------------- 项目 ---------------------------------- */

/** 项目状态（对应后端 ProjectStatus） */
export const ProjectStatus = defineEnum([
  { value: 'draft', label: '草稿', tone: 'warning' },
  { value: 'active', label: '进行中', tone: 'success' },
  { value: 'archived', label: '已归档', tone: 'default' },
])
export type ProjectStatus = EnumValue<typeof ProjectStatus>

/** 项目可见范围（对应后端 ProjectVisibility） */
export const ProjectVisibility = defineEnum([
  { value: 'member', label: '成员可见', tone: 'info' },
  { value: 'platform_readonly', label: '全平台只读', tone: 'default' },
])
export type ProjectVisibility = EnumValue<typeof ProjectVisibility>

/** 项目成员数据范围（对应后端 ProjectDataRange） */
export const ProjectDataRange = defineEnum([
  { value: 'all', label: '全部数据', tone: 'info' },
  { value: 'seed_synth', label: '种子 + 合成', tone: 'purple' },
  { value: 'synth', label: '合成数据', tone: 'info' },
  { value: 'qc', label: '质检数据', tone: 'warning' },
  { value: 'published', label: '已发布数据', tone: 'success' },
])
export type ProjectDataRange = EnumValue<typeof ProjectDataRange>

/* ---------------------------------- 日志 ---------------------------------- */

/** 日志写入进程：Web 服务 / Celery 任务进程 */
export const LogSource = defineEnum([
  { value: 'api', label: 'Web 服务', tone: 'info' },
  { value: 'worker', label: '任务进程', tone: 'purple' },
])
export type LogSource = EnumValue<typeof LogSource>

/* -------------------------------- 安全审计 -------------------------------- */

/** 安全审计风险等级 */
export const AuditRiskLevel = defineEnum([
  { value: 'high', label: '高', tone: 'danger' },
  { value: 'medium', label: '中', tone: 'warning' },
  { value: 'low', label: '低', tone: 'info' },
])
export type AuditRiskLevel = EnumValue<typeof AuditRiskLevel>

/* -------------------------------- 数据分类 -------------------------------- */

/** 数据集类型：分类体系顶层固定两支（对应后端 DataType） */
export const DatasetType = defineEnum([
  { value: 'seed', label: '种子数据集', tone: 'info' },
  { value: 'synthetic', label: '合成数据集', tone: 'purple' },
])
export type DatasetType = EnumValue<typeof DatasetType>

/** 数据集 / 标签集启用状态（对应后端 EnabledState） */
export const EnabledState = defineEnum([
  { value: 'enabled', label: '启用', tone: 'success' },
  { value: 'disabled', label: '停用', tone: 'default' },
])
export type EnabledState = EnumValue<typeof EnabledState>

/** 标签集打标方式（对应后端 TagWay） */
export const TagWay = defineEnum([
  { value: 'auto_rule_manual', label: '自动规则 + 手动勾选', tone: 'info' },
  { value: 'auto_rule_only', label: '仅自动规则', tone: 'purple' },
  { value: 'manual_only', label: '仅手动勾选', tone: 'warning' },
])
export type TagWay = EnumValue<typeof TagWay>

/** 标签集适用范围（对应后端 TagScope） */
export const TagScope = defineEnum([
  { value: 'global', label: '全局（种子与合成数据）', tone: 'info' },
  { value: 'seeds_only', label: '仅种子数据', tone: 'success' },
  { value: 'synthetic_only', label: '仅合成数据', tone: 'purple' },
])
export type TagScope = EnumValue<typeof TagScope>

/* -------------------------------- 种子数据 -------------------------------- */

/** 种子处理状态（对应后端 SeedStatus） */
export const SeedStatus = defineEnum([
  { value: 'processing', label: '处理中', tone: 'info' },
  { value: 'registered', label: '已注册', tone: 'success' },
])
export type SeedStatus = EnumValue<typeof SeedStatus>

/** 种子数据类型（对应后端 SeedRead.data_type） */
export const SeedDataType = defineEnum([
  { value: 'real_vehicle', label: '实车采集', tone: 'info' },
  { value: 'control', label: '世界模型生成', tone: 'purple' },
])
export type SeedDataType = EnumValue<typeof SeedDataType>

/** 种子模态筛选标识（对应 GET /v1/seeds 的 modality 查询参数） */
export const SeedModality = defineEnum([
  { value: 'video', label: '视频', tone: 'info' },
  { value: 'video6', label: '6 路视频', tone: 'info' },
  { value: 'lidar', label: '点云', tone: 'purple' },
  { value: 'gnssimu', label: 'GNSS/IMU', tone: 'warning' },
  { value: 'gt', label: '真值标注', tone: 'success' },
  { value: 'roadline', label: '道路线', tone: 'default' },
])
export type SeedModality = EnumValue<typeof SeedModality>

/* -------------------------------- 告警与通知 -------------------------------- */

/** 告警策略生效范围（对应后端 AlertScope） */
export const AlertScope = defineEnum([
  { value: 'platform', label: '平台级', tone: 'info' },
  { value: 'project', label: '项目级', tone: 'purple' },
])
export type AlertScope = EnumValue<typeof AlertScope>

/** 告警与消息级别（对应后端 AlertLevel） */
export const AlertLevel = defineEnum([
  { value: 'urgent', label: '紧急', tone: 'danger' },
  { value: 'important', label: '重要', tone: 'warning' },
  { value: 'notice', label: '提示', tone: 'info' },
])
export type AlertLevel = EnumValue<typeof AlertLevel>

/** 告警策略启用状态（接口用 enabled 布尔值，这里用于筛选与标签展示） */
export const AlertStrategyStatus = defineEnum([
  { value: 'enabled', label: '启用', tone: 'success' },
  { value: 'disabled', label: '停用', tone: 'default' },
])
export type AlertStrategyStatus = EnumValue<typeof AlertStrategyStatus>

/** 消息与告警分类（对应后端 MessageCategory） */
export const MessageCategory = defineEnum([
  { value: 'security_alert', label: '安全告警', tone: 'danger' },
  { value: 'operation_alert', label: '运行告警', tone: 'warning' },
  { value: 'task_notice', label: '任务通知', tone: 'info' },
  { value: 'permission_change', label: '权限变更', tone: 'purple' },
  { value: 'quality_review', label: '质检提醒', tone: 'warning' },
  { value: 'system_notice', label: '系统公告', tone: 'info' },
  { value: 'data_notice', label: '数据通知', tone: 'default' },
])
export type MessageCategory = EnumValue<typeof MessageCategory>

/** 站内信来源（对应后端 MessageSource） */
export const MessageSource = defineEnum([
  { value: 'alert', label: '告警通知', tone: 'warning' },
  { value: 'system', label: '系统消息', tone: 'info' },
])
export type MessageSource = EnumValue<typeof MessageSource>

/** 站内信阅读状态（对应 GET /v1/messages 的 status 查询参数） */
export const MessageStatus = defineEnum([
  { value: 'unread', label: '未读', tone: 'info' },
  { value: 'read', label: '已读', tone: 'default' },
])
export type MessageStatus = EnumValue<typeof MessageStatus>

/** 告警记录触发状态（对应后端 AlertRecordStatus） */
export const AlertRecordStatus = defineEnum([
  { value: 'firing', label: '告警中', tone: 'danger' },
  { value: 'resolved', label: '已恢复', tone: 'success' },
])
export type AlertRecordStatus = EnumValue<typeof AlertRecordStatus>

/** 告警记录人工处置状态（对应后端 AlertHandling，与触发状态相互独立） */
export const AlertHandling = defineEnum([
  { value: 'open', label: '待处置', tone: 'warning' },
  { value: 'ack', label: '已确认', tone: 'info' },
  { value: 'closed', label: '已关闭', tone: 'success' },
  { value: 'ignored', label: '已忽略', tone: 'default' },
])
export type AlertHandling = EnumValue<typeof AlertHandling>

/** 告警记录处置动作（对应后端 AlertHandleAction） */
export const AlertHandleAction = defineEnum([
  { value: 'ack', label: '确认', tone: 'info' },
  { value: 'close', label: '关闭', tone: 'success' },
  { value: 'ignore', label: '忽略', tone: 'default' },
])
export type AlertHandleAction = EnumValue<typeof AlertHandleAction>

/** 单条告警通知投递状态（对应后端 AlertDeliveryStatus） */
export const AlertDeliveryStatus = defineEnum([
  { value: 'pending', label: '待发送', tone: 'warning' },
  { value: 'sent', label: '已发送', tone: 'success' },
  { value: 'failed', label: '发送失败', tone: 'danger' },
  { value: 'skipped', label: '已跳过', tone: 'default' },
])
export type AlertDeliveryStatus = EnumValue<typeof AlertDeliveryStatus>
