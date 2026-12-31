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
  { value: 'registered', label: '处理完成', tone: 'success' },
])
export type SeedStatus = EnumValue<typeof SeedStatus>

/** 种子数据形态（对应后端 M4 判别字段 data_type：scene / control） */
export const SeedDataType = defineEnum([
  { value: 'scene', label: 'scene 数据', tone: 'info' },
  { value: 'control', label: 'control 数据', tone: 'purple' },
])
export type SeedDataType = EnumValue<typeof SeedDataType>

/** 种子模态筛选标识（对应 GET /v1/seeds 的 modality 查询参数，逗号分隔 AND） */
export const SeedModality = defineEnum([
  { value: 'video', label: '图像帧', tone: 'info' },
  { value: 'video6', label: '6 路图像', tone: 'info' },
  { value: 'lidar', label: '点云', tone: 'purple' },
  { value: 'gnssimu', label: 'GNSS/IMU', tone: 'warning' },
  { value: 'gt', label: '真值标注', tone: 'success' },
  { value: 'roadline', label: '道路线', tone: 'default' },
])
export type SeedModality = EnumValue<typeof SeedModality>

/** 种子天气筛选标识（对应 GET /v1/seeds 的 weather 查询参数） */
export const SeedWeather = defineEnum([
  { value: 'sunny', label: '晴天', tone: 'warning' },
  { value: 'rainy', label: '雨天', tone: 'info' },
  { value: 'snowy', label: '雪天', tone: 'default' },
  { value: 'foggy', label: '雾天', tone: 'default' },
  { value: 'night', label: '夜间', tone: 'purple' },
])
export type SeedWeather = EnumValue<typeof SeedWeather>

/** 种子切片状态筛选（对应 GET /v1/seeds 的 has_slice 布尔参数） */
export const SeedSliceFilter = defineEnum([
  { value: 'true', label: '有子切片', tone: 'info' },
  { value: 'false', label: '无子切片', tone: 'default' },
])
export type SeedSliceFilter = EnumValue<typeof SeedSliceFilter>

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

/* -------------------------------- 数据生成任务 -------------------------------- */

/** 生成任务状态：6 态（对应后端 GenTaskStatus，无 draft） */
export const GenTaskStatus = defineEnum([
  { value: 'queued', label: '排队中', tone: 'warning' },
  { value: 'running', label: '运行中', tone: 'info' },
  { value: 'completed', label: '已完成', tone: 'success' },
  { value: 'failed', label: '失败', tone: 'danger' },
  { value: 'terminated', label: '已终止', tone: 'default' },
  { value: 'archived', label: '已归档', tone: 'default' },
])
export type GenTaskStatus = EnumValue<typeof GenTaskStatus>

/** 生成任务类型（对应后端 TaskType） */
export const TaskType = defineEnum([
  { value: 'generation', label: '生成', tone: 'info' },
  { value: 'generalization', label: '泛化', tone: 'purple' },
])
export type TaskType = EnumValue<typeof TaskType>

/** 生成任务优先级（对应后端 TaskPriority） */
export const TaskPriority = defineEnum([
  { value: 'high', label: '高', tone: 'warning' },
  { value: 'medium', label: '中', tone: 'info' },
  { value: 'low', label: '低', tone: 'default' },
])
export type TaskPriority = EnumValue<typeof TaskPriority>

/** 任务配置行状态（对应后端 TaskRowStatus） */
export const TaskRowStatus = defineEnum([
  { value: 'pending', label: '待生成', tone: 'default' },
  { value: 'generating', label: '生成中', tone: 'info' },
  { value: 'done', label: '已产出', tone: 'success' },
  { value: 'failed', label: '失败', tone: 'danger' },
])
export type TaskRowStatus = EnumValue<typeof TaskRowStatus>

