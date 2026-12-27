import { useState } from 'react'
import { useEditor } from '../state/editorStore'
import { fill, useDict } from '../i18n'
import {
  ADJUSTMENT_SPECS,
  DEFAULT_ADJUSTMENTS,
  isDefault,
  type AdjustmentGroup,
} from '../types/adjustments'
import {
  CURVE_CHANNELS,
  WHEEL_KEYS,
  isNeutralCurve,
  isNeutralGrade,
  hasCurves,
  hasWheels,
  neutralCurve,
  type CurveChannel,
} from '../types/grade'
import {
  isNeutralCalibration,
  normaliseCalibration,
  type CalibrationKey,
} from '../types/calibration'
import { MIX_COLORS } from '../types/mixer'
import {
  computeAdaptiveArtisticEnhancement,
  type ArtisticEnhanceMode,
} from '../lib/aiDeepEngine'
import { PresetStrip } from './PresetStrip'
import { MixerPanel } from './MixerPanel'
import { ColorWheel } from './ColorWheel'
import { CurveEditor } from './CurveEditor'
import { SecondaryPanel } from './SecondaryPanel'
import { Slider } from './Slider'
import { IconDownload, IconReset } from './icons'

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

const WB_PRESETS: { id: string; label: string; temp: number; tint: number }[] = [
  { id: 'daylight', label: 'Ban ngày', temp: 4, tint: 0 },
  { id: 'cloudy', label: 'Nhiều mây', temp: 12, tint: 2 },
  { id: 'shade', label: 'Bóng râm', temp: 18, tint: 4 },
  { id: 'tungsten', label: 'Đèn vàng', temp: -22, tint: -2 },
  { id: 'fluorescent', label: 'Huỳnh quang', temp: -8, tint: 14 },
  { id: 'neutral_wb', label: 'Mặc định', temp: 0, tint: 0 },
]

const CAL_SPEC = { min: -100, max: 100, step: 1, origin: 0 }
const CAL_CONTROLS: { key: CalibrationKey; label: string }[] = [
  { key: 'redHue', label: 'Sắc đỏ (Red Hue)' },
  { key: 'redSat', label: 'Bão hòa đỏ (Red Sat)' },
  { key: 'greenHue', label: 'Sắc lục (Green Hue)' },
  { key: 'greenSat', label: 'Bão hòa lục (Green Sat)' },
  { key: 'blueHue', label: 'Sắc lam (Blue Hue)' },
  { key: 'blueSat', label: 'Bão hòa lam (Blue Sat)' },
]

type SectionKey =
  | 'ai'
  | 'light'
  | 'color'
  | 'hsl'
  | 'curves'
  | 'wheels'
  | 'calibration'
  | 'selective'
  | 'detail'
  | 'effects'
  | 'lut'

