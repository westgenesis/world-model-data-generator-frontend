---
name: new-feature-page
description: >-
  Use this skill when creating a new frontend page, CRUD list module, form drawer,
  or navigation route in world-model-data-generator-frontend. Covers prototype lookup,
  enums, Zod + TanStack Query API layer, feature UI components, TanStack Router file
  routes, navigation registration, and unit tests.
---

# 新建前端业务页面标准流程

在本仓库新增业务页面或 CRUD 功能模块时，严格按以下顺序落地，确保与既有模块风格一致。

## 1. 对齐原型与既有范式

1. 检查 `docs/原型/` 中对应的原型页面，以及 `docs/对接/` 中的接口约定。
2. 参考现有成熟模块作为样板：
   - API 层：`src/api/datasets.ts`、`src/api/common.ts`
   - 列表与抽屉页面：`src/features/dataset/categories/DataCategoriesPage.tsx`
   - 文件路由声明：`src/routes/_app/dataset/categories.tsx`
   - 页面单测：`src/features/dataset/categories/DataCategoriesPage.test.tsx`

## 2. 定义枚举与接口层

1. **枚举**：若涉及状态、类型等业务枚举，在 `src/constants/enums.ts` 使用 `defineEnum` 定义（含 `value`、`label`、`tone`），并导出同名 `EnumValue<typeof Xxx>` 类型。
2. **接口与校验**：在 `src/api/<domain>.ts` 中复用 `getJson`/`sendJson`（`src/lib/http.ts`）及 `envelope`/`pagedSchema`/`PageParams`（`src/api/common.ts`），定义：
   - 响应模型 Schema 与类型
   - 新建/编辑表单 Schema（供 `zodRule` 复用）及 `toXxxInput` 转换函数
   - 模块根 `XXX_QUERY_KEY`、`xxxListQueryOptions`（带 `placeholderData: keepPreviousData`）、`xxxDetailQueryOptions` 及写操作函数

## 3. 实现业务页面与子组件

在 `src/features/<模块>/<功能>/` 下组织页面与子组件（单文件不超过 500 行，使用箭头函数与中文 JSDoc）：

1. **通用组件复用**：
   - 页头：`PageHeader`（`src/components/PageHeader.tsx`）
   - 筛选栏：`FilterBar` / `FilterField`（`src/components/FilterBar.tsx`）
   - 表单抽屉：`FormDrawer`（`src/components/FormDrawer.tsx`），结合 `zodRule`（`src/lib/form.ts`）做校验
   - 枚举标签：`EnumTag`（`src/components/EnumTag.tsx`）
   - 指标/区块：`StatCard`、`SectionCard`
2. **通用 Hooks 复用**：
   - 列表筛选分页：`useListParams`（`src/hooks/use-list-params.ts`）
   - 抽屉开关与当前记录：`useDrawerState`（`src/hooks/use-drawer-state.ts`）
   - 写操作提示与缓存失效：`useActionMutation`（`src/hooks/use-action-mutation.ts`）
   - 权限控制：`usePermissions`（`src/hooks/use-permissions.ts`）
3. **UI 红线核对**：
   - 所有业务 ID 展示不加 `#` 前缀（例如直接展示 `3001`）。
   - 颜色只用语义 token（`bg-card`、`text-fg-2`、`border-line` 等），不写死色值，确保暗色模式可用。
   - 图标统一从 `lucide-react` 引入，默认 `strokeWidth={1.75}`，按钮/菜单尺寸 16–18。

## 4. 注册文件路由与导航

1. 常规页面在 `src/routes/_app/<模块>/<页面>.tsx` 仅做 `createFileRoute` 声明；全屏页面放在 `src/routes/` 根层级。
2. 如需生成最新路由树，运行 `pnpm exec tsr generate`（**禁止手动修改 `src/routeTree.gen.ts`**）。
3. 如为新增菜单页，在 `src/config/navigation.ts` 的 `NAV_TREE` 登记节点（含 `icon`、路径与 `permission`）；如涉及新权限码，同步登记至 `src/constants/permissions.ts`。

## 5. 测试与交付验收

1. 在同目录补充 `<PageName>.test.tsx`（Vitest + `@testing-library/react` + `@testing-library/user-event`），覆盖核心渲染、筛选/交互与写操作分支。
2. 依次执行自检命令并确保全部通过：
   ```bash
   pnpm typecheck
   pnpm lint
   pnpm test:run
   ```
3. **不要运行 Playwright E2E 测试**（除非用户明确要求）；自检通过后主动告知用户可打开 `http://localhost:8081` 进行手动验证。
