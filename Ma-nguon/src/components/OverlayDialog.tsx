import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { renderToBlob } from '../lib/export'
import {
  DEFAULT_OVERLAY,
  OVERLAY_ITEMS,
  renderOverlay,
  type OverlayOptions,
} from '../lib/overlayEngine'

const PREVIEW_EDGE = 760

export function OverlayDialog({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const [opts, setOpts] = useState<OverlayOptions>(DEFAULT_OVERLAY)
  const [compareOrig, setCompareOrig] = useState(false)
  const [applying, setApplying] = useState(false)
  const srcCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const draggingRef = useRef(false)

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
        renderOverlay(c, previewCanvasRef.current, opts)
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
    renderOverlay(src, out, opts)
  }, [opts, compareOrig])

  const updateOriginFromPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = Math.max(0.02, Math.min(0.98, (e.clientX - rect.left) / Math.max(rect.width, 1)))
    const y = Math.max(0.02, Math.min(0.98, (e.clientY - rect.top) / Math.max(rect.height, 1)))
    setOpts((o) => ({ ...o, originX: x, originY: y }))
  }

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
      renderOverlay(fullSrc, fullOut, opts)

      const blob = await new Promise<Blob>((resolve, reject) => {
        fullOut.toBlob((b) => (b ? resolve(b) : reject(new Error('Không xuất được ảnh hiệu ứng phủ.'))), 'image/png')
      })
      const file = new File([blob], `${image.name}.png`, { type: 'image/png' })
      await useEditor.getState().openFile(file)
      const label = OVERLAY_ITEMS.find((i) => i.id === opts.type)?.name ?? 'Phủ ánh sáng'
      useEditor.getState().commit(
        { adjustments: savedAdjustments, grade: savedGrade },
        { kind: 'text', text: `Hiệu ứng phủ: ${label}` },
      )
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã áp dụng hiệu ứng "${label}" (giữ nguyên bộ màu đang chỉnh).`,
      })
      onClose()
    } finally {
      setApplying(false)
    }
  }

  const supportsDrag =
    opts.type === 'sun_rays' ||
    opts.type === 'light_leak' ||
    opts.type === 'lens_flare' ||
    opts.type === 'fireworks'

  return (
    <div className="backdrop" onClick={() => !applying && onClose()}>
      <div
        className="dialog studio-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Studio Phủ Ánh Nắng & Hiệu Ứng Ngoại Cảnh"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">Studio Phủ Ánh Nắng, Lens Flare, Bokeh & Ngoại Cảnh (100% Độc Lập)</div>
        <div className="dialog__body studio-modal__grid">
          <div className="studio-modal__preview">
            <canvas
              ref={previewCanvasRef}
              className="id-canvas"
              style={{ maxHeight: 420, cursor: supportsDrag ? 'crosshair' : 'default' }}
              onPointerDown={(e) => {
                if (!supportsDrag) return
                e.currentTarget.setPointerCapture(e.pointerId)
                draggingRef.current = true
                updateOriginFromPointer(e)
              }}
              onPointerMove={(e) => {
                if (supportsDrag && draggingRef.current) updateOriginFromPointer(e)
              }}
              onPointerUp={() => {
                draggingRef.current = false
              }}
            />
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              {supportsDrag && (
                <span className="ai-note">Bấm hoặc kéo trực tiếp trên ảnh để dời tâm ánh sáng</span>
              )}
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
              <label className="field__label">1. Chọn hiệu ứng phủ ánh sáng / ngoại cảnh</label>
              <div className="lumato-preset-grid">
                {OVERLAY_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`lumato-preset-card${opts.type === item.id ? ' lumato-preset-card--active' : ''}`}
                    title={item.desc}
                    onClick={() => setOpts((o) => ({ ...o, type: item.id }))}
                  >
                    <strong>{item.name}</strong>
                    <small>{item.desc}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="ai-row">
              <label className="field__label">
                Cường độ hiệu ứng: <b>{opts.intensity}%</b>
              </label>
              <input type="range" min={0} max={100} value={opts.intensity} onChange={(e) => setOpts((o) => ({ ...o, intensity: Number(e.target.value) }))} />

              <label className="field__label">
                Kích thước / Độ tỏa: <b>{opts.scale}%</b>
              </label>
              <input type="range" min={50} max={180} value={opts.scale} onChange={(e) => setOpts((o) => ({ ...o, scale: Number(e.target.value) }))} />

              <label className="field__label">
                Sắc ánh sáng (Trong mát ↔ Vàng ấm): <b>{opts.warmth}</b>
              </label>
              <input type="range" min={-50} max={50} value={opts.warmth} onChange={(e) => setOpts((o) => ({ ...o, warmth: Number(e.target.value) }))} />

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setOpts((o) => ({ ...o, seed: ((o.seed + 7) % 97) + 1 }))}
                >
                  Đổi bố cục hạt / tia khác (#{opts.seed})
                </button>
              </div>
            </div>

            <div className="ai-footer">
              <div style={{ flex: 1 }} />
              <button className="btn" disabled={applying} onClick={onClose}>
                Đóng
              </button>
              <button className="btn btn--primary" disabled={applying} onClick={() => void applyToImage()}>
                {applying ? 'Đang áp dụng…' : 'Áp dụng vào ảnh'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
