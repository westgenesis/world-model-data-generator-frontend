---
name: integrate-backend-api
description: >-
  Use this skill when integrating backend HTTP endpoints, OpenAPI specs, or JSON
  payloads into src/api/ in world-model-data-generator-frontend. Enforces ky +
  Zod 4 schemas, envelope/pagedSchema unwrapping, TanStack Query queryOptions,
  enum alignment, and form validation schema reuse.
---

# 后端接口接入标准流程

在 `src/api/` 下新增或调整后端接口模块时，按以下步骤保持契约类型、缓存键与校验逻辑完全统一。

## 1. 核对接口契约与现有基础设施

1. 阅读用户提供的接口说明、响应 JSON 或 `docs/对接/` 中的文档；若用户明确要求对照远端 OpenAPI，再按约定方式查询。
2. 阅读 `src/api/common.ts` 与 `src/lib/http.ts`，确认已有工具：
   - 响应解包：`envelope(schema)`（解包 `{ data, request_id }`）
   - 分页结构：`pagedSchema(itemSchema)`（`{ items, total, page, size }`）与 `PageParams`（`{ page, pageSize }`）
   - 请求方法：`getJson(url, schema, searchParams)`、`sendJson(method, url, body, schema)`（URL 不以 `/` 开头，例如 `'v1/datasets'`）
3. 参照 `src/api/datasets.ts` 的分段组织结构（数据模型 → 表单/请求 → 查询 → 写操作）。

## 2. 枚举与模型 Schema 定义

1. 新出现的后端枚举先在 `src/constants/enums.ts` 用 `defineEnum` 定义，API Schema 中通过 `z.enum(MyEnum.values)` 引用，避免硬编码字符串数组。
2. 使用 Zod 4 定义响应模型 `xxxSchema` 与 `export type Xxx = z.infer<typeof xxxSchema>`：
   - 字段命名与后端保持一致（后端 `snake_case` 字段在模型中保持原样，与现有 `src/api/` 模块一致）。
   - 时间字段若不同接口时区格式不统一，参考 `src/api/datasets.ts` 使用 `z.string()`（可空字段用 `.nullable()`）。
   - 必填校验提示使用中文（如 `z.string('请输入名称').trim().min(1, '请输入名称')`）。

## 3. 表单校验 Schema 与请求转换

1. 定义 `xxxCreateSchema` / `xxxUpdateSchema`，使其可直接传给 `zodRule(xxxCreateSchema.shape.field)` 用于 AntD Form 校验。
2. 当表单值与请求体存在差异（如空字符串需转 `null`、字符串需 `.trim()`）时，显式定义 `XxxCreateInput` 与纯函数 `toXxxCreateInput(values)`。

## 4. TanStack Query 封装与写操作

1. 导出模块级只读根 Key：`export const XXX_QUERY_KEY = ['xxx'] as const`。
2. 列表查询导出 `xxxListQueryOptions(params)`：
   - 使用 `queryOptions({ ... })`
   - `queryKey: [...XXX_QUERY_KEY, 'list', params]`
   - 分页参数映射为后端的 `page: params.page, size: params.pageSize`
   - 设置 `placeholderData: keepPreviousData` 防止翻页闪烁
3. 详情查询导出 `xxxDetailQueryOptions(id)`。
4. 写操作函数（`createXxx` / `updateXxx` / `deleteXxx`）统一用 `sendJson` 封装，供页面配合 `useActionMutation`（`src/hooks/use-action-mutation.ts`）调用并在 `invalidateKeys` 中失效 `[XXX_QUERY_KEY]`。

## 5. 验证

运行类型检查与 Lint，确保无报错且无破坏性变更：

```bash
pnpm typecheck
pnpm lint
```

若改动影响了已有 API 的测试或 mock，同步运行 `pnpm test:run` 确认全部通过。
