# Antigravity 高效前端开发实战指南

> 本文档结合本仓库的真实技术栈（React 19、TypeScript 6、Vite 8、Ant Design 6、Tailwind CSS v4、TanStack Router / Query、Zustand、ky、Zod 4、Konva、CodeMirror 6、Vitest，见 [package.json](../package.json)）以及项目规范（[AGENTS.md](../AGENTS.md)、[README.md](../README.md)）编写，所有提示词、命令与技能示例均可直接在日常开发中复用。

---

## 一、核心心智模型：如何与 Agent 协作最高效

传统聊天式 AI 只能“给代码片段”，而 Antigravity 是**具备读写代码库、运行命令、操作内置浏览器、调度子 Agent 能力的工程协作者**。把效率拉满的关键不是“把提示词写得像论文”，而是遵循一套稳定的协作闭环：

```mermaid
flowchart LR
    A["1. 明确上下文与边界\n(@文件 / 截图 / 原型)"] --> B["2. 先对齐方案\n(/plan 或 /grill-me)"]
    B --> C["3. 放手执行与自检\n(改代码 + typecheck/lint/test)"]
    C --> D["4. 视觉与人工验收\n(本地 8081 实测 / 截图反馈)"]
    D --> E["5. 经验持久化\n(/learn / AGENTS.md / Skill)"]
```

记住三条黄金原则：
1. **用“参考样本”代替长篇大论**：与其写 300 字描述请求封装风格，不如直接 `@src/api/datasets.ts` 说“完全参考这个文件的 `getJson`/`sendJson` + `envelope` + `pagedSchema` + `queryOptions` 写法”。
2. **先对齐、再动手**：涉及 3 个以上文件或交互细节不明确时，先出方案再写代码，能省掉 80% 的返工。
3. **用客观门禁验收**：改动完成后由 AI 自动执行 `pnpm typecheck`、`pnpm lint`、`pnpm test:run` 闭环自检，再交给你手动验收。

---

## 二、调用方式全解：不同场景用什么入口

### 1. 对话输入的三把利器

| 能力 | 操作方式 | 最佳前端场景 |
| :--- | :--- | :--- |
| **`@` 精准引用** | 在输入框敲 `@` 选择文件、目录、历史对话、终端或规则 | 锁定改造范围、指定参考样本、引用 `docs/原型/` 或 `docs/对接/` 文档 |
| **图片 / 截图粘贴** | 直接拖拽或 `⌘+V` 粘贴截图/设计稿 | UI 1:1 还原、样式错位修复、控制台/网络报错截图 |
| **斜杠命令 `/`** | 在输入框敲 `/` 选择内置工作流 | 复杂规划、需求澄清、多 Agent 协作、长对话压缩 |

> **前端最省字数的技巧是“截图 + 一句话”**：遇到样式错位、弹窗层级被遮挡、画布渲染异常时，直接截一张带 DevTools 或问题区域的图贴进来，标注“这里应该对齐 / 间距太大 / 右侧被截断”，比纯文字描述快得多且准确率高。

### 2. 斜杠命令（Slash Commands）速查与实战

