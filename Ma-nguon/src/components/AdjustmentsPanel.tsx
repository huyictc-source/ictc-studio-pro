import { useEditor } from '../state/editorStore'
import { useDict } from '../i18n'
import {
  ADJUSTMENT_SPECS,
  DEFAULT_ADJUSTMENTS,
  isDefault,
  type AdjustmentGroup,
} from '../types/adjustments'
import { PresetStrip } from './PresetStrip'
import { MixerPanel } from './MixerPanel'
import { Slider } from './Slider'
import { IconDownload, IconReset } from './icons'

const COLOR_GROUPS: AdjustmentGroup[] = ['light', 'color']

const ARTISTIC_ENHANCERS = [
  {
    id: 'pure_clear',
    label: 'Trong Trẻo Tinh Khiết',
    desc: 'Sáng trong, mở tối thoáng & khử mù nhẹ',
    patch: { exposure: 0.16, highlights: -20, shadows: 22, whites: 8, dehaze: 8, vibrance: 12, glow: 12, sharpness: 12 },
  },
  {
    id: 'skin_glow',
    label: 'Da Đẹp Sáng Hồng',
    desc: 'Mịn da giữ lỗ chân lông, sáng & ửng hồng',
    patch: { exposure: 0.14, highlights: -16, shadows: 18, skinSmooth: 34, skinEven: 30, skinBrighten: 18, skinRosy: 24, skinDeshine: 24, glow: 14 },
  },
  {
    id: 'art_depth',
    label: 'Nghệ Thuật Sâu Lắng',
    desc: 'Tạo khối ánh sáng, độ nổi sâu & chất phim',
    patch: { contrast: 14, highlights: -22, shadows: 10, blacks: -6, clarity: 14, dodgeBurn: 24, fade: 8, vignette: 14 },
  },
  {
    id: 'muse_light',
    label: 'Nàng Thơ Ngược Nắng',
    desc: 'Ánh sáng bồng bềnh mềm mại giàu cảm xúc',
    patch: { exposure: 0.2, temperature: 6, highlights: -22, shadows: 24, saturation: -6, texture: -8, glow: 30, halation: 14 },
  },
] as const

export function AdjustmentsPanel({ onExport }: { onExport: () => void }) {
  const image = useEditor((s) => s.image)
  const adjustments = useEditor((s) => s.edit.adjustments)
  const startEdit = useEditor((s) => s.startEdit)
  const setAdjustment = useEditor((s) => s.setAdjustment)
  const endEdit = useEditor((s) => s.endEdit)
  const resetAdjustments = useEditor((s) => s.resetAdjustments)
  const t = useDict()

  if (!image) {
    return (
      <aside className="panel">
        <p className="panel__empty">{t.panel.emptyAdjust}</p>
      </aside>
    )
  }

  const untouched = isDefault(adjustments)

  return (
    <aside className="panel">
      <div className="panel__scroll">
        <section className="group">
          <h2 className="group__title">Tối Ưu Nghệ Thuật 1 Chạm</h2>
          <div className="lumato-preset-grid">
            {ARTISTIC_ENHANCERS.map((item) => (
              <button
                key={item.id}
                type="button"
                className="lumato-preset-card"
                title={item.desc}
                onClick={() =>
                  useEditor.getState().commit(
                    { adjustments: { ...useEditor.getState().edit.adjustments, ...item.patch } },
                    { kind: 'text', text: `Nghệ thuật: ${item.label}` },
                  )
                }
              >
                <strong>{item.label}</strong>
                <small>{item.desc}</small>
              </button>
            ))}
          </div>
        </section>

        {COLOR_GROUPS.map((group) => (
          <section className="group" key={group}>
            <h2 className="group__title">{t.groups[group]}</h2>
            {ADJUSTMENT_SPECS.filter((spec) => spec.group === group).map((spec) => (
              <Slider
                key={spec.key}
                spec={spec}
                label={t.adjustments[spec.key]}
                value={adjustments[spec.key]}
                defaultValue={DEFAULT_ADJUSTMENTS[spec.key]}
                onStart={startEdit}
                onChange={(value) => setAdjustment(spec.key, value)}
                onEnd={endEdit}
              />
            ))}
          </section>
        ))}
        <MixerPanel />
        <PresetStrip />
      </div>

      <div className="panel__footer">
        <button className="btn" onClick={resetAdjustments} disabled={untouched}>
          <IconReset /> {t.panel.reset}
        </button>
        <button className="btn btn--primary" onClick={onExport}>
          <IconDownload /> {t.app.export}
        </button>
      </div>
    </aside>
  )
}
