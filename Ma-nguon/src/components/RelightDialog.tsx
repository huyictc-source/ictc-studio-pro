import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { renderToBlob } from '../lib/export'
import { DEFAULT_RELIGHT, renderRelight3D, type RelightOptions } from '../lib/relightEngine'

const PREVIEW_EDGE = 760

const RELIGHT_PRESETS: { id: string; name: string; desc: string; patch: Partial<RelightOptions> }[] = [
  {
    id: 'rescue_backlit',
    name: 'Cứu ngược sáng 3D',
    desc: 'Nâng sáng chủ thể gần, dìm hậu cảnh chói phía sau',
    patch: { nearBrightness: 42, farBrightness: -26, depthSplit: 48, nearWarmth: 10, farWarmth: -8, atmosphereMist: 8 },
  },
  {
    id: 'dalat_mist',
    name: 'Sương sớm 3D',
    desc: 'Phủ lớp sương mù thể tích ôm quanh chủ thể & rừng núi',
    patch: { nearBrightness: 16, farBrightness: -8, depthSplit: 46, nearWarmth: 4, farWarmth: -12, atmosphereMist: 58, mistWarmth: -24 },
  },
  {
    id: 'golden_haze',
    name: 'Nắng chiều thể tích',
    desc: 'Ánh nắng chiều vàng mật lan tỏa chiều sâu hậu cảnh',
    patch: { nearBrightness: 22, farBrightness: -12, depthSplit: 50, nearWarmth: 16, farWarmth: 24, atmosphereMist: 44, mistWarmth: 42 },
  },
  {
    id: 'studio_pop',
    name: 'Nổi khối tối nền',
    desc: 'Tạo chiều sâu sân khấu: chủ thể sáng rực, nền trầm sâu',
    patch: { nearBrightness: 30, farBrightness: -44, depthSplit: 45, nearWarmth: 6, farWarmth: -14, atmosphereMist: 0 },
  },
]

