import { useEditor } from '../state/editorStore'
import { useDict } from '../i18n'
import { ADJUSTMENT_SPECS, DEFAULT_ADJUSTMENTS, type AdjustmentKey } from '../types/adjustments'
import { Slider } from './Slider'
import { IconDownload, IconReset } from './icons'

const PORTRAIT_KEYS: AdjustmentKey[] = [
  'skinSmooth',
  'skinEven',
  'skinUniformity',
  'skinBrighten',
  'skinRosy',
  'skinDeshine',
  'dodgeBurn',
  'texture',
]

const PORTRAIT_PRESETS = [
  {
    id: 'bridal',
    label: 'Ảnh cưới trắng hồng',
    desc: 'Da sứ trong trẻo, sáng nhẹ & mềm',
    patch: { skinSmooth: 46, skinEven: 40, skinUniformity: 36, skinBrighten: 24, skinRosy: 28, skinDeshine: 30, dodgeBurn: 24, glow: 14 },
  },
  {
    id: 'id_clean',
    label: 'Ảnh thẻ sạch sáng',
    desc: 'Khử bóng dầu, đều da, nét mặt',
    patch: { skinSmooth: 32, skinEven: 36, skinBrighten: 16, skinDeshine: 48, dodgeBurn: 14, sharpness: 16 },
  },
  {
    id: 'editorial_retouch',
    label: 'Chân dung tạp chí',
    desc: 'Tạo khối 3D Dodge & Burn sâu',
    patch: { skinSmooth: 38, skinEven: 30, skinBrighten: 8, skinDeshine: 26, dodgeBurn: 45, clarity: 10 },
  },
  {
    id: 'natural_male',
    label: 'Chú rể / Nam tính',
    desc: 'Giữ nét nam tính, chỉ khử bóng & đều da',
    patch: { skinSmooth: 16, skinEven: 24, skinBrighten: 4, skinDeshine: 44, dodgeBurn: 28, clarity: 12 },
  },
] as const

export function PortraitPanel({
  onOpenFaceAi,
  onOpenRetouch,
  onOpenBodyShape,
  onExport,
}: {
  onOpenFaceAi: () => void
  onOpenRetouch: () => void
  onOpenBodyShape: () => void
  onExport: () => void
}) {
  const image = useEditor((s) => s.image)
  const adjustments = useEditor((s) => s.edit.adjustments)
  const startEdit = useEditor((s) => s.startEdit)
  const setAdjustment = useEditor((s) => s.setAdjustment)
  const endEdit = useEditor((s) => s.endEdit)
  const t = useDict()

  if (!image) {
    return (
      <aside className="panel">
        <p className="panel__empty">{t.panel.emptyAdjust}</p>
      </aside>
    )
  }

  const touched = PORTRAIT_KEYS.some((k) => adjustments[k] !== DEFAULT_ADJUSTMENTS[k])

  const resetPortrait = () => {
    useEditor.getState().commit(
      {
        adjustments: {
          ...useEditor.getState().edit.adjustments,
          skinSmooth: 0,
          skinEven: 0,
          skinUniformity: 0,
          skinBrighten: 0,
          skinRosy: 0,
          skinDeshine: 0,
          dodgeBurn: 0,
          texture: 0,
        },
      },
      { kind: 'text', text: 'Đặt lại chân dung' },
    )
  }

  return (
    <aside className="panel">
      <div className="panel__scroll">
        <section className="group">
          <h2 className="group__title">Chân dung 1 chạm (ICTC Portrait)</h2>
          <div className="lumato-preset-grid">
            {PORTRAIT_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="lumato-preset-card"
                onClick={() =>
                  useEditor.getState().commit(
                    { adjustments: { ...useEditor.getState().edit.adjustments, ...p.patch } },
                    { kind: 'text', text: `Chân dung: ${p.label}` },
                  )
                }
              >
                <strong>{p.label}</strong>
                <small>{p.desc}</small>
              </button>
            ))}
          </div>
        </section>

        <section className="group">
          <h2 className="group__title">AI Nhận Diện Khuôn Mặt 468 Điểm</h2>
          <div className="lumato-tool-box">
            <p className="panel__note" style={{ marginTop: 0 }}>
              Tự động nhận diện tới 8 khuôn mặt (100% offline): Sáng mắt, Trắng răng, Xóa quầng thâm bọng mắt, Sáng riêng mặt, Môi hồng & Má đào.
            </p>
            <button type="button" className="btn btn--primary" style={{ width: '100%' }} onClick={onOpenFaceAi}>
              Mở AI Làm Đẹp Khuôn Mặt (468 điểm)
            </button>
          </div>
        </section>

        <section className="group">
          <h2 className="group__title">Cọ xử lý cục bộ & Chỉnh vóc dáng</h2>
          <div className="lumato-tool-box" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <p className="panel__note" style={{ margin: 0 }}>
              Xóa mụn, là phẳng áo vest/váy cưới, xóa tóc con bay, kéo dài chân & bóp eo Liquify mượt mà.
            </p>
            <button type="button" className="btn" style={{ width: '100%' }} onClick={onOpenRetouch}>
              Mở Cọ Xóa Mụn, Là Áo & Xóa Tóc Con
            </button>
            <button type="button" className="btn" style={{ width: '100%' }} onClick={onOpenBodyShape}>
              Mở Studio Vóc Dáng & Kéo Dài Chân
            </button>
          </div>
        </section>

        <section className="group">
          <h2 className="group__title">Tinh chỉnh da & ánh khối GPU</h2>
          {ADJUSTMENT_SPECS.filter((spec) => PORTRAIT_KEYS.includes(spec.key)).map((spec) => (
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
        <button className="btn" onClick={resetPortrait} disabled={!touched}>
          <IconReset /> Đặt lại da
        </button>
        <button className="btn btn--primary" onClick={onExport}>
          <IconDownload /> {t.app.export}
        </button>
      </div>
    </aside>
  )
}
