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
import { effectiveFaceOptions } from '../lib/retouchLayer'

const PREVIEW_EDGE = 760

const AI_BEAUTY_PRESETS: {
  id: string
  name: string
  desc: string
  patch: Partial<FaceBeautyOptions>
}[] = [
  {
    id: 'natural_glow',
    name: 'Tự nhiên Chuẩn Studio',
    desc: 'Giữ lỗ chân lông & đường nét gốc, xóa mụn nhẹ, mờ quầng thâm, sáng mắt tự nhiên',
    patch: { faceRelight: 14, autoHeal: 22, wrinkleSoften: 12, darkCircles: 24, eyeBrighten: 16, eyeCleanCatchlight: 20, teethWhiten: 8, lipTint: 0, cheekBlush: 0, slimJaw: 0, slimNose: 0, eyeEnlarge: 0, smileLift: 0 },
  },
  {
    id: 'bridal_glam',
    name: 'Cô Dâu / Studio',
    desc: 'Xóa mụn, mịn rãnh cười tinh tế, mắt long lanh, môi hồng nhẹ & bóng tóc',
    patch: { faceRelight: 22, autoHeal: 30, wrinkleSoften: 20, darkCircles: 32, eyeBrighten: 24, eyeCleanCatchlight: 30, teethWhiten: 15, lipTint: 14, lipColor: 'rose', lipGloss: 14, eyebrowFill: 12, eyeshadow: 10, cheekBlush: 12, hairGloss: 16, hairVolume: 12 },
  },
  {
    id: 'id_fresh',
    name: 'Ảnh Thẻ Tươi Tỉnh',
    desc: 'Xóa mụn, mờ quầng thâm, khử lóa kính & sáng mắt giữ nguyên nhận dạng 100%',
    patch: { faceRelight: 18, autoHeal: 24, wrinkleSoften: 14, darkCircles: 34, eyeBrighten: 20, eyeCleanCatchlight: 22, glassesGlare: 35, teethWhiten: 10, lipTint: 4, cheekBlush: 0, slimJaw: 0, slimNose: 0, eyeEnlarge: 0, smileLift: 0 },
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
  const existingLayer = useEditor((s) => s.edit.faceRetouch)
  const [opts, setOpts] = useState<FaceBeautyOptions>(() =>
    existingLayer?.options
      ? { ...DEFAULT_FACE_BEAUTY, ...existingLayer.options }
      : {
          ...DEFAULT_FACE_BEAUTY,
          faceRelight: 14,
          autoHeal: 22,
          darkCircles: 24,
          eyeBrighten: 16,
          teethWhiten: 8,
        },
  )
  const [preserveIdentity, setPreserveIdentity] = useState(existingLayer?.preserveIdentity ?? true)
  const [gentleMode, setGentleMode] = useState(existingLayer?.gentleMode ?? false)
  const [lockedFaces, setLockedFaces] = useState<number[]>(existingLayer?.lockedFaceIndices ?? [])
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
        const curEdit = useEditor.getState().edit
        const blob = await renderToBlob(
          image.bitmap,
          { ...curEdit, faceRetouch: null },
          {
            format: 'image/png',
            quality: 1,
            maxEdge: PREVIEW_EDGE,
            colorSpace: 'srgb',
          },
        )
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
    const lockedSet = new Set(lockedFaces)
    const activeFaces = faces.filter((_, idx) => !lockedSet.has(idx))
    if (compareOrig || activeFaces.length === 0) {
      out.width = src.width
      out.height = src.height
      out.getContext('2d')!.drawImage(src, 0, 0)
      return
    }
    const eff = effectiveFaceOptions({
      options: opts,
      faces: activeFaces,
      lockedFaceIndices: lockedFaces,
      preserveIdentity,
      gentleMode,
    })
    renderFaceBeauty(src, out, activeFaces, { ...eff, showMesh: opts.showMesh })
  }, [faces, opts, compareOrig, lockedFaces, preserveIdentity, gentleMode])

  // 100% NON-DESTRUCTIVE: commits faceRetouch layer into Edit without baking PNG or losing history/crop
  const applyToImage = () => {
    if (!image || faces.length === 0 || applying) return
    setApplying(true)
    try {
      useEditor.getState().commit(
        {
          faceRetouch: {
            options: { ...opts, showMesh: false },
            faces,
            lockedFaceIndices: lockedFaces,
            preserveIdentity,
            gentleMode,
          },
        },
        { kind: 'text', text: `AI Làm đẹp 468 điểm (${faces.length - lockedFaces.length}/${faces.length} khuôn mặt)` },
      )
      void window.sacDesktop?.trackEvent('ai_face', { faces: faces.length })
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã lưu lớp AI Làm đẹp không phá hủy cho ${faces.length - lockedFaces.length}/${faces.length} khuôn mặt (giữ nguyên ảnh gốc, crop & Undo).`,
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
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <label className="ai-check" title="Khóa biến dạng khuôn mặt, giữ nguyên lỗ chân lông và nét riêng">
                <input type="checkbox" checked={preserveIdentity} onChange={(e) => setPreserveIdentity(e.target.checked)} />
                <span>Bảo vệ diện mạo gốc</span>
              </label>
              <label className="ai-check" title="Giảm nhẹ toàn bộ cường độ làm đẹp cho trẻ em & người cao tuổi">
                <input type="checkbox" checked={gentleMode} onChange={(e) => setGentleMode(e.target.checked)} />
                <span>Chế độ nhẹ (Trẻ em / Người lớn tuổi)</span>
              </label>
            </div>
            {faces.length > 1 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
                {faces.map((_, idx) => {
                  const locked = lockedFaces.includes(idx)
                  return (
                    <button
                      key={idx}
                      type="button"
                      className={`btn${locked ? '' : ' btn--active'}`}
                      style={{ height: 22, padding: '0 8px', fontSize: 10.5 }}
                      onClick={() =>
                        setLockedFaces((prev) =>
                          prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx],
                        )
                      }
                    >
                      {locked ? `🔒 Mặt #${idx + 1} (Khóa)` : `✓ Mặt #${idx + 1}`}
                    </button>
                  )
                })}
              </div>
            )}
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