| 命令 | 定位 | 什么时候用 | 示例用法 |
| :--- | :--- | :--- | :--- |
| **`/plan`** | 先规划再执行 | 新模块开发、跨路由/状态重构、多文件联动改动 | `/plan 对照 @docs/原型/ 新增任务批量重试与状态筛选功能，先给改动清单` |
| **`/grill-me`** | 交互式需求访谈 | 需求模糊、交互细节没想透、有多个架构方案待拍板 | `/grill-me 我想重构场景编辑器的撤销重做和快捷键体系，你先逐个问清楚需求` |
| **`/boost`** | 深度思考与严谨验证 | 复杂性能瓶颈、Konva 画布交互难题、高风险架构重构 | `/boost 排查并优化大图加载时 Konva 图层卡顿与内存泄漏问题` |
| **`/browser`** | 内置浏览器交互 | 检查本地 `localhost:8081` 渲染、排查前端运行时报错、查看动态网页 | `/browser 打开 http://localhost:8081/dataset/categories，检查 1280px 宽度下筛选栏换行与控制台报错` |
| **`/teamwork`** | 多 Agent 并行协作 | 大型需求可拆成多块独立页面/组件/测试并行推进 | `/teamwork 并行完成 3 个设置子页面的样式统一与 Vitest 单测补充` |
| **`/goal`** | 长链路目标驱动 | 需要多轮迭代直到彻底达标的复杂工程任务 | `/goal 清理全仓库 ESLint 警告并确保 pnpm build 与 pnpm test:run 全部通过` |
| **`/learn`** | 沉淀经验与规范 | 刚纠正完 AI 的代码风格，或刚踩完一个配置大坑 | `/learn 以后表格操作列超过 3 个动作时统一收进下拉菜单` |
| **`/compact`** | 压缩对话上下文 | 同一对话聊了十几轮，准备进入下一阶段时清理冗余历史 | `/compact 保留当前路由和数据模型决策，准备开始写详情抽屉` |
| **`/schedule`** | 定时 / 延后任务 | 周期性巡检、提醒或延后执行的后台任务 | `/schedule 每天上午 9 点检查依赖安全告警并汇总` |

### 3. 在 IDE 中的三级交互梯度（如同时使用 Antigravity IDE）

- **1~10 行局部编写** → **Tab / Supercomplete**：自动补全、跨行跳转、自动补 import，不要切到侧边栏聊天。
- **单个函数 / 组件定点改造** → **`⌘+I`（Inline Command）**：选中代码块，输入“抽取为自定义 Hook”或“改用 semantic token 替换写死色值”，只改选中区域。
- **跨文件功能 / 排查 Bug / 架构调整** → **Agent 对话面板**：放手让 Agent 读代码、改多文件、跑命令自检。

---

## 三、高效前端提示词（Prompt）编写方法与模板库

### 1. 万能 4 要素公式

```text
[1. 目标与背景] 要做什么功能 / 解决什么问题（必要时贴截图、原型或报错）
[2. 参考与范围] @参考文件（风格样板） + 需要改动或禁止触碰的目录/文件
[3. 关键约束]   交互细节、状态归属、边界态（空/加载/错误）、禁止事项
[4. 验收标准]   需要通过的检查命令（typecheck / lint / vitest）与交付方式
```

### 2. 低效 vs 高效 Prompt 对比

| 场景 | 低效写法（容易返工） | 高效写法（一次命中） |
| :--- | :--- | :--- |
| **写新页面** | “帮我写一个数据集管理页” | “对照 `@docs/原型/` 并参考 `@src/features/dataset/categories/DataCategoriesPage.tsx` 与 `@src/api/datasets.ts`，新增「xxx」列表页：使用 `PageHeader`、`FilterBar`、`FormDrawer`、`useListParams`、`useActionMutation`、语义 token 与 `lucide-react` 图标，并在 `src/config/navigation.ts` 登记菜单。完成后跑 `pnpm typecheck`、`pnpm lint`、`pnpm test:run`。” |
| **修 Bug** | “表格筛选坏了，帮我修一下” | “在 `@src/features/xxx` 中，切换状态下拉框后页码没有重置为 1，导致第 3 页切换筛选时接口返回空列表。请定位原因做最小修复，补一条 Vitest 单测覆盖该场景，不要改动筛选 UI 样式。” |
| **调样式** | “这个页面不好看，美化一下” | “用 `hallmark` 技能优化 `@src/features/xxx` 的空状态与顶部概览卡片：遵循现有语义 token（`bg-card`、`text-fg-2`、`border-line`）确保暗色模式正常，适配 1280px~1920px，不要改动业务事件绑定。” |
| **做重构** | “帮我重构一下状态管理” | “先只读调研 `@src/stores/` 和 `@src/features/scene-editor/` 的状态流向，列出重复状态与重渲染隐患，给我 2 套精简方案并对比改造成本。**先不要改代码**，等我确认后再实施。” |

---

### 3. 八大高频前端场景提示词模板（可直接复制）

