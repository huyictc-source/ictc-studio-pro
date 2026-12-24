import { useEffect, useRef, useState } from 'react'
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { useEditor } from '../state/editorStore'
import { renderToBlob } from '../lib/export'
import {
  DEFAULT_FACE_BEAUTY,
  detectFaces,
  renderFaceBeauty,
  type FaceBeautyOptions,
} from '../lib/faceAi'

const PREVIEW_EDGE = 760

const AI_BEAUTY_PRESETS: {
  id: string
  name: string
  desc: string
  patch: Partial<FaceBeautyOptions>
}[] = [
  {
    id: 'natural_glow',
    name: 'Tự nhiên Rạng Rỡ',
    desc: 'Tự xóa mụn, mờ rãnh cười/quầng thâm, sáng mắt ánh sao & trắng răng',
    patch: { faceRelight: 26, autoHeal: 48, wrinkleSoften: 34, darkCircles: 45, eyeBrighten: 38, eyeCleanCatchlight: 45, teethWhiten: 42, lipTint: 16, cheekBlush: 12 },
  },
  {
    id: 'bridal_glam',
    name: 'Cô Dâu / Studio',
    desc: 'Xóa mụn, mịn rãnh cười, mắt long lanh, môi bóng hồng & phồng chân tóc',
    patch: { faceRelight: 38, autoHeal: 62, wrinkleSoften: 46, darkCircles: 62, eyeBrighten: 52, eyeCleanCatchlight: 64, teethWhiten: 58, lipTint: 34, lipColor: 'rose', lipGloss: 32, eyebrowFill: 26, eyeshadow: 24, cheekBlush: 28, hairGloss: 30, hairVolume: 26 },
  },
  {
    id: 'id_fresh',
    name: 'Ảnh Thẻ Tươi Tỉnh',
    desc: 'Xóa mụn, xóa quầng thâm, khử lóa kính & sáng mắt tự nhiên',
    patch: { faceRelight: 32, autoHeal: 52, wrinkleSoften: 28, darkCircles: 65, eyeBrighten: 44, eyeCleanCatchlight: 40, glassesGlare: 40, teethWhiten: 28, lipTint: 8, cheekBlush: 0 },
  },
  {
    id: 'reset',
    name: 'Đặt lại 0',
    desc: 'Đưa toàn bộ thanh AI về mặc định',
    patch: { faceRelight: 0, autoHeal: 0, wrinkleSoften: 0, darkCircles: 0, eyeBrighten: 0, eyeCleanCatchlight: 0, glassesGlare: 0, teethWhiten: 0, lipTint: 0, lipGloss: 0, eyebrowFill: 0, eyeshadow: 0, cheekBlush: 0, hairGloss: 0, hairVolume: 0, hairTint: 'none', slimJaw: 0, slimNose: 0, eyeEnlarge: 0, smileLift: 0 },
  },
]

