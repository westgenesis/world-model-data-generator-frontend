import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button, Input } from 'antd'
import { describe, expect, it, vi } from 'vitest'
import { FilterBar, FilterField } from './FilterBar'

describe('FilterBar', () => {
  it('渲染搜索地标与表单，支持点击查询、回车提交、点击重置与 extra 扩展按钮', async () => {
    const user = userEvent.setup()
    const onSearch = vi.fn()
    const onReset = vi.fn()
    const onRefresh = vi.fn()

    const { container } = render(
      <FilterBar
        onSearch={onSearch}
        onReset={onReset}
        extra={<Button onClick={onRefresh}>刷新</Button>}
      >
        <FilterField label="关键词">
          <Input placeholder="输入任务名称" />
        </FilterField>
        <FilterField label="时间范围" span={2}>
          <Input placeholder="选择时间范围" />
        </FilterField>
      </FilterBar>,
    )

    expect(container.querySelector('search[aria-label="列表筛选"]')).toBeInTheDocument()

    // 回车提交触发表单 onSearch
    const keywordInput = screen.getByPlaceholderText('输入任务名称')
    await user.type(keywordInput, 'scene{enter}')
    expect(onSearch).toHaveBeenCalledTimes(1)

    // 点击查询按钮再次触发 onSearch
    await user.click(screen.getByRole('button', { name: /查\s*询/ }))
    expect(onSearch).toHaveBeenCalledTimes(2)

    // 点击重置与扩展按钮不会误触发表单提交
    await user.click(screen.getByRole('button', { name: /重\s*置/ }))
    expect(onReset).toHaveBeenCalledTimes(1)
    expect(onSearch).toHaveBeenCalledTimes(2)

    await user.click(screen.getByRole('button', { name: /刷\s*新/ }))
    expect(onRefresh).toHaveBeenCalledTimes(1)
    expect(onSearch).toHaveBeenCalledTimes(2)

    // span={2} 字段在宽容器中启用跨两列样式
    const timeLabel = screen.getByText('时间范围').closest('label')
    expect(timeLabel).toHaveClass('@[460px]/fields:col-span-2')
  })

  it('无操作回调且无 extra 时不渲染操作栏', () => {
    render(
      <FilterBar>
        <FilterField label="状态">
          <Input placeholder="全部" />
        </FilterField>
      </FilterBar>,
    )

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