#### 模板 1：新功能 / 新页面开发（自动匹配项目技能 `new-feature-page`）
```text
/plan 在项目中新增「[功能名称]」页面。

需求说明：
1. 原型参考：@docs/原型/[对应原型文件]
2. 路由路径：/_app/[模块]/[页面]（并在 src/config/navigation.ts 登记导航与权限）
3. 核心交互：[列表筛选 / 新建与编辑 FormDrawer / 启停切换 / 详情查看]
4. 接口契约：[贴出接口路径、参数、返回 JSON 或 @docs/对接/ 文档]

参考范式：
- API 与校验参考：@src/api/datasets.ts
- 页面实现参考：@src/features/dataset/categories/DataCategoriesPage.tsx

约束：
- 严格遵守 AGENTS.md（业务 ID 不加 #、语义 token、中文注释 + 箭头函数 JSDoc、单文件 ≤ 500 行）
- 不要修改无关公共组件

请先输出实施计划（涉及新建/修改的文件清单与状态设计），等我确认后再写代码。
```

#### 模板 2：按设计稿 / 截图 1:1 还原 UI
```text
（粘贴设计稿截图或原型截图）

请根据截图实现「[组件/页面名称]」，落地位置：@src/features/[模块]/[目录]。

实现要求：
1. 优先复用现有 Ant Design 6 组件及 src/components/ 通用组件，布局与间距用 Tailwind v4 工具类。
2. 颜色统一使用语义 token（bg-card、text-fg-2、border-line 等），保证亮/暗色模式一致；图标使用 lucide-react（strokeWidth={1.75}）。
3. 保证在 1280px 和 1920px 桌面宽度下都不错位、不出现横向滚动条，文案过长支持省略提示。
4. 边界态（加载、空态、禁用、错误）做完整。

完成后跑 pnpm typecheck 与 pnpm lint，并告诉我访问路径，我来打开 http://localhost:8081 核对效果。
```

#### 模板 3：接口联调与强类型契约接入（自动匹配项目技能 `integrate-backend-api`）
```text
请将以下后端接口接入到 @src/api/[模块名].ts 中：

接口文档 / 响应示例：
- GET /api/v1/xxx?page=1&size=20
- 响应 JSON：{ ... }

要求：
1. 参考 @src/api/datasets.ts 与 @src/api/common.ts，复用 getJson / sendJson、envelope、pagedSchema、PageParams。
2. 用 Zod 4 定义响应模型 Schema 与表单请求 Schema（供 zodRule 复用），补充 toXxxInput 转换函数。
3. 导出 XXX_QUERY_KEY、listQueryOptions（带 placeholderData: keepPreviousData）、detailQueryOptions 及写操作函数。
4. 如涉及新业务枚举，统一登记到 @src/constants/enums.ts（defineEnum）。
5. 完成后运行 pnpm typecheck 与 pnpm lint 确认零报错。
```

#### 模板 4：精准排查并修复 Bug
```text
帮我排查并修复一个 Bug：

【现象】：[例如：在场景编辑器修改 XML 后切换标签再切回来，未保存内容丢失]
【复现路径】：1. 打开 /scene-editor -> 2. 修改内容 -> 3. 切换 Tab -> 4. 切回
【预期行为】：[切换 Tab 时保留草稿状态，或在离开前二次确认]
【相关入口】：@src/features/[相关目录]（附控制台报错或截图）

要求：
1. 先定位根因并用 3-5 句话说明触发原因。
2. 给出最小侵入修复方案并实施，不要顺手重构无关代码。
3. 如适合单测覆盖，补一条 Vitest 测试用例；最后跑 pnpm typecheck 和 pnpm test:run。
```

#### 模板 5：复杂 Canvas（Konva）/ 编辑器（CodeMirror）/ Zustand 状态改造
```text
/boost 优化 @src/features/scene-editor/ 中的交互逻辑：

目标：[例如：支持框选多个图形、缩放画布时保持工具栏稳定、支持 Cmd+Z 撤销重做]

技术约束：
- react-konva / konva 高频事件（mousemove/dragmove）避免触发 React 全量重渲染
- Zustand 订阅使用细粒度 selector，避免整对象解构导致无关重渲染
- 快捷键绑定需判断焦点是否在 input / textarea / CodeMirror 内，避免误触发

请先分析现有状态流和事件绑定，提出方案，再分步实现并跑 pnpm typecheck 与 pnpm test:run。
```