/** 泛化外观时段（对应后端 TaskRowAppearance.time_of_day） */
export const TaskTimeOfDay = defineEnum([
  { value: 'morning', label: '清晨', tone: 'info' },
  { value: 'noon', label: '正午', tone: 'warning' },
  { value: 'evening', label: '傍晚', tone: 'purple' },
  { value: 'night', label: '夜间', tone: 'default' },
])
export type TaskTimeOfDay = EnumValue<typeof TaskTimeOfDay>

/** 泛化外观天气（对应后端 TaskRowAppearance.weather） */
export const TaskWeather = defineEnum([
  { value: 'clear', label: '晴天', tone: 'success' },
  { value: 'rain', label: '雨天', tone: 'info' },
  { value: 'snow', label: '雪天', tone: 'purple' },
  { value: 'fog', label: '雾天', tone: 'default' },
])
export type TaskWeather = EnumValue<typeof TaskWeather>

/** 泛化外观地域场景（对应后端 TaskRowAppearance.geographic_setting） */
export const TaskGeographicSetting = defineEnum([
  { value: 'China', label: '中国', tone: 'info' },
  { value: 'USA', label: '美国', tone: 'purple' },
  { value: 'Europe', label: '欧洲', tone: 'success' },
])
export type TaskGeographicSetting = EnumValue<typeof TaskGeographicSetting>

/** 泛化配置行分辨率（对应后端 TaskRowCreate.resolution） */
export const TaskResolution = defineEnum([
  { value: '480', label: '480p (832×480)', tone: 'default' },
  { value: '720', label: '720p (1280×720)', tone: 'info' },
  { value: '1080', label: '1080p (1920×1080)', tone: 'purple' },
])
export type TaskResolution = EnumValue<typeof TaskResolution>

/** 泛化外观 6 路固定相机键（对应后端 TaskRowAppearance.captions 键） */
export const TaskCameraKey = defineEnum([
  { value: 'camera_front_wide_120fov', label: '正前广角 120°', tone: 'info' },
  { value: 'camera_cross_left_120fov', label: '左前侧视 120°', tone: 'info' },
  { value: 'camera_cross_right_120fov', label: '右前侧视 120°', tone: 'info' },
  { value: 'camera_rear_left_70fov', label: '左后侧视 70°', tone: 'purple' },
  { value: 'camera_rear_tele_30fov', label: '正后长焦 30°', tone: 'purple' },
  { value: 'camera_rear_right_70fov', label: '右后侧视 70°', tone: 'purple' },
])
export type TaskCameraKey = EnumValue<typeof TaskCameraKey>

/* -------------------------------- 数据接入 -------------------------------- */

/** 数据接入来源类型 */
export const IngestSourceType = defineEnum([
  { value: 'local_upload', label: '本地上传', tone: 'info' },
  { value: 'object_storage', label: '对象存储', tone: 'purple' },
])
export type IngestSourceType = EnumValue<typeof IngestSourceType>

/** 数据接入任务状态 */
export const IngestTaskStatus = defineEnum([
  { value: 'pending', label: '待处理', tone: 'default' },
  { value: 'pending_upload', label: '待上传', tone: 'default' },
  { value: 'transferring', label: '传输中', tone: 'info' },
  { value: 'verifying', label: '核验中', tone: 'warning' },
  { value: 'completed', label: '已完成', tone: 'success' },
  { value: 'failed', label: '失败', tone: 'danger' },
])
export type IngestTaskStatus = EnumValue<typeof IngestTaskStatus>

/** 数据接入文件状态 */
export const IngestFileStatus = defineEnum([
  { value: 'pending', label: '待处理', tone: 'default' },
  { value: 'transferring', label: '传输中', tone: 'info' },
  { value: 'processing', label: '处理中', tone: 'warning' },
  { value: 'completed', label: '已完成', tone: 'success' },
  { value: 'failed', label: '失败', tone: 'danger' },
])
export type IngestFileStatus = EnumValue<typeof IngestFileStatus>

