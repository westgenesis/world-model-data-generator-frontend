---
name: frontend-pre-delivery-check
description: >-
  Use this skill before delivering completed frontend changes, opening a PR, or
  when the user asks to review current git diff and run pre-delivery quality checks
  in world-model-data-generator-frontend. Runs static checks, unit tests, and
  audits project-specific rules without running Playwright E2E tests.
---

# 前端交付前自检与规范审查流程

在功能开发收尾、重构完成或用户要求做交付前检查时，按以下清单完成闭环验证。

## 1. 静态检查与单元测试

依次运行以下仓库门禁命令（注意：**不要运行 `pnpm test:e2e`**，除非用户明确要求）：

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test:run
```

- 若 `format:check` 失败，仅针对本次改动文件运行格式化（如 `pnpm exec prettier --write <changed-files>`），避免污染无关文件。
- 若存在类型、Lint 或单测失败，定位并修复后重新跑通。

## 2. 项目约束 Diff 审查

运行 `git status` 与 `git diff` 逐项核对以下高频红线：

1. **业务 ID 展示规范**：检查所有新增/修改的文案、表格列、抽屉/弹窗标题、Tooltip 与 toast 提示，确认业务 ID 前**没有**添加 `#` 前缀（CSS/SVG `url(#id)`、十六进制色值和非 ID 列表序号除外）。
2. **暗色模式兼容**：检查是否引入写死色值（如 `#fff`、`bg-white`、`text-gray-500`）；应统一使用语义 token（`bg-card`、`text-fg-2`、`border-line` 等）。
3. **文件与函数规范**：
   - 新增或改动的文件是否超过 500 行（超出应拆分）。
   - 函数是否采用箭头函数并附中文 JSDoc 注释。
   - 图标是否统一来自 `lucide-react`（默认 `strokeWidth={1.75}`）。
4. **路由与导航一致性**：
   - `src/routeTree.gen.ts` 不得手动编辑（新增路由须由 TanStack Router 插件/`tsr generate` 生成）。
   - 新增菜单路由是否已在 `src/config/navigation.ts` 登记。
5. **状态与缓存一致性**：
   - 写操作成功后是否失效了对应的 `XXX_QUERY_KEY`。
   - 禁止在 `useEffect` 中手写请求替代 TanStack Query；Zustand 订阅使用 selector。

## 3. 交付汇报

向用户简明汇报：

1. 核心改动摘要与涉及文件路径。
2. 各项自检命令（`typecheck`、`lint`、`format:check`、`test:run`）的执行结果。
3. 明确告知“功能已完成并自检通过，可以在 `http://localhost:8081` 上手动验证”，并列出建议重点验证的页面路径与交互场景。