export function AdjustmentsPanel({ onExport }: { onExport: () => void }) {
  const image = useEditor((s) => s.image)
  const adjustments = useEditor((s) => s.edit.adjustments)
  const grade = useEditor((s) => s.edit.grade)
  const startEdit = useEditor((s) => s.startEdit)
  const setAdjustment = useEditor((s) => s.setAdjustment)
  const endEdit = useEditor((s) => s.endEdit)
  const resetAdjustments = useEditor((s) => s.resetAdjustments)
  const setWheel = useEditor((s) => s.setWheel)
  const setCurve = useEditor((s) => s.setCurve)
  const setCalibration = useEditor((s) => s.setCalibration)
  const resetCalibration = useEditor((s) => s.resetCalibration)
  const resetGrade = useEditor((s) => s.resetGrade)

  const [busyMode, setBusyMode] = useState<ArtisticEnhanceMode | null>(null)
  const [channel, setChannel] = useState<CurveChannel>('rgb')
  const [openSec, setOpenSec] = useState<Record<SectionKey, boolean>>({
    ai: true,
    light: true,
    color: true,
    hsl: false,
    curves: false,
    wheels: false,
    calibration: false,
    selective: false,
    detail: false,
    effects: false,
    lut: false,
  })
  const t = useDict()

  if (!image) {
    return (
      <aside className="panel">
        <p className="panel__empty">{t.panel.emptyAdjust}</p>
      </aside>
    )
  }

  const toggleSec = (key: SectionKey) =>
    setOpenSec((prev) => ({ ...prev, [key]: !prev[key] }))

  const expandAll = (expand: boolean) =>
    setOpenSec({
      ai: expand,
      light: true,
      color: true,
      hsl: expand,
      curves: expand,
      wheels: expand,
      calibration: expand,
      selective: expand,
      detail: expand,
      effects: expand,
      lut: expand,
    })

  const hasGroupChanges = (group: AdjustmentGroup) =>
    ADJUSTMENT_SPECS.filter((s) => s.group === group).some(
      (s) => adjustments[s.key] !== DEFAULT_ADJUSTMENTS[s.key],
    )

  const hasHslChanges = MIX_COLORS.some((k) => {
    const v = grade.mixer?.[k]
    return Boolean(v && (v.hue !== 0 || v.saturation !== 0 || v.luminance !== 0))
  })
  const hasCurveChanges = hasCurves(grade.curves)
  const hasWheelChanges = hasWheels(grade.wheels)
  const hasCalChanges = !isNeutralCalibration(grade.calibration)
  const hasSelectiveChanges = grade.secondaries.length > 0
  const hasLutChanges = Boolean(grade.lut && grade.lut.amount > 0)

  const untouched = isDefault(adjustments) && isNeutralGrade(grade)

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

  const applyWbPreset = (wb: (typeof WB_PRESETS)[number]) => {
    const cur = useEditor.getState().edit.adjustments
    useEditor.getState().commit(
      { adjustments: { ...cur, temperature: wb.temp, tint: wb.tint } },
      { kind: 'text', text: `Cân bằng trắng: ${wb.label}` },
    )
  }

  const resetGroup = (group: AdjustmentGroup, label: string) => {
    const cur = { ...useEditor.getState().edit.adjustments }
    for (const s of ADJUSTMENT_SPECS) {
      if (s.group === group) cur[s.key] = DEFAULT_ADJUSTMENTS[s.key]
    }
    useEditor.getState().commit({ adjustments: cur }, { kind: 'text', text: `Đặt lại ${label}` })
  }

  const resetAllColor = () => {
    resetAdjustments()
    resetGrade()
  }

  const renderSectionHead = (
    key: SectionKey,
    title: string,
    active: boolean,
    onReset?: () => void,
  ) => (
    <div
      className="group__head"
      style={{ cursor: 'pointer', userSelect: 'none' }}
      onClick={() => toggleSec(key)}
    >
      <h2 className="group__title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, margin: 0 }}>
        <span style={{ fontSize: 9, opacity: 0.7 }}>{openSec[key] ? '▼' : '▶'}</span>
        <span>{title}</span>
        {active && (
          <span
            aria-hidden="true"
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: 'var(--accent)',
              display: 'inline-block',
            }}
          />
        )}
      </h2>
      {onReset && active && (
        <button
          type="button"
          className="group__action"
          title={`Đặt lại ${title}`}
          aria-label={`Đặt lại ${title}`}
          onClick={(e) => {
            e.stopPropagation()
            onReset()
          }}
        >
          <IconReset size={13} />
        </button>
      )}
    </div>
  )

  const cal = normaliseCalibration(grade.calibration)
  const curve = grade.curves[channel]
  const curveTouched = !isNeutralCurve(curve)

  return (
    <aside className="panel">
      <div className="panel__scroll">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 12px 8px', gap: 6 }}>
          <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>Trọn bộ công cụ chỉnh màu Pro</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="btn" style={{ height: 22, padding: '0 7px', fontSize: 10 }} onClick={() => expandAll(true)}>
              Mở hết
            </button>
            <button type="button" className="btn" style={{ height: 22, padding: '0 7px', fontSize: 10 }} onClick={() => expandAll(false)}>
              Thu gọn
            </button>
          </div>
        </div>

        {/* 1. AI Adaptive 1-Tap */}
        <section className="group">
          {renderSectionHead('ai', 'Tối Ưu Nghệ Thuật 1 Chạm (AI)', false)}
          {openSec.ai && (
            <div className="lumato-preset-grid" style={{ marginTop: 8 }}>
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
          )}
        </section>

        {/* 2. Light */}
        <section className="group">
          {renderSectionHead('light', t.groups.light, hasGroupChanges('light'), () =>
            resetGroup('light', t.groups.light),
          )}
          {openSec.light &&
            ADJUSTMENT_SPECS.filter((spec) => spec.group === 'light').map((spec) => (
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

        {/* 3. Color + Quick White Balance */}
        <section className="group">
          {renderSectionHead('color', t.groups.color, hasGroupChanges('color'), () =>
            resetGroup('color', t.groups.color),
          )}
          {openSec.color && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, margin: '6px 0 8px' }}>
                {WB_PRESETS.map((wb) => (
                  <button
                    key={wb.id}
                    type="button"
                    className={`btn${adjustments.temperature === wb.temp && adjustments.tint === wb.tint && wb.id !== 'neutral_wb' ? ' btn--active' : ''}`}
                    style={{ height: 22, padding: '0 6px', fontSize: 10 }}
                    onClick={() => applyWbPreset(wb)}
                  >
                    {wb.label}
                  </button>
                ))}
              </div>
              {ADJUSTMENT_SPECS.filter((spec) => spec.group === 'color').map((spec) => (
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
            </>
          )}
        </section>

        {/* 4. HSL 8-Color Mixer */}
        <section className="group">
          {renderSectionHead('hsl', 'Trộn Màu HSL (8 Kênh Màu)', hasHslChanges)}
          {openSec.hsl && <MixerPanel />}
        </section>

        {/* 5. Tone Curves (RGB, R, G, B) */}
        <section className="group">
          {renderSectionHead('curves', t.grade.curvesTitle, hasCurveChanges, () => {
            startEdit()
            setCurve(channel, neutralCurve())
            endEdit()
          })}
          {openSec.curves && (
            <div style={{ marginTop: 8 }}>
              <div className="segmented segmented--curve">
                {CURVE_CHANNELS.map((option) => (
                  <button
                    key={option}
                    aria-pressed={channel === option}
                    onClick={() => setChannel(option)}
                    className={isNeutralCurve(grade.curves[option]) ? undefined : 'segmented__marked'}
                  >
                    {t.grade.channels[option]}
                  </button>
                ))}
              </div>
              <CurveEditor
                channel={channel}
                curve={curve}
                labels={t.grade.channels}
                onStart={startEdit}
                onChange={(next) => setCurve(channel, next)}
                onEnd={endEdit}
              />
              {curveTouched && (
                <button
                  type="button"
                  className="btn"
                  style={{ marginTop: 6, height: 24, fontSize: 10.5, width: '100%' }}
                  onClick={() => {
                    startEdit()
                    setCurve(channel, neutralCurve())
                    endEdit()
                  }}
                >
                  Đặt lại kênh {t.grade.channels[channel]}
                </button>
              )}
            </div>
          )}
        </section>

        {/* 6. 4-Way Color Grading Wheels */}
        <section className="group">
          {renderSectionHead('wheels', t.grade.wheelsTitle, hasWheelChanges)}
          {openSec.wheels && (
            <div className="wheels" style={{ marginTop: 8 }}>
              {WHEEL_KEYS.map((key) => (
                <ColorWheel
                  key={key}
                  label={t.grade.wheels[key]}
                  hint={t.grade.wheelHints[key]}
                  balanceLabel={fill(t.grade.balance, { name: t.grade.wheels[key] })}
                  masterLabel={`${t.grade.wheels[key]} · ${t.grade.master}`}
                  resetLabel={fill(t.grade.resetWheel, { name: t.grade.wheels[key] })}
                  value={grade.wheels[key]}
                  onStart={startEdit}
                  onChange={(patch) => setWheel(key, patch)}
                  onEnd={endEdit}
                />
              ))}
            </div>
          )}
        </section>

        {/* 7. Camera Calibration (RGB Primaries) */}
        <section className="group">
          {renderSectionHead('calibration', 'Hiệu Chuẩn Máy Ảnh (RGB)', hasCalChanges, resetCalibration)}
          {openSec.calibration && (
            <div style={{ marginTop: 6 }}>
              {CAL_CONTROLS.map((c) => (
                <Slider
                  key={c.key}
                  spec={CAL_SPEC}
                  label={c.label}
                  value={cal[c.key]}
                  defaultValue={0}
                  onStart={startEdit}
                  onChange={(v) => setCalibration({ [c.key]: v })}
                  onEnd={endEdit}
                />
              ))}
            </div>
          )}
        </section>

        {/* 8. Selective Color & Masking */}
        <section className="group">
          {renderSectionHead('selective', 'Chỉnh Màu Chọn Lọc (Vùng & Mặt Nạ)', hasSelectiveChanges)}
          {openSec.selective && (
            <div style={{ marginTop: 8 }}>
              <SecondaryPanel />
            </div>
          )}
        </section>

        {/* 9. Detail & Sharpening */}
        <section className="group">
          {renderSectionHead('detail', t.groups.detail, hasGroupChanges('detail'), () =>
            resetGroup('detail', t.groups.detail),
          )}
          {openSec.detail &&
            ADJUSTMENT_SPECS.filter((spec) => spec.group === 'detail').map((spec) => (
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

        {/* 10. Film & Optical Effects */}
        <section className="group">
          {renderSectionHead('effects', t.groups.effects, hasGroupChanges('effects'), () =>
            resetGroup('effects', t.groups.effects),
          )}
          {openSec.effects &&
            ADJUSTMENT_SPECS.filter((spec) => spec.group === 'effects').map((spec) => (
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

        {/* 11. 3D LUT (.cube) */}
        <section className="group">
          {renderSectionHead('lut', 'Nhập 3D LUT (.cube) & Công Thức', hasLutChanges)}
          {openSec.lut && <PresetStrip />}
        </section>
      </div>

      <div className="panel__footer">
        <button className="btn" onClick={resetAllColor} disabled={untouched}>
          <IconReset /> {t.panel.reset}
        </button>
        <button className="btn btn--primary" onClick={onExport}>
          <IconDownload /> {t.app.export}
        </button>
      </div>
    </aside>
  )
}