#### 模板 6：存量代码安全重构（防行为漂移）
```text
请对 @src/features/[目标目录] 做一次结构重构，拆分超大文件（单文件 ≤ 500 行），抽离可复用 Hook 与纯函数。

硬性要求：
1. 保持所有外部 props、路由参数、URL 查询串和用户可见交互行为 100% 不变。
2. 先列出拆分后的文件结构方案给我确认，不要直接大改。
3. 重构完成后运行 pnpm typecheck、pnpm lint、pnpm test:run，并列出关键改动点供我回归验证。
```

#### 模板 7：UI/UX 走查与代码审查（Code Review）
```text
请从以下 4 个维度审查当前 git diff（或 @src/features/[模块]），先只输出报告不要直接改文件：
1. React 19 / Hooks 隐患（竞态条件、闭包陷阱、不必要 effect、重渲染）
2. TanStack Query / Zustand 状态一致性与缓存失效问题
3. UI 细节、暗色模式语义 token、无障碍（a11y）与现代 Web 最佳实践（参考 web-design-guidelines）
4. 类型安全（避免 any / 不安全断言）及 AGENTS.md 规范符合度（如业务 ID 不加 #、单文件 ≤ 500 行）

请按「高危 Bug / 建议优化 / 细节打磨」分级输出，每条附具体文件行号和修复建议。
```

#### 模板 8：补充高质量单元测试（Vitest + Testing Library）
```text
请为 @src/features/[组件或工具函数路径] 补充单元测试。

要求：
1. 参考 @src/features/dataset/categories/DataCategoriesPage.test.tsx 的写法，使用 vitest + @testing-library/react + @testing-library/user-event。
2. 重点测试用户可感知的行为和边界分支（筛选、分页、表单校验、写操作成功与失败提示、权限隐藏等），避免测内部实现细节。
3. 运行 pnpm test:run 确保新增和已有测试全部通过（按 AGENTS.md 约定不跑 Playwright E2E）。
```

---

## 四、进阶能力调用：技能、浏览器与子 Agent

### 1. 本仓库专属项目技能（`.agents/skills/`）

项目已沉淀了 3 个团队共享技能，**只要你在对话中表达对应意图，Antigravity 会自动按需加载**：

| 项目技能 | 路径 | 自动触发场景 |
| :--- | :--- | :--- |
| **`new-feature-page`** | [.agents/skills/new-feature-page/SKILL.md](../.agents/skills/new-feature-page/SKILL.md) | 新建业务页面、CRUD 列表/抽屉、新增路由与导航菜单 |
| **`integrate-backend-api`** | [.agents/skills/integrate-backend-api/SKILL.md](../.agents/skills/integrate-backend-api/SKILL.md) | 对接后端接口、根据 OpenAPI/JSON 编写 `src/api/` 的 Zod Schema 与 Query/Mutation |
| **`frontend-pre-delivery-check`** | [.agents/skills/frontend-pre-delivery-check/SKILL.md](../.agents/skills/frontend-pre-delivery-check/SKILL.md) | 提交或交付前执行全套自检与规范核对（不跑 E2E） |

### 2. 全局通用前端技能

在提示词里提到对应需求或直接点名技能名即可激活：

| 技能名 | 适合场景 | 怎么触发 |
| :--- | :--- | :--- |
| **`hallmark`** | 设计**无 AI 模板味**的高审美新页面，或彻底改版某个页面 | “用 `hallmark` 设计首页” 或 “`/hallmark redesign src/features/...`” |
| **`modern-web-guidance`** | 现代 HTML/CSS/Web API（Popover、Container Queries、表单/无障碍/CWV） | 做前端 UI/DOM 开发时自动触发 |
| **`tailwind-design-system`** | 梳理或扩展 Tailwind CSS v4 Design Token 与组件样式规范 | “用 `tailwind-design-system` 梳理 `src/styles/index.css`” |
| **`web-design-guidelines`** | 审计页面 UI/UX、交互细节、无障碍与前端规范 | “review 一下这个页面的 UI 和交互体验” |
| **`vite`** | Vite 8 打包分包优化、代理配置、HMR 或插件问题 | “用 `vite` 技能分析并优化构建产物体积” |
| **`find-skills`** | 发现并安装新的社区技能 | “帮我找一下有没有 TanStack Query 相关的 skill” |

