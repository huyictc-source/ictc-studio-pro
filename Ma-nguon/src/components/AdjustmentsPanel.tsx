import { useState } from 'react'
import { useEditor } from '../state/editorStore'
import { useDict } from '../i18n'
import {
  ADJUSTMENT_SPECS,
  DEFAULT_ADJUSTMENTS,
  isDefault,
  type AdjustmentGroup,
} from '../types/adjustments'
import {
  computeAdaptiveArtisticEnhancement,
  type ArtisticEnhanceMode,
} from '../lib/aiDeepEngine'
import { PresetStrip } from './PresetStrip'
import { MixerPanel } from './MixerPanel'
import { Slider } from './Slider'
import { IconDownload, IconReset } from './icons'

const COLOR_GROUPS: AdjustmentGroup[] = ['light', 'color']

const ARTISTIC_ENHANCERS: { id: ArtisticEnhanceMode; label: string; desc: string }[] = [
  {
    id: 'pure_clear',
    label: 'Trong Trẻo Tinh Khiết',
    desc: 'AI đo 25 vùng: sáng trong, mở tối & khử mù chuẩn',
  },
  {
    id: 'skin_glow',
    label: 'Da Đẹp Sáng Hồng',
    desc: 'AI Vectorscope da: mịn tự nhiên giữ lỗ chân lông',
  },
  {
    id: 'art_depth',
    label: 'Nghệ Thuật Sâu Lắng',
    desc: 'AI tạo khối ánh sáng, độ nổi sâu & chất phim',
  },
  {
    id: 'muse_light',
    label: 'Nàng Thơ Ngược Nắng',
    desc: 'AI cân ngược sáng mềm mại, bảo vệ vùng sáng',
  },
]

export function AdjustmentsPanel({ onExport }: { onExport: () => void }) {
  const image = useEditor((s) => s.image)
  const adjustments = useEditor((s) => s.edit.adjustments)
  const startEdit = useEditor((s) => s.startEdit)
  const setAdjustment = useEditor((s) => s.setAdjustment)
  const endEdit = useEditor((s) => s.endEdit)
  const resetAdjustments = useEditor((s) => s.resetAdjustments)
  const [busyMode, setBusyMode] = useState<ArtisticEnhanceMode | null>(null)
  const t = useDict()

  if (!image) {
    return (
      <aside className="panel">
        <p className="panel__empty">{t.panel.emptyAdjust}</p>
      </aside>
    )
  }

  const untouched = isDefault(adjustments)

  const runAdaptiveEnhancer = async (item: (typeof ARTISTIC_ENHANCERS)[number]) => {
    if (!image || busyMode) return
    setBusyMode(item.id)
    try {
      const res = await computeAdaptiveArtisticEnhancement(image.bitmap, item.id)
      useEditor.getState().commit(
        { adjustments: { ...useEditor.getState().edit.adjustments, ...res.adjustments } },
        { kind: 'text', text: `AI Nghệ thuật: ${item.label} (${res.verifiedScore}/100đ)` },
      )
      useEditor.getState().notify({
        kind: 'info',
        message: `${item.label} — ${res.summary}`,
      })
    } finally {
      setBusyMode(null)
    }
  }

  return (
    <aside className="panel">
      <div className="panel__scroll">
        <section className="group">
          <h2 className="group__title">Tối Ưu Nghệ Thuật 1 Chạm (AI Thích Ứng)</h2>
          <div className="lumato-preset-grid">
            {ARTISTIC_ENHANCERS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`lumato-preset-card${busyMode === item.id ? ' lumato-preset-card--active' : ''}`}
                disabled={busyMode !== null}
                title={item.desc}
                onClick={() => void runAdaptiveEnhancer(item)}
              >
                <strong>{busyMode === item.id ? 'Đang phân tích GPU…' : item.label}</strong>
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
