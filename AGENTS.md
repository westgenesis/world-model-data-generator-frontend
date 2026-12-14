# 项目约束

## 技术栈与环境

- 技术栈：Vite 8 + React 19 + TypeScript 6 + pnpm + Ant Design 6 + Tailwind CSS v4 + TanStack Router（文件路由）+ TanStack Query + ky + Zod 4 + Zustand + Konva（`react-konva`）+ CodeMirror 6 + Vitest。
- 本地开发端口默认 `8081`（`pnpm dev`），`/api` 代理目标见 `.env` / `.env.local` 中的 `VITE_PROXY_TARGET`。

## UI 展示规范

- 系统中所有业务 ID 展示前不要加 `#` 前缀（例如直接展示 `3001`，不要写成 `#3001`），适用于表格、详情、弹窗标题、兜底名称及操作提示等场景；仅 CSS/SVG 引用（如 `url(#id)`、十六进制色值）与非 ID 的列表序号（如 `规则 #1`）除外。
- 颜色统一使用语义 token（如 `bg-card`、`text-fg-2`、`border-line`，定义见 `src/styles/index.css` 与 `src/theme/antd-theme.ts`），不要写死色值，以保证暗色模式正常可用。
- 图标统一使用 `lucide-react`，默认 `strokeWidth={1.75}`，菜单/按钮尺寸 16–18。
- 基础交互组件优先使用 Ant Design 6 与 `src/components/` 通用组件（`PageHeader`、`FilterBar`、`FormDrawer`、`EnumTag`、`SectionCard`、`StatCard`）；布局、间距与局部微调使用 Tailwind CSS v4。

## 目录与架构约定

- 原型位于 `docs/原型/`，接口对接资料位于 `docs/对接/`；实现新页面前先对照对应原型与接口文档。
- 文件路由位于 `src/routes/`：
  - `src/routeTree.gen.ts` 由 TanStack Router 插件自动生成，**禁止手动修改**。
  - 常规业务页路由放在 `src/routes/_app/<模块>/`，全屏页面（如场景编辑器）放在 `src/routes/` 根层级。
  - 路由文件只做路由声明，页面实现与子组件放在 `src/features/<模块>/<功能>/`。
  - 新增菜单页时，同步在 `src/config/navigation.ts` 登记导航树（含图标、路径与权限码）以自动生效面包屑与 `⌘K` 搜索。
- 业务枚举统一在 `src/constants/enums.ts` 中使用 `defineEnum` 定义（取值、文案、色调），表单选项、Zod 校验与 `EnumTag` 展示均从此处派生。

## 接口、表单与状态范式

- 接口定义统一放在 `src/api/`：
  - 复用 `src/lib/http.ts` 的 `getJson` / `sendJson` 以及 `src/api/common.ts` 的 `envelope`、`pagedSchema`、`PageParams`。
  - 使用 Zod 4 定义响应模型 Schema 与请求/表单 Schema，导出对应类型及 `toXxxInput` 转换函数。
  - 查询统一导出模块级 `XXX_QUERY_KEY`、带 `placeholderData: keepPreviousData` 的列表 `queryOptions` 及详情 `queryOptions`。
- 表单校验通过 `src/lib/form.ts` 的 `zodRule` 复用 `src/api/` 中的请求 Schema；抽屉表单优先使用 `FormDrawer`。
- 状态分层：
  - 服务端数据统一走 `@tanstack/react-query`，写操作优先使用 `src/hooks/use-action-mutation.ts` 的 `useActionMutation`（统一成功/错误提示与 `invalidateQueries`），禁止在 `useEffect` 中手写请求同步服务端状态。
  - 列表筛选分页优先复用 `src/hooks/use-list-params.ts`（`useListParams`），抽屉开关状态优先复用 `src/hooks/use-drawer-state.ts`（`useDrawerState`）。
  - 局部 UI 状态使用 `useState`，仅跨模块共享的客户端状态放进 `src/stores/`（Zustand，消费时使用细粒度 selector）。

## 代码风格与提交

- 注释使用中文，函数使用箭头函数并附 JSDoc，单文件不超过 500 行。
- 提交信息遵循 Conventional Commits（如 `feat: 新增任务列表`）。

## 自检与测试

- 代码改动完成后，默认运行 `pnpm typecheck`、`pnpm lint`，以及与改动相关的 `pnpm test:run`（Vitest + Testing Library）确认通过。
- 本项目不要求 AI 做端到端（E2E）测试；除非我明确要求，否则不要运行 E2E 测试。
- 开发完成相关功能后，主动告诉我可以测试了，由我本人来验证。

## 项目级工作流技能

- 新建业务页面 / 路由 / CRUD 模块：参见 `.agents/skills/new-feature-page/SKILL.md`
- 接入后端接口与 Zod / Query 定义：参见 `.agents/skills/integrate-backend-api/SKILL.md`
- 交付前自检与规范审查：参见 `.agents/skills/frontend-pre-delivery-check/SKILL.md`