### 3. 视觉闭环：按需调用内置浏览器（Browser Subagent）

默认情况下，Agent 会遵守 [AGENTS.md](../AGENTS.md) 约定——改完代码跑完静态检查与单测后通知你手动验证。当你需要 Agent 自己进浏览器定位样式错位或运行时报错时，直接明确触发即可：

```text
启动本地开发服务器，然后打开浏览器访问 http://localhost:8081/[目标路径]：
1. 检查页面在 1440px 宽度下的布局是否正常、有没有 Console 报错或失败请求
2. 操作「新建」抽屉验证表单校验提示
3. 发现问题直接定位修复并复核
```

### 4. 子 Agent 并行与生图素材

- **只读深度调研**：遇到复杂老模块，先说“先派调研只读分析 `@src/features/scene-editor/` 的数据流，不要改代码，给我总结”，避免主上下文被海量源码占满。
- **批量并行改造**：多个独立 API 文件或测试文件改造时，可以要求拆分并行处理，或使用 `/teamwork`。
- **内置生图**：缺少空状态插画、占位图或引导图时，直接描述风格与尺寸让 AI 生成并放到 `public/` 目录。

---

## 五、工程化沉淀：让 AI 越用越顺手

1. **`AGENTS.md`（长期生效的项目规则）**：已将核心技术栈、目录架构、接口/表单/状态范式、UI 展示红线与自检命令沉淀在 [AGENTS.md](../AGENTS.md)（并同步至 [CLAUDE.md](../CLAUDE.md)），每次开新对话自动生效。
2. **`.agents/skills/`（高频流程 SOP）**：把每周重复做的流程写成技能并随仓库提交，团队成员拉代码即可共享同一套开发标准。
3. **`/learn` 闭环**：每当你在验收时纠正了 AI 的某个细节习惯，改完后立刻输入 `/learn`，把偏好固化进规范，不再重复提醒。

---

## 六、日常避坑与一页纸速查表

### 常见 6 大避坑点
1. **一任务一对话**：完成一个独立功能后开新对话；长对话切换阶段时敲 `/compact`，防止上下文污染。
2. **明确写“不要做什么”**：加上负向约束（如“不要动路由结构”、“不要升级依赖”、“不要手改 `src/routeTree.gen.ts`”）。
3. **大改动前先“只读分析”**：复杂老模块先出方案再动代码。
4. **给真实报错与截图**：贴完整报错栈、复现步骤或截图，不要只说“报错了”。
5. **注意最新版 API 差异**：本项目使用 React 19、AntD 6、Zod 4、Tailwind v4、TanStack Router v1 等最新主版本，拿不准时让 AI 直接查阅 `node_modules` 类型定义或官方文档。
6. **小步验收、清晰提交**：按里程碑分批改完本地验证并遵循 Conventional Commits 提交（如 `feat: 新增数据集标签筛选`）。

### 一句话指令速查

- **需求还不清楚** → `/grill-me 我想做 [xxx]，先问清楚需求细节`
- **多文件新功能** → `/plan 对照 @docs/原型/ 并参考 @[样板文件] 实现 [xxx]`
- **疑难杂症/性能** → `/boost 定位并优化 [xxx]`
- **全新高颜值页面** → `用 hallmark 设计并实现 [xxx]`
- **样式/交互排障** → `[粘贴截图] 修复图中标注的 3 处样式问题`
- **页面自查预览** → `/browser 打开 http://localhost:8081/[路径] 检查渲染与报错`
- **交付前检查** → `执行交付前自检并 review 当前 git diff`
- **记住这个习惯** → `/learn 以后在当前项目里 [规则内容]`
- **对话太长了** → `/compact` 或直接开新对话
