import { Alert, Button, InputNumber, Radio, Slider, Switch, Tag, Tooltip } from 'antd'
import { Copy, Plus, Trash2 } from 'lucide-react'
import { EnumTag } from '@/components/EnumTag'
import type {
  TaskCameraKey,
  TaskGeographicSetting,
  TaskResolution,
  TaskTimeOfDay,
  TaskWeather,
} from '@/constants/enums'
import {
  TaskCameraKey as TaskCameraKeyEnum,
  TaskGeographicSetting as TaskGeographicSettingEnum,
  TaskResolution as TaskResolutionEnum,
  TaskTimeOfDay as TaskTimeOfDayEnum,
  TaskWeather as TaskWeatherEnum,
} from '@/constants/enums'
import { CameraCaptionsEditor } from './CameraCaptionsEditor'
import type { DraftConfigRow } from './types'
import { cloneConfigRow, countFilledCaptions, createDefaultConfigRow } from './types'

interface GeneralizationRowsEditorProps {
  /** 当前泛化配置行列表 */
  rows: DraftConfigRow[]
  /** 是否显示行内校验错误（点击下一步失败后开启） */
  showValidation?: boolean
  /** 更新配置行列表回调 */
  onChange: (nextRows: DraftConfigRow[]) => void
}

/**
 * 增强泛化配置行列表编辑器：一行对应一次泛化渲染请求与 1 个新片段（v1 clip_count 隐藏固定为 1）
 * @param props - 配置行数组、校验态与变更回调
 */
