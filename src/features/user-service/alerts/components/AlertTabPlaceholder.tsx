import type { ReactNode } from 'react'

interface AlertTabPlaceholderProps {
  /** 占位图标 */
  icon: ReactNode
  /** 页签名称 */
  title: string
  /** 页签功能说明 */
  description: string
}

/**
 * 尚未实现的页签占位区块
 * @param props - 图标、标题与功能说明
 */
export const AlertTabPlaceholder = ({ icon, title, description }: AlertTabPlaceholderProps) => (
  <div className="flex animate-fade-up flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-card px-6 py-16 text-center shadow-card motion-reduce:animate-none">
    <span
      aria-hidden
      className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary"
    >
      {icon}
    </span>
    <div className="mt-5 flex items-center gap-2">
      <h2 className="text-base font-semibold text-fg">{title}</h2>
      <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] leading-4 font-medium text-fg-3">
        待实现
      </span>
    </div>
    <p className="mt-2 max-w-md text-[13px] leading-relaxed text-fg-3">{description}</p>
  </div>
)