export function RelightDialog({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const [opts, setOpts] = useState<RelightOptions>(DEFAULT_RELIGHT)
  const [compareOrig, setCompareOrig] = useState(false)
  const [applying, setApplying] = useState(false)
  const srcCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (!image) return
    let cancelled = false
    void (async () => {
      const blob = await renderToBlob(image.bitmap, useEditor.getState().edit, {
        format: 'image/png',
        quality: 1,
        maxEdge: PREVIEW_EDGE,
        colorSpace: 'srgb',
      })
      const bmp = await createImageBitmap(blob)
      if (cancelled) {
        bmp.close()
        return
      }
      const c = document.createElement('canvas')
      c.width = bmp.width
      c.height = bmp.height
      c.getContext('2d')!.drawImage(bmp, 0, 0)
      bmp.close()
      srcCanvasRef.current = c
      if (previewCanvasRef.current) {
        renderRelight3D(c, previewCanvasRef.current, opts)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [image])

  useEffect(() => {
    const src = srcCanvasRef.current
    const out = previewCanvasRef.current
    if (!src || !out) return
    if (compareOrig) {
      out.width = src.width
      out.height = src.height
      out.getContext('2d')!.drawImage(src, 0, 0)
      return
    }
    renderRelight3D(src, out, opts)
  }, [opts, compareOrig])

  const applyToImage = async () => {
    if (!image || applying) return
    setApplying(true)
    const state = useEditor.getState()
    const savedAdjustments = structuredClone(state.edit.adjustments)
    const savedGrade = structuredClone(state.edit.grade)
    try {
      const fullSrc = document.createElement('canvas')
      fullSrc.width = image.bitmap.width
      fullSrc.height = image.bitmap.height
      fullSrc.getContext('2d')!.drawImage(image.bitmap, 0, 0)

      const fullOut = document.createElement('canvas')
      renderRelight3D(fullSrc, fullOut, { ...opts, showDepthMap: false })

      const blob = await new Promise<Blob>((resolve, reject) => {
        fullOut.toBlob((b) => (b ? resolve(b) : reject(new Error('Không xuất được ảnh Đèn 3D.'))), 'image/png')
      })
      const file = new File([blob], `${image.name}.png`, { type: 'image/png' })
      await useEditor.getState().openFile(file)
      useEditor.getState().commit(
        { adjustments: savedAdjustments, grade: savedGrade },
        { kind: 'text', text: 'Đèn 3D Relight & Sương mù 3D' },
      )
      useEditor.getState().notify({
        kind: 'info',
        message: 'Đã áp dụng Đèn 3D Relight & Sương mù 3D (giữ nguyên bộ màu đang chỉnh).',
      })
      onClose()
    } finally {
      setApplying(false)
    }
  }

  return (
    <div className="backdrop" onClick={() => !applying && onClose()}>
      <div
        className="dialog studio-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Đèn 3D Relight AI & Sương Mù 3D"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">Đèn 3D (Relight AI) & Sương Mù Thể Tích 3D (Atmosphere AI)</div>
        <div className="dialog__body studio-modal__grid">
          <div className="studio-modal__preview">
            <canvas ref={previewCanvasRef} className="id-canvas" style={{ maxHeight: 420 }} />
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <label className="ai-check">
                <input
                  type="checkbox"
                  checked={opts.showDepthMap}
                  onChange={(e) => setOpts((o) => ({ ...o, showDepthMap: e.target.checked }))}
                />
                <span>Xem bản đồ độ sâu 3D</span>
              </label>
              <button
                type="button"
                className={`btn${compareOrig ? ' btn--active' : ''}`}
                onPointerDown={() => setCompareOrig(true)}
                onPointerUp={() => setCompareOrig(false)}
                onPointerLeave={() => setCompareOrig(false)}
              >
                Giữ xem gốc
              </button>
            </div>
          </div>

          <div className="studio-modal__controls">
            <div className="ai-row">
              <label className="field__label">1. Kiểu ánh sáng 3D nhanh</label>
              <div className="lumato-preset-grid">
                {RELIGHT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="lumato-preset-card"
                    title={p.desc}
                    onClick={() => setOpts((o) => ({ ...o, ...p.patch }))}
                  >
                    <strong>{p.name}</strong>
                    <small>{p.desc}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="ai-row">
              <label className="field__label">
                Độ sáng Gần (Chủ thể): <b>{opts.nearBrightness > 0 ? `+${opts.nearBrightness}` : opts.nearBrightness}</b>
              </label>
              <input type="range" min={-50} max={100} value={opts.nearBrightness} onChange={(e) => setOpts((o) => ({ ...o, nearBrightness: Number(e.target.value) }))} />

              <label className="field__label">
                Độ sáng Xa (Hậu cảnh): <b>{opts.farBrightness > 0 ? `+${opts.farBrightness}` : opts.farBrightness}</b>
              </label>
              <input type="range" min={-80} max={50} value={opts.farBrightness} onChange={(e) => setOpts((o) => ({ ...o, farBrightness: Number(e.target.value) }))} />

              <label className="field__label">
                Điểm chuyển độ sâu: <b>{opts.depthSplit}%</b>
              </label>
              <input type="range" min={15} max={85} value={opts.depthSplit} onChange={(e) => setOpts((o) => ({ ...o, depthSplit: Number(e.target.value) }))} />

              <label className="field__label">
                Ấm / Lạnh Chủ thể: <b>{opts.nearWarmth}</b> · Hậu cảnh: <b>{opts.farWarmth}</b>
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input type="range" min={-50} max={50} style={{ flex: 1 }} value={opts.nearWarmth} onChange={(e) => setOpts((o) => ({ ...o, nearWarmth: Number(e.target.value) }))} />
                <input type="range" min={-50} max={50} style={{ flex: 1 }} value={opts.farWarmth} onChange={(e) => setOpts((o) => ({ ...o, farWarmth: Number(e.target.value) }))} />
              </div>

              <label className="field__label">
                Sương mù thể tích 3D (Atmosphere AI): <b>{opts.atmosphereMist}%</b>
              </label>
              <input type="range" min={0} max={100} value={opts.atmosphereMist} onChange={(e) => setOpts((o) => ({ ...o, atmosphereMist: Number(e.target.value) }))} />

              <label className="field__label">
                Sắc sương (Sớm lạnh ↔ Nắng chiều vàng): <b>{opts.mistWarmth}</b>
              </label>
              <input type="range" min={-50} max={50} value={opts.mistWarmth} onChange={(e) => setOpts((o) => ({ ...o, mistWarmth: Number(e.target.value) }))} />
            </div>

            <div className="ai-footer">
              <div style={{ flex: 1 }} />
              <button className="btn" disabled={applying} onClick={onClose}>
                Đóng
              </button>
              <button className="btn btn--primary" disabled={applying} onClick={() => void applyToImage()}>
                {applying ? 'Đang áp dụng…' : 'Áp dụng Đèn 3D'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