export const GeneralizationRowsEditor = ({
  rows,
  showValidation = false,
  onChange,
}: GeneralizationRowsEditorProps) => {
  /** 更新指定行的顶层字段 */
  const updateRow = (index: number, patch: Partial<DraftConfigRow>) => {
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }

  /** 更新指定行的外观配置字段 */
  const updateAppearance = (index: number, patch: Partial<DraftConfigRow['appearance']>) => {
    onChange(
      rows.map((row, i) =>
        i === index ? { ...row, appearance: { ...row.appearance, ...patch } } : row,
      ),
    )
  }

  /** 更新指定行的单路相机视角英文描述 */
  const updateCaption = (index: number, cameraKey: TaskCameraKey, text: string) => {
    onChange(
      rows.map((row, i) =>
        i === index
          ? {
              ...row,
              appearance: {
                ...row.appearance,
                captions: {
                  ...row.appearance.captions,
                  [cameraKey]: text,
                },
              },
            }
          : row,
      ),
    )
  }

  /** 追加一条默认配置行 */
  const handleAddRow = () => {
    onChange([...rows, createDefaultConfigRow()])
  }

  /** 复制指定配置行到其后 */
  const handleCloneRow = (index: number) => {
    const source = rows[index]
    if (!source) return
    const next = [...rows]
    next.splice(index + 1, 0, cloneConfigRow(source))
    onChange(next)
  }

  /** 删除指定配置行（至少保留 1 行） */
  const handleRemoveRow = (index: number) => {
    if (rows.length <= 1) return
    onChange(rows.filter((_, i) => i !== index))
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-fg">
            泛化配置行
            <span className="ms-2 text-xs font-normal text-fg-3">
              共 {rows.length} 行 · 预计产出 {rows.length} 个片段
            </span>
          </h3>
          <p className="mt-0.5 text-xs text-fg-3">
            每条配置行对应生成 1 个新片段，需要生成多个片段请新增或复制配置行。
          </p>
        </div>
        <Button
          type="primary"
          ghost
          size="small"
          icon={<Plus size={14} strokeWidth={1.75} />}
          onClick={handleAddRow}
        >
          添加配置行
        </Button>
      </div>

      <Alert
        type="info"
        showIcon
        title="每条配置行需配置环境外观参数并填写 6 个相机视角的英文画面描述。"
      />

      <div className="space-y-3">
        {rows.map((row, index) => {
          const filledCaptions = countFilledCaptions(row.appearance.captions)
          const totalCaptions = TaskCameraKeyEnum.items.length
          return (
            <fieldset
              key={row.key}
              className="rounded-xl border border-line bg-card p-4 shadow-card"
            >
              <legend className="sr-only">泛化配置行 {index + 1}</legend>

              {/* 配置行头部：序号 + 实时摘要 + 操作 */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-md bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary tabular-nums">
                    配置行 {index + 1}
                  </span>
                  <EnumTag enumDef={TaskResolutionEnum} value={row.resolution} />
                  <EnumTag enumDef={TaskTimeOfDayEnum} value={row.appearance.time_of_day} />
                  <EnumTag enumDef={TaskWeatherEnum} value={row.appearance.weather} />
                  <Tag className="me-0 tabular-nums">
                    强度 {row.appearance.intensity.toFixed(2)}
                  </Tag>
                  <EnumTag
                    enumDef={TaskGeographicSettingEnum}
                    value={row.appearance.geographic_setting}
                  />
                  <Tag color={row.generate_point_cloud ? 'processing' : 'default'} className="me-0">
                    {row.generate_point_cloud ? '生成点云' : '不生成点云'}
                  </Tag>
                  <Tag
                    color={
                      filledCaptions === totalCaptions
                        ? 'success'
                        : showValidation
                          ? 'error'
                          : 'default'
                    }
                    className="me-0 tabular-nums"
                  >
                    视角描述 {filledCaptions}/{totalCaptions}
                  </Tag>
                </div>

                <div className="flex items-center gap-1">
                  <Tooltip title="复制此行配置">
                    <Button
                      size="small"
                      type="text"
                      aria-label={`复制配置行 ${index + 1}`}
                      icon={<Copy size={14} strokeWidth={1.75} />}
                      onClick={() => handleCloneRow(index)}
                    >
                      复制
                    </Button>
                  </Tooltip>
                  <Tooltip title={rows.length <= 1 ? '至少保留 1 条配置行' : '删除此行'}>
                    <Button
                      size="small"
                      type="text"
                      danger
                      disabled={rows.length <= 1}
                      aria-label={`删除配置行 ${index + 1}`}
                      icon={<Trash2 size={14} strokeWidth={1.75} />}
                      onClick={() => handleRemoveRow(index)}
                    >
                      删除
                    </Button>
                  </Tooltip>
                </div>
              </div>

              {/* 配置项主体 */}
              <div className="grid gap-4 lg:grid-cols-2">
                {/* 分辨率 */}
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-fg-2">
                    分辨率 <span className="text-danger">*</span>
                  </div>
                  <Radio.Group
                    aria-label={`配置行 ${index + 1} 分辨率`}
                    optionType="button"
                    buttonStyle="solid"
                    size="small"
                    value={row.resolution}
                    options={TaskResolutionEnum.options}
                    onChange={(event) =>
                      updateRow(index, { resolution: event.target.value as TaskResolution })
                    }
                  />
                </div>

                {/* 是否生成点云 */}
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-fg-2">生成点云</div>
                  <div className="flex items-center gap-2.5 pt-0.5">
                    <Switch
                      aria-label={`配置行 ${index + 1} 生成点云`}
                      checked={row.generate_point_cloud}
                      onChange={(checked) => updateRow(index, { generate_point_cloud: checked })}
                    />
                    <span className="text-xs text-fg-2">
                      {row.generate_point_cloud
                        ? '开启：同步生成点云数据'
                        : '关闭：仅产出视频与真值标注'}
                    </span>
                  </div>
                </div>

                {/* 时段 */}
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-fg-2">
                    时段 <span className="text-danger">*</span>
                  </div>
                  <Radio.Group
                    aria-label={`配置行 ${index + 1} 时段`}
                    optionType="button"
                    size="small"
                    value={row.appearance.time_of_day}
                    options={TaskTimeOfDayEnum.options}
                    onChange={(event) =>
                      updateAppearance(index, {
                        time_of_day: event.target.value as TaskTimeOfDay,
                      })
                    }
                  />
                </div>

                {/* 地域场景 */}
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-fg-2">
                    地域场景 <span className="text-danger">*</span>
                  </div>
                  <Radio.Group
                    aria-label={`配置行 ${index + 1} 地域场景`}
                    optionType="button"
                    size="small"
                    value={row.appearance.geographic_setting}
                    options={TaskGeographicSettingEnum.options}
                    onChange={(event) =>
                      updateAppearance(index, {
                        geographic_setting: event.target.value as TaskGeographicSetting,
                      })
                    }
                  />
                </div>

                {/* 天气 */}
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-fg-2">
                    天气 <span className="text-danger">*</span>
                  </div>
                  <Radio.Group
                    aria-label={`配置行 ${index + 1} 天气`}
                    optionType="button"
                    size="small"
                    value={row.appearance.weather}
                    options={TaskWeatherEnum.options}
                    onChange={(event) =>
                      updateAppearance(index, { weather: event.target.value as TaskWeather })
                    }
                  />
                </div>

                {/* 天气强度（滑块 + 数字输入，全天气均展示） */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium text-fg-2">
                    <span>
                      天气强度（0 最弱 – 1 最强） <span className="text-danger">*</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <Slider
                        min={0}
                        max={1}
                        step={0.05}
                        value={row.appearance.intensity}
                        tooltip={{ formatter: (val) => val?.toFixed(2) }}
                        onChange={(val) =>
                          updateAppearance(index, { intensity: Number(val.toFixed(2)) })
                        }
                      />
                    </div>
                    <InputNumber
                      aria-label={`配置行 ${index + 1} 天气强度`}
                      size="small"
                      className="w-24 shrink-0"
                      min={0}
                      max={1}
                      step={0.05}
                      precision={2}
                      value={row.appearance.intensity}
                      onChange={(val) => {
                        const next = typeof val === 'number' && Number.isFinite(val) ? val : 0
                        updateAppearance(index, {
                          intensity: Number(Math.min(1, Math.max(0, next)).toFixed(2)),
                        })
                      }}
                    />
                  </div>
                </div>
              </div>
              {/* 6 路相机视角英文描述 */}
              <CameraCaptionsEditor
                rowNumber={index + 1}
                value={row.appearance.captions}
                showValidation={showValidation}
                onChange={(cameraKey, text) => updateCaption(index, cameraKey, text)}
              />
            </fieldset>
          )
        })}
      </div>

      <Button
        type="dashed"
        block
        icon={<Plus size={15} strokeWidth={1.75} />}
        onClick={handleAddRow}
      >
        添加一条泛化配置行
      </Button>
    </div>
  )
}
