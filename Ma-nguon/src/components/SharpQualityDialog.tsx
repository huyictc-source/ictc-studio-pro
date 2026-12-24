import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { renderToBlob } from '../lib/export'
import {
  DEFAULT_SHARP_QUALITY,
  SHARP_PRESETS,
  renderDeepSharpen,
  type SharpQualityOptions,
} from '../lib/deepSharpen'
import { IconCheck, IconClose, IconSparkles } from './icons'

const PREVIEW_MAX_EDGE = 820

export function SharpQualityDialog({
  onClose,
  onOpenVulkanAi,
}: {
  onClose: () => void
  onOpenVulkanAi: () => void
}) {
  const image = useEditor((s) => s.image)
  const [opts, setOpts] = useState<SharpQualityOptions>(DEFAULT_SHARP_QUALITY)
  const [activePreset, setActivePreset] = useState('balanced_pro')
  const [compareOrig, setCompareOrig] = useState(false)
  const [zoom2x, setZoom2x] = useState(false)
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
        maxEdge: PREVIEW_MAX_EDGE,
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
        renderDeepSharpen(c, previewCanvasRef.current, opts, false)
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
    renderDeepSharpen(src, out, opts, false)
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
      renderDeepSharpen(fullSrc, fullOut, opts, true)

      const blob = await new Promise<Blob>((resolve, reject) => {
        fullOut.toBlob((b) => (b ? resolve(b) : reject(new Error('Không xuất được ảnh tăng nét.'))), 'image/png')
      })
      const file = new File([blob], `${image.name}.png`, { type: 'image/png' })
      await useEditor.getState().openFile(file)
      useEditor.getState().commit(
        { adjustments: savedAdjustments, grade: savedGrade },
        {
          kind: 'text',
          text: opts.upscale2x
            ? `Tăng nét chuyên sâu + HD 2× (${fullOut.width}×${fullOut.height})`
            : 'Tăng nét chuyên sâu & Chất lượng',
        },
      )
      useEditor.getState().notify({
        kind: 'info',
        message: opts.upscale2x
          ? `Đã tăng độ nét chuyên sâu & nâng cấp HD 2× lên ${fullOut.width}×${fullOut.height} px!`
          : 'Đã áp dụng Tăng độ nét chuyên sâu & làm sạch chất lượng ảnh (chống viền sáng, giữ màu đang chỉnh).',
      })
      onClose()
    } finally {
      setApplying(false)
    }
  }

  return (
    <div className="backdrop" onClick={() => !applying && onClose()}>
      <div
        className="dialog studio-modal ai-scan-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Tăng Độ Nét Chuyên Sâu & Chất Lượng Ảnh"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <IconSparkles size={16} /> Tăng Độ Nét Chuyên Sâu & Nâng Cao Chất Lượng Ảnh (100% Cục Bộ)
          </span>
          <button
            type="button"
            className="btn btn--icon"
            disabled={applying}
            onClick={onClose}
            aria-label="Đóng"
          >
            <IconClose />
          </button>
        </div>

        <div className="dialog__body studio-modal__grid" style={{ gridTemplateColumns: '1.15fr 1fr' }}>
          <div className="studio-modal__preview">
            <div style={{ width: '100%', maxHeight: 430, overflow: 'auto', borderRadius: 6 }}>
              <canvas
                ref={previewCanvasRef}
                className="id-canvas"
                style={{
                  maxHeight: zoom2x ? 'none' : 430,
                  width: zoom2x ? '180%' : '100%',
                  display: 'block',
                }}
              />
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className={`btn${compareOrig ? ' btn--active' : ''}`}
                onPointerDown={() => setCompareOrig(true)}
                onPointerUp={() => setCompareOrig(false)}
                onPointerLeave={() => setCompareOrig(false)}
              >
                Giữ xem ảnh gốc
              </button>
              <button
                type="button"
                className={`btn${zoom2x ? ' btn--active' : ''}`}
                onClick={() => setZoom2x((v) => !v)}
              >
                {zoom2x ? 'Thu gọn vừa khung' : 'Soi nét 180%'}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  onClose()
                  onOpenVulkanAi()
                }}
                title="Mở bộ Phóng lớn AI Vulkan Real-ESRGAN 2× / 4×"
              >
                Mở Phóng lớn AI 4× (Vulkan)
              </button>
            </div>
          </div>

          <div className="studio-modal__controls">
            <div className="ai-row">
              <label className="field__label">1. Chọn nhanh chế độ tăng nét & chất lượng</label>
              <div className="lumato-preset-grid">
                {SHARP_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`lumato-preset-card${activePreset === p.id ? ' lumato-preset-card--active' : ''}`}
                    title={p.desc}
                    onClick={() => {
                      setActivePreset(p.id)
                      setOpts((o) => ({ ...o, ...p.patch }))
                    }}
                  >
                    <strong>{p.name}</strong>
                    <small>{p.desc}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="ai-row">
              <label className="field__label">
                Khử mờ & Tăng nét đa tầng (Deblur): <b>{opts.deblurStrength}%</b>
              </label>
              <input type="range" min={0} max={100} value={opts.deblurStrength} onChange={(e) => setOpts((o) => ({ ...o, deblurStrength: Number(e.target.value) }))} />

              <label className="field__label">
                Vi chi tiết mắt / tóc / vải (Micro-Detail): <b>{opts.microDetail}%</b>
              </label>
              <input type="range" min={0} max={100} value={opts.microDetail} onChange={(e) => setOpts((o) => ({ ...o, microDetail: Number(e.target.value) }))} />

              <label className="field__label">
                Khử nhiễu & Làm sạch vỡ hạt JPEG: <b>{opts.cleanNoise}%</b>
              </label>
              <input type="range" min={0} max={100} value={opts.cleanNoise} onChange={(e) => setOpts((o) => ({ ...o, cleanNoise: Number(e.target.value) }))} />

              <label className="field__label">
                Độ trong quang học & Nổi khối: <b>{opts.clarityBoost}%</b> · Chống viền trắng (Halo): <b>{opts.haloGuard}%</b>
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input type="range" min={0} max={100} value={opts.clarityBoost} onChange={(e) => setOpts((o) => ({ ...o, clarityBoost: Number(e.target.value) }))} />
                <input type="range" min={0} max={100} value={opts.haloGuard} onChange={(e) => setOpts((o) => ({ ...o, haloGuard: Number(e.target.value) }))} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                <label className="ai-check">
                  <input
                    type="checkbox"
                    checked={opts.protectSkin}
                    onChange={(e) => setOpts((o) => ({ ...o, protectSkin: e.target.checked }))}
                  />
                  <span>Tự bảo vệ vùng da mặt (chỉ làm nét mắt, tóc, trang phục & nền)</span>
                </label>
                <label className="ai-check">
                  <input
                    type="checkbox"
                    checked={opts.upscale2x}
                    onChange={(e) => setOpts((o) => ({ ...o, upscale2x: e.target.checked }))}
                  />
                  <span>
                    Nâng độ phân giải HD 2× ({image ? `${Math.min(4096, image.bitmap.width * 2)}×${Math.min(4096, image.bitmap.height * 2)} px` : '2×'})
                  </span>
                </label>
              </div>
            </div>

            <div className="ai-footer">
              <div style={{ flex: 1 }} />
              <button className="btn" disabled={applying} onClick={onClose}>
                Đóng
              </button>
              <button className="btn btn--primary" disabled={applying} onClick={() => void applyToImage()}>
                <IconCheck size={14} /> {applying ? 'Đang xử lý…' : 'Áp dụng tăng nét'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