export function FaceAiDialog({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const [opts, setOpts] = useState<FaceBeautyOptions>({
    ...DEFAULT_FACE_BEAUTY,
    faceRelight: 26,
    darkCircles: 45,
    eyeBrighten: 38,
    teethWhiten: 40,
  })
  const [faces, setFaces] = useState<NormalizedLandmark[][]>([])
  const [detecting, setDetecting] = useState(true)
  const [detectError, setDetectError] = useState<string | null>(null)
  const [compareOrig, setCompareOrig] = useState(false)
  const [applying, setApplying] = useState(false)

  const srcCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (!image) return
    let cancelled = false
    setDetecting(true)
    setDetectError(null)

    void (async () => {
      try {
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

        const detected = await detectFaces(c)
        if (cancelled) return
        setFaces(detected)
        if (detected.length === 0) {
          setDetectError('Không phát hiện khuôn mặt rõ ràng trong ảnh này.')
        }
      } catch (err) {
        if (!cancelled) {
          setDetectError(err instanceof Error ? err.message : 'Không khởi tạo được AI nhận diện khuôn mặt.')
        }
      } finally {
        if (!cancelled) setDetecting(false)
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
    if (compareOrig || faces.length === 0) {
      out.width = src.width
      out.height = src.height
      out.getContext('2d')!.drawImage(src, 0, 0)
      return
    }
    renderFaceBeauty(src, out, faces, opts)
  }, [faces, opts, compareOrig])

  const applyToImage = async () => {
    if (!image || faces.length === 0 || applying) return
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
      // Reuse the exact normalized 0..1 landmarks scaled cleanly onto the full-resolution bitmap
      renderFaceBeauty(fullSrc, fullOut, faces, { ...opts, showMesh: false })

      const blob = await new Promise<Blob>((resolve, reject) => {
        fullOut.toBlob((b) => (b ? resolve(b) : reject(new Error('Không xuất được ảnh AI.'))), 'image/png')
      })
      const file = new File([blob], `${image.name}.png`, { type: 'image/png' })
      await useEditor.getState().openFile(file)
      useEditor.getState().commit(
        { adjustments: savedAdjustments, grade: savedGrade },
        { kind: 'text', text: `AI Làm đẹp 468 điểm (${faces.length} khuôn mặt)` },
      )
      void window.sacDesktop?.trackEvent('ai_face', { faces: faces.length })
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã áp dụng AI Làm đẹp cho ${faces.length} khuôn mặt (giữ nguyên công thức màu đang chỉnh).`,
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
        aria-label="AI Làm Đẹp Khuôn Mặt 468 Điểm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">
          AI Làm Đẹp Khuôn Mặt 468 Điểm (100% Offline · MediaPipe Neural Engine)
        </div>
        <div className="dialog__body studio-modal__grid">
          <div className="studio-modal__preview">
            <canvas ref={previewCanvasRef} className="id-canvas" style={{ maxHeight: 430 }} />
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <span className="version-badge">
                {detecting
                  ? 'Đang quét AI 468 điểm…'
                  : faces.length > 0
                    ? `✓ Phát hiện ${faces.length} khuôn mặt`
                    : 'Chưa thấy khuôn mặt'}
              </span>
              <label className="ai-check">
                <input
                  type="checkbox"
                  checked={opts.showMesh}
                  disabled={faces.length === 0}
                  onChange={(e) => setOpts((o) => ({ ...o, showMesh: e.target.checked }))}
                />
                <span>Hiện lưới AI</span>
              </label>
              <button
                type="button"
                className={`btn${compareOrig ? ' btn--active' : ''}`}
                disabled={faces.length === 0}
                onPointerDown={() => setCompareOrig(true)}
                onPointerUp={() => setCompareOrig(false)}
                onPointerLeave={() => setCompareOrig(false)}
              >
                Giữ xem gốc
              </button>
            </div>
            {detectError && <p className="ai-error" style={{ width: '100%' }}>{detectError}</p>}
          </div>

          <div className="studio-modal__controls">
            <div className="ai-row">
              <label className="field__label">1. Chọn nhanh kiểu làm đẹp AI</label>
              <div className="lumato-preset-grid">
                {AI_BEAUTY_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="lumato-preset-card"
                    disabled={faces.length === 0}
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
                Sáng riêng khuôn mặt (Face Relight): <b>{opts.faceRelight}%</b>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                disabled={faces.length === 0}
                value={opts.faceRelight}
                onChange={(e) => setOpts((o) => ({ ...o, faceRelight: Number(e.target.value) }))}
              />

              <label className="field__label">
                AI Xóa mụn tự động: <b>{opts.autoHeal}%</b> · Xóa rãnh cười/nếp nhăn: <b>{opts.wrinkleSoften}%</b>
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input type="range" min={0} max={100} disabled={faces.length === 0} value={opts.autoHeal} onChange={(e) => setOpts((o) => ({ ...o, autoHeal: Number(e.target.value) }))} />
                <input type="range" min={0} max={100} disabled={faces.length === 0} value={opts.wrinkleSoften} onChange={(e) => setOpts((o) => ({ ...o, wrinkleSoften: Number(e.target.value) }))} />
              </div>

              <label className="field__label">
                Xóa quầng thâm & bọng mắt: <b>{opts.darkCircles}%</b>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                disabled={faces.length === 0}
                value={opts.darkCircles}
                onChange={(e) => setOpts((o) => ({ ...o, darkCircles: Number(e.target.value) }))}
              />

              <label className="field__label">
                Sáng mắt: <b>{opts.eyeBrighten}%</b> · Khử tia đỏ & Ánh sao mắt: <b>{opts.eyeCleanCatchlight}%</b>
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input type="range" min={0} max={100} disabled={faces.length === 0} value={opts.eyeBrighten} onChange={(e) => setOpts((o) => ({ ...o, eyeBrighten: Number(e.target.value) }))} />
                <input type="range" min={0} max={100} disabled={faces.length === 0} value={opts.eyeCleanCatchlight} onChange={(e) => setOpts((o) => ({ ...o, eyeCleanCatchlight: Number(e.target.value) }))} />
              </div>

              <label className="field__label">
                Khử lóa kính mắt (Glare Remover): <b>{opts.glassesGlare}%</b>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                disabled={faces.length === 0}
                value={opts.glassesGlare}
                onChange={(e) => setOpts((o) => ({ ...o, glassesGlare: Number(e.target.value) }))}
              />

              <label className="field__label">
                Thon hàm: <b>{opts.slimJaw}%</b> · Thon mũi: <b>{opts.slimNose}%</b> · Mở mắt: <b>{opts.eyeEnlarge}%</b> · Nâng cười: <b>{opts.smileLift}%</b>
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 6 }}>
                <input type="range" min={0} max={100} disabled={faces.length === 0} value={opts.slimJaw} onChange={(e) => setOpts((o) => ({ ...o, slimJaw: Number(e.target.value) }))} />
                <input type="range" min={0} max={100} disabled={faces.length === 0} value={opts.slimNose} onChange={(e) => setOpts((o) => ({ ...o, slimNose: Number(e.target.value) }))} />
                <input type="range" min={0} max={100} disabled={faces.length === 0} value={opts.eyeEnlarge} onChange={(e) => setOpts((o) => ({ ...o, eyeEnlarge: Number(e.target.value) }))} />
                <input type="range" min={0} max={100} disabled={faces.length === 0} value={opts.smileLift} onChange={(e) => setOpts((o) => ({ ...o, smileLift: Number(e.target.value) }))} />
              </div>

              <label className="field__label">
                Trắng răng tự nhiên: <b>{opts.teethWhiten}%</b>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                disabled={faces.length === 0}
                value={opts.teethWhiten}
                onChange={(e) => setOpts((o) => ({ ...o, teethWhiten: Number(e.target.value) }))}
              />

              <label className="field__label">
                Môi hồng tự nhiên: <b>{opts.lipTint}%</b>
              </label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="range"
                  min={0}
                  max={100}
                  style={{ flex: 1 }}
                  disabled={faces.length === 0}
                  value={opts.lipTint}
                  onChange={(e) => setOpts((o) => ({ ...o, lipTint: Number(e.target.value) }))}
                />
                <select
                  className="input"
                  style={{ width: 92, fontSize: 11, padding: '3px 6px' }}
                  disabled={faces.length === 0}
                  value={opts.lipColor}
                  onChange={(e) =>
                    setOpts((o) => ({ ...o, lipColor: e.target.value as FaceBeautyOptions['lipColor'] }))
                  }
                >
                  <option value="rose">Hồng đất</option>
                  <option value="coral">Cam đào</option>
                  <option value="berry">Đỏ mọng</option>
                </select>
              </div>

              <label className="field__label">
                Má hồng nhẹ Studio: <b>{opts.cheekBlush}%</b>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                disabled={faces.length === 0}
                value={opts.cheekBlush}
                onChange={(e) => setOpts((o) => ({ ...o, cheekBlush: Number(e.target.value) }))}
              />

              <label className="field__label">
                Makeup Pro — Đậm mày: <b>{opts.eyebrowFill}%</b> · Phấn mắt: <b>{opts.eyeshadow}%</b> · Bóng môi: <b>{opts.lipGloss}%</b>
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                <input type="range" min={0} max={100} disabled={faces.length === 0} value={opts.eyebrowFill} onChange={(e) => setOpts((o) => ({ ...o, eyebrowFill: Number(e.target.value) }))} />
                <input type="range" min={0} max={100} disabled={faces.length === 0} value={opts.eyeshadow} onChange={(e) => setOpts((o) => ({ ...o, eyeshadow: Number(e.target.value) }))} />
                <input type="range" min={0} max={100} disabled={faces.length === 0} value={opts.lipGloss} onChange={(e) => setOpts((o) => ({ ...o, lipGloss: Number(e.target.value) }))} />
              </div>

              <label className="field__label">
                Bóng tóc: <b>{opts.hairGloss}%</b> · Phồng chân tóc: <b>{opts.hairVolume}%</b> & Nhuộm nhẹ
              </label>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  type="range"
                  min={0}
                  max={100}
                  style={{ flex: 1 }}
                  disabled={faces.length === 0}
                  value={opts.hairGloss}
                  onChange={(e) => setOpts((o) => ({ ...o, hairGloss: Number(e.target.value) }))}
                />
                <input
                  type="range"
                  min={0}
                  max={100}
                  style={{ flex: 1 }}
                  disabled={faces.length === 0}
                  value={opts.hairVolume}
                  onChange={(e) => setOpts((o) => ({ ...o, hairVolume: Number(e.target.value) }))}
                />
                <select
                  className="input"
                  style={{ width: 108, fontSize: 11, padding: '3px 6px' }}
                  disabled={faces.length === 0}
                  value={opts.hairTint}
                  onChange={(e) =>
                    setOpts((o) => ({ ...o, hairTint: e.target.value as FaceBeautyOptions['hairTint'] }))
                  }
                >
                  <option value="none">Giữ màu gốc</option>
                  <option value="espresso">Nâu đen</option>
                  <option value="chestnut">Nâu hạt dẻ</option>
                  <option value="ash_brown">Nâu khói</option>
                  <option value="burgundy">Đỏ rượu vang</option>
                </select>
              </div>
            </div>

            <div className="ai-footer">
              <div style={{ flex: 1 }} />
              <button className="btn" disabled={applying} onClick={onClose}>
                Đóng
              </button>
              <button
                className="btn btn--primary"
                disabled={applying || detecting || faces.length === 0}
                onClick={() => void applyToImage()}
              >
                {applying ? 'Đang áp dụng…' : 'Áp dụng AI vào ảnh'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
