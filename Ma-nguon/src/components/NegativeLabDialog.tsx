import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import {
  DEFAULT_NEGATIVE_LAB,
  autoDetectFilmBase,
  renderNegativeInversion,
  type FilmProfile,
  type NegativeLabOptions,
} from '../lib/negativeLab'
import { IconClose } from './icons'

const PREVIEW_EDGE = 760

const FILM_PROFILES: { id: FilmProfile; name: string; desc: string }[] = [
  { id: 'frontier', name: 'Fuji Frontier (C-41)', desc: 'Màu phim ấm mượt, da hồng hào kiểu máy tráng Frontier' },
  { id: 'noritsu', name: 'Noritsu Lab (C-41)', desc: 'Trung tính sắc nét, xanh trong trẻo kiểu máy tráng Noritsu' },
  { id: 'cinestill', name: 'CineStill 800T', desc: 'Cân màu phim điện ảnh đêm, vùng tối mát sâu' },
  { id: 'bw_ilford', name: 'Ilford HP5 (Đen Trắng)', desc: 'Đảo phim âm bản đen trắng giàu sắc độ xám' },
]

export function NegativeLabDialog({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const [opts, setOpts] = useState<NegativeLabOptions>(DEFAULT_NEGATIVE_LAB)
  const [compareOrig, setCompareOrig] = useState(false)
  const [applying, setApplying] = useState(false)
  const srcCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (!image) return
    const scale = Math.min(1, PREVIEW_EDGE / Math.max(image.bitmap.width, image.bitmap.height, 1))
    const w = Math.max(1, Math.round(image.bitmap.width * scale))
    const h = Math.max(1, Math.round(image.bitmap.height * scale))
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    c.getContext('2d')!.drawImage(image.bitmap, 0, 0, w, h)
    srcCanvasRef.current = c
    const detectedBase = autoDetectFilmBase(c)
    setOpts((prev) => ({ ...prev, baseRgb: detectedBase }))
    return () => {
      c.width = 0
      c.height = 0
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
    renderNegativeInversion(src, out, opts)
  }, [opts, compareOrig])

  const sampleBorderClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const src = srcCanvasRef.current
    const canvas = previewCanvasRef.current
    if (!src || !canvas) return
    const rect = canvas.getBoundingClientRect()
    const x = Math.max(0, Math.min(src.width - 1, Math.round(((e.clientX - rect.left) / rect.width) * src.width)))
    const y = Math.max(0, Math.min(src.height - 1, Math.round(((e.clientY - rect.top) / rect.height) * src.height)))
    const px = src.getContext('2d', { willReadFrequently: true })!.getImageData(x, y, 1, 1).data
    setOpts((prev) => ({ ...prev, baseRgb: [px[0], px[1], px[2]] }))
  }

  const applyInversion = async () => {
    if (!image || applying) return
    setApplying(true)
    try {
      const fullSrc = document.createElement('canvas')
      fullSrc.width = image.bitmap.width
      fullSrc.height = image.bitmap.height
      fullSrc.getContext('2d')!.drawImage(image.bitmap, 0, 0)
      const fullOut = document.createElement('canvas')
      renderNegativeInversion(fullSrc, fullOut, opts)
      const blob = await new Promise<Blob>((resolve, reject) => {
        fullOut.toBlob((b) => (b ? resolve(b) : reject(new Error('Không xuất được ảnh đảo phim.'))), 'image/png')
      })
      fullSrc.width = 0
      fullSrc.height = 0
      fullOut.width = 0
      fullOut.height = 0
      const file = new File([blob], `${image.name}-Positive.png`, { type: 'image/png' })
      await useEditor.getState().openFile(file)
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã tráng & đảo màu phim âm bản thành công (${FILM_PROFILES.find((p) => p.id === opts.profile)?.name}).`,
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
        aria-label="Negative Film Lab — Đảo Màu Phim Âm Bản"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">
          <span>Negative Film Lab — Tráng & Đảo Màu Phim Âm Bản 35mm / 120mm</span>
          <button type="button" className="btn btn--icon" disabled={applying} onClick={onClose} aria-label="Đóng">
            <IconClose />
          </button>
        </div>

        <div className="dialog__body studio-modal__grid">
          <div className="studio-modal__preview">
            <canvas
              ref={previewCanvasRef}
              className="id-canvas"
              style={{ maxHeight: 430, cursor: 'crosshair' }}
              title="Bấm vào viền phim âm bản (vùng cam trống) để lấy mẫu nền phim"
              onClick={sampleBorderClick}
            />
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn${compareOrig ? ' btn--active' : ''}`}
                onPointerDown={() => setCompareOrig(true)}
                onPointerUp={() => setCompareOrig(false)}
                onPointerLeave={() => setCompareOrig(false)}
              >
                Giữ xem phim âm bản gốc
              </button>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Mẫu viền phim:{' '}
                <span
                  style={{
                    display: 'inline-block',
                    width: 12,
                    height: 12,
                    borderRadius: 3,
                    verticalAlign: 'middle',
                    background: `rgb(${opts.baseRgb.join(',')})`,
                    border: '1px solid rgba(255,255,255,0.3)',
                  }}
                />{' '}
                RGB({opts.baseRgb.join(', ')})
              </span>
            </div>
          </div>

          <div className="studio-modal__controls">
            <div className="ai-row">
              <label className="field__label">Máy tráng phim (Lab Color Profile):</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {FILM_PROFILES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`lumato-preset-card${opts.profile === p.id ? ' lumato-preset-card--active' : ''}`}
                    onClick={() => setOpts((o) => ({ ...o, profile: p.id }))}
                  >
                    <strong>{p.name}</strong>
                    <small>{p.desc}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="ai-row">
              <label className="field__label">Độ sáng mật độ phim: <b>{opts.density.toFixed(2)}</b></label>
              <input type="range" min="-1" max="1" step="0.05" value={opts.density} onChange={(e) => setOpts((o) => ({ ...o, density: +e.target.value }))} />
            </div>
            <div className="ai-row">
              <label className="field__label">Tương phản giấy ảnh: <b>{opts.contrast}</b></label>
              <input type="range" min="-50" max="50" step="1" value={opts.contrast} onChange={(e) => setOpts((o) => ({ ...o, contrast: +e.target.value }))} />
            </div>
            <div className="ai-row">
              <label className="field__label">Cân ấm / lạnh (Warmth): <b>{opts.warmth}</b></label>
              <input type="range" min="-50" max="50" step="1" value={opts.warmth} onChange={(e) => setOpts((o) => ({ ...o, warmth: +e.target.value }))} />
            </div>
            <div className="ai-row">
              <label className="field__label">Cân sắc độ (Tint): <b>{opts.tint}</b></label>
              <input type="range" min="-50" max="50" step="1" value={opts.tint} onChange={(e) => setOpts((o) => ({ ...o, tint: +e.target.value }))} />
            </div>
            <div className="ai-row">
              <label className="field__label">Cuộn vùng sáng mềm: <b>{opts.softHighlights}%</b></label>
              <input type="range" min="0" max="100" step="1" value={opts.softHighlights} onChange={(e) => setOpts((o) => ({ ...o, softHighlights: +e.target.value }))} />
            </div>

            <div className="ai-footer">
              <div style={{ flex: 1 }} />
              <button className="btn" disabled={applying} onClick={onClose}>Đóng</button>
              <button className="btn btn--primary" disabled={applying} onClick={() => void applyInversion()}>
                {applying ? 'Đang tráng phim…' : 'Áp dụng ảnh dương bản'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
