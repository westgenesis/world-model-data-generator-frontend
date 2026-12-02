import type { QueryClient } from '@tanstack/react-query'
import { ReactQueryDevtoolsPanel } from '@tanstack/react-query-devtools'
import { TanStackDevtools } from '@tanstack/react-devtools'
import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { Button, Result } from 'antd'

/** 路由上下文 */
interface RouterContext {
  queryClient: QueryClient
}

/** Devtools 插件：放在模块级保持引用稳定，避免路由切换时重复挂载面板 */
const devtoolsPlugins = [
  {
    name: 'TanStack Query',
    render: <ReactQueryDevtoolsPanel style={{ height: '100%' }} />,
  },
  {
    name: 'TanStack Router',
    render: <TanStackRouterDevtoolsPanel style={{ height: '100%' }} />,
  },
]

/** 根组件 */
const RootComponent = () => (
  <>
    <Outlet />
    {/* TanStack Devtools：仅开发环境渲染，floating 模式下触发器可自由拖动 */}
    {import.meta.env.DEV && (
      <TanStackDevtools
        config={{ triggerMode: 'floating', panelLocation: 'bottom' }}
        plugins={devtoolsPlugins}
      />
    )}
  </>
)

/** 全局 404 页面 */
const NotFound = () => {
  return (
    <Result
      status="404"
      title="404"
      subTitle="页面不存在"
      extra={
        <Link to="/">
          <Button type="primary">返回首页</Button>
        </Link>
      }
    />
  )
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootComponent,
  notFoundComponent: NotFound,
})
