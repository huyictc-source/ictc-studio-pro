import { useState } from 'react'
import { useEditor } from '../state/editorStore'
import { useDict } from '../i18n'
import { ADJUSTMENT_SPECS, DEFAULT_ADJUSTMENTS, type AdjustmentKey } from '../types/adjustments'
import { CREATIVE_FX, FX_RESET_PATCH, scaleFxPatch, type FxCategory } from '../types/effectsLibrary'
import { BG_COLORS, ID_PHOTO_PRESETS } from '../lib/idPhoto'
import { Slider } from './Slider'
import { IconCloud, IconDownload, IconIdCard, IconReset, IconSparkles } from './icons'

const EFFECT_KEYS: AdjustmentKey[] = [
  'clarity',
  'sharpness',
  'denoise',
  'blur',
  'glow',
  'halation',
  'fade',
  'vignette',
  'grain',
]

export function BackgroundPanel({
  onOpenIdPhoto,
  onOpenSky,
  onOpenBokeh,
  onOpenRelight,
  onOpenOverlay,
  onOpenSharpQuality,
  onOpenTemplates,
  onOpenAiUpscale,
  onExport,
}: {
  onOpenIdPhoto: () => void
  onOpenSky: () => void
  onOpenBokeh: () => void
  onOpenRelight: () => void
  onOpenOverlay: () => void
  onOpenSharpQuality: () => void
  onOpenTemplates: () => void
  onOpenAiUpscale: () => void
  onExport: () => void
}) {
  const image = useEditor((s) => s.image)
  const adjustments = useEditor((s) => s.edit.adjustments)
  const startEdit = useEditor((s) => s.startEdit)
  const setAdjustment = useEditor((s) => s.setAdjustment)
  const endEdit = useEditor((s) => s.endEdit)
  const [fxCat, setFxCat] = useState<'Tất cả' | FxCategory>('Trong trẻo')
  const [fxId, setFxId] = useState<string>('')
  const [fxStrength, setFxStrength] = useState(100)
  const t = useDict()

  if (!image) {
    return (
      <aside className="panel">
        <p className="panel__empty">{t.panel.emptyAdjust}</p>
      </aside>
    )
  }

  const touched = EFFECT_KEYS.some((k) => adjustments[k] !== DEFAULT_ADJUSTMENTS[k])

  const resetEffects = () => {
    const patch: Partial<typeof adjustments> = {}
    for (const k of EFFECT_KEYS) patch[k] = DEFAULT_ADJUSTMENTS[k]
    useEditor.getState().commit(
      { adjustments: { ...useEditor.getState().edit.adjustments, ...patch } },
      { kind: 'text', text: 'Đặt lại chi tiết & chất phim' },
    )
  }

  return (
    <aside className="panel">
      <div className="panel__scroll">
        <section className="group">
          <h2 className="group__title">Kho Hiệu Ứng Quang Học ({CREATIVE_FX.length} FX)</h2>
          <p className="panel__note" style={{ marginTop: 0 }}>
            Nổi bật 12 hiệu ứng <strong>Trong trẻo</strong> cộng dồn trực tiếp lên mọi bộ màu.
          </p>
          <div className="family-list" style={{ marginBottom: 10 }}>
            {(['Trong trẻo', 'Tất cả', 'Ánh sáng', 'Chất phim', 'Chi tiết', 'Chân dung'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                className={fxCat === cat ? 'selected' : ''}
                onClick={() => setFxCat(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="look-strength" style={{ paddingBottom: 8, marginBottom: 10 }}>
            <label htmlFor="fx-strength">
              Cường độ hiệu ứng <b>{fxStrength}%</b>
            </label>
            <input
              id="fx-strength"
              type="range"
              min={20}
              max={150}
              value={fxStrength}
              onChange={(e) => {
                const v = Number(e.target.value)
                setFxStrength(v)
                const active = CREATIVE_FX.find((f) => f.id === fxId)
                if (active) {
                  useEditor.getState().startEdit()
                  useEditor.setState((s) => ({
                    edit: {
                      ...s.edit,
                      adjustments: {
                        ...s.edit.adjustments,
                        ...FX_RESET_PATCH,
                        ...scaleFxPatch(active, v),
                      },
                    },
                  }))
                }
              }}
              onPointerUp={() => useEditor.getState().endEdit()}
            />
          </div>
          <div className="lumato-preset-grid">
            {CREATIVE_FX.filter((fx) => fxCat === 'Tất cả' || fx.category === fxCat).map((fx) => (
              <button
                key={fx.id}
                type="button"
                className={`lumato-preset-card${fxId === fx.id ? ' lumato-preset-card--active' : ''}`}
                title={fx.desc}
                onClick={() => {
                  setFxId(fx.id)
                  useEditor.getState().commit(
                    {
                      adjustments: {
                        ...useEditor.getState().edit.adjustments,
                        ...FX_RESET_PATCH,
                        ...scaleFxPatch(fx, fxStrength),
                      },
                    },
                    { kind: 'text', text: `Hiệu ứng: ${fx.name}` },
                  )
                }}
              >
                <strong>{fx.name}</strong>
                <small>{fx.category}</small>
              </button>
            ))}
          </div>
        </section>

        <section className="group">
          <h2 className="group__title">Tăng Độ Nét Chuyên Sâu & Chất Lượng HD</h2>
          <div className="lumato-tool-box">
            <p className="panel__note" style={{ marginTop: 0 }}>
              Khử mờ đa tầng chống viền trắng, làm sạch vỡ hạt JPEG, tự bảo vệ da mịn & nâng chất lượng HD 2× tức thì.
            </p>
            <button type="button" className="btn btn--primary" style={{ width: '100%' }} onClick={onOpenSharpQuality}>
              <IconSparkles size={15} /> Mở Tăng Độ Nét Chuyên Sâu & HD
            </button>
          </div>
        </section>

        <section className="group">
          <h2 className="group__title">Phủ Ánh Nắng & Hiệu Ứng Ngoại Cảnh</h2>
          <div className="lumato-tool-box">
            <p className="panel__note" style={{ marginTop: 0 }}>
              Kéo thả tâm Tia nắng xiên, Lens Flare điện ảnh, Hạt Bokeh bay, Cánh hoa anh đào, Tuyết rơi, Mưa nhẹ & Pháo hoa.
            </p>
            <button type="button" className="btn btn--primary" style={{ width: '100%' }} onClick={onOpenOverlay}>
              <IconSparkles size={15} /> Mở Studio Phủ Nắng & Ngoại Cảnh
            </button>
          </div>
        </section>

        <section className="group">
          <h2 className="group__title">Đèn 3D (Relight AI) & Sương Mù 3D</h2>
          <div className="lumato-tool-box">
            <p className="panel__note" style={{ marginTop: 0 }}>
              Tách sáng chủ thể gần và hậu cảnh xa theo chiều sâu 3D, cứu ngược sáng và phủ sương mù thể tích tự nhiên.
            </p>
            <button type="button" className="btn btn--primary" style={{ width: '100%' }} onClick={onOpenRelight}>
              <IconSparkles size={15} /> Mở Đèn 3D & Sương Mù 3D
            </button>
          </div>
        </section>

        <section className="group">
          <h2 className="group__title">Xóa Phông Chân Dung (Bokeh f/1.4)</h2>
          <div className="lumato-tool-box">
            <p className="panel__note" style={{ marginTop: 0 }}>
              AI tự khóa nét khuôn mặt & vai, làm mờ hậu cảnh mượt như ống kính khẩu lớn f/1.4.
            </p>
            <button type="button" className="btn btn--primary" style={{ width: '100%' }} onClick={onOpenBokeh}>
              Mở Xóa Phông Bokeh f/1.4
            </button>
          </div>
        </section>

        <section className="group">
          <h2 className="group__title">Mẫu Khung & Bố Cục In / MXH (12 Mẫu)</h2>
          <div className="lumato-tool-box">
            <p className="panel__note" style={{ marginTop: 0 }}>
              Tạo khung triển lãm, khung phim 35mm, bìa tạp chí, thiệp cưới, kỷ yếu & thẻ sản phẩm sắc nét.
            </p>
            <button type="button" className="btn btn--primary" style={{ width: '100%' }} onClick={onOpenTemplates}>
              Mở Kho Mẫu Khung & Bố Cục
            </button>
          </div>
        </section>

        <section className="group">
          <h2 className="group__title">Tách nền & Studio Ảnh Thẻ</h2>
          <div className="lumato-tool-box">
            <div className="bg-swatches" style={{ marginBottom: 10 }}>
              {BG_COLORS.filter((b) => b.id !== 'keep').map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  className="bg-swatch"
                  title={`${bg.name} — bấm để mở Studio Ảnh thẻ`}
                  style={{ background: bg.swatch }}
                  onClick={onOpenIdPhoto}
                />
              ))}
            </div>
            <p className="panel__note" style={{ margin: '0 0 10px' }}>
              Hỗ trợ {ID_PHOTO_PRESETS.map((p) => p.id.toUpperCase()).join(' · ')} · Xuất tờ ghép in 10×15 cm (300 DPI).
            </p>
            <button type="button" className="btn btn--primary" style={{ width: '100%' }} onClick={onOpenIdPhoto}>
              <IconIdCard size={15} /> Mở Studio Tách Nền & Ảnh Thẻ
            </button>
          </div>
        </section>

        <section className="group">
          <h2 className="group__title">Thay Bầu Trời & Ánh Sáng (Sky Engine)</h2>
          <div className="lumato-tool-box">
            <p className="panel__note" style={{ marginTop: 0 }}>
              Tự tách vùng trời, thay 6 bầu trời HDR hoặc ảnh trời từ máy và hòa ánh sáng tiền cảnh.
            </p>
            <button type="button" className="btn btn--primary" style={{ width: '100%' }} onClick={onOpenSky}>
              <IconCloud size={15} /> Mở Thay Bầu Trời & Hòa Sáng
            </button>
          </div>
        </section>

        <section className="group">
          <h2 className="group__title">Phóng lớn & Phục chế AI (Vulkan)</h2>
          <div className="lumato-tool-box">
            <p className="panel__note" style={{ marginTop: 0 }}>
              Phóng lớn 2× / 4× và khử mờ bằng lõi Real-ESRGAN NCNN chạy hoàn toàn tại máy.
            </p>
            <button type="button" className="btn" style={{ width: '100%' }} onClick={onOpenAiUpscale}>
              <IconSparkles size={15} /> Mở Phóng Lớn AI 2× / 4×
            </button>
          </div>
        </section>

        <section className="group">
          <h2 className="group__title">Chi tiết & Chất phim Studio</h2>
          {ADJUSTMENT_SPECS.filter((spec) => EFFECT_KEYS.includes(spec.key)).map((spec) => (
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
      </div>

      <div className="panel__footer">
        <button className="btn" onClick={resetEffects} disabled={!touched}>
          <IconReset /> Đặt lại
        </button>
        <button className="btn btn--primary" onClick={onExport}>
          <IconDownload /> {t.app.export}
        </button>
      </div>
    </aside>
  )
}