/** 数据接入核验状态（目录规范 / 完整性） */
export const IngestVerifyStatus = defineEnum([
  { value: 'pending', label: '待核验', tone: 'default' },
  { value: 'passed', label: '通过', tone: 'success' },
  { value: 'warning', label: '警告', tone: 'warning' },
  { value: 'failed', label: '不通过', tone: 'danger' },
  { value: 'skipped', label: '已跳过', tone: 'default' },
])
export type IngestVerifyStatus = EnumValue<typeof IngestVerifyStatus>

/** 数据接入资源类型 */
export const IngestResourceType = defineEnum([
  { value: 'video', label: '视频', tone: 'info' },
  { value: 'point_cloud', label: '点云', tone: 'purple' },
  { value: 'trajectory', label: '轨迹', tone: 'success' },
  { value: 'annotation', label: '标注', tone: 'warning' },
  { value: 'archive', label: '压缩包', tone: 'default' },
  { value: 'unrecognized', label: '未识别', tone: 'default' },
])
export type IngestResourceType = EnumValue<typeof IngestResourceType>

/** 数据接入结构化识别状态 */
export const IngestRecognitionStatus = defineEnum([
  { value: 'recognized', label: '已识别', tone: 'success' },
  { value: 'unrecognized', label: '未识别', tone: 'default' },
])
export type IngestRecognitionStatus = EnumValue<typeof IngestRecognitionStatus>

/** 数据接入任务告警事件状态（区别于任务执行状态） */
export const IngestAlertEventStatus = defineEnum([
  { value: 'pending', label: '待处理', tone: 'warning' },
  { value: 'processed', label: '已处理', tone: 'success' },
  { value: 'failed', label: '处理失败', tone: 'danger' },
])
export type IngestAlertEventStatus = EnumValue<typeof IngestAlertEventStatus>

/** 项目接入规则允许的文件格式 */
export const IngestAllowedFormat = defineEnum([
  { value: 'mp4', label: 'MP4' },
  { value: 'avi', label: 'AVI' },
  { value: 'pcd', label: 'PCD' },
  { value: 'ply', label: 'PLY' },
  { value: 'csv', label: 'CSV' },
  { value: 'xlsx', label: 'XLSX' },
  { value: 'json', label: 'JSON' },
  { value: 'zip', label: 'ZIP' },
])
export type IngestAllowedFormat = EnumValue<typeof IngestAllowedFormat>

/** 项目接入规则文件名字符集档位 */
export const IngestNameCharset = defineEnum([
  { value: 'alnum_dot_hyphen_underscore', label: '字母、数字及 . - _' },
  { value: 'alnum_underscore', label: '字母、数字及 _' },
])
export type IngestNameCharset = EnumValue<typeof IngestNameCharset>

/* ---------------------------------- 存储源 ---------------------------------- */

/** 存储源类型（对应后端 StorageSourceType，目前仅开放对象存储） */
export const StorageSourceType = defineEnum([
  { value: 'object_storage', label: '对象存储', tone: 'purple' },
])
export type StorageSourceType = EnumValue<typeof StorageSourceType>

/** 存储源鉴权方式（对应后端 StorageAuthType） */
export const StorageAuthType = defineEnum([
  { value: 'ak_sk', label: 'AK / SK', tone: 'info' },
  { value: 'anonymous', label: '匿名只读', tone: 'default' },
])
export type StorageAuthType = EnumValue<typeof StorageAuthType>

/** 存储源连通状态（对应后端 StorageConnectivity） */
export const StorageConnectivity = defineEnum([
  { value: 'healthy', label: '连通正常', tone: 'success' },
  { value: 'unhealthy', label: '连接异常', tone: 'danger' },
  { value: 'untested', label: '未测试', tone: 'default' },
])
export type StorageConnectivity = EnumValue<typeof StorageConnectivity>

/** 存储源连通测试失败环节（对应后端 StorageTestStage） */
export const StorageTestStage = defineEnum([
  { value: 'network', label: '网络连通', tone: 'danger' },
  { value: 'auth', label: '鉴权校验', tone: 'warning' },
  { value: 'bucket', label: '存储桶访问', tone: 'warning' },
])
export type StorageTestStage = EnumValue<typeof StorageTestStage>
