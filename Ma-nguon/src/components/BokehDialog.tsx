import { useEffect, useRef, useState } from 'react'
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { useEditor } from '../state/editorStore'
import { renderToBlob } from '../lib/export'
import { detectFaces } from '../lib/faceAi'
import { DEFAULT_BOKEH, renderPortraitBokeh, type BokehOptions } from '../lib/portraitBokeh'

const PREVIEW_EDGE = 760

const BOKEH_PRESETS: { id: string; name: string; desc: string; patch: Partial<BokehOptions> }[] = [
  { id: 'f14', name: 'Ống kính f/1.4 Mịn', desc: 'Xóa phông sâu, hậu cảnh mơ màng', patch: { blurAmount: 72, focusSize: 42, feather: 60, bokehLight: 34, bgDim: 12 } },
  { id: 'f20', name: 'Chân dung f/2.0', desc: 'Tách nền tự nhiên giữ chiều sâu', patch: { blurAmount: 48, focusSize: 48, feather: 56, bokehLight: 22, bgDim: 6 } },
  { id: 'dreamy', name: 'Bokeh Trong Trẻo', desc: 'Hậu cảnh sáng trong, điểm sáng nở mịn', patch: { blurAmount: 62, focusSize: 44, feather: 68, bokehLight: 54, bgDim: -12 } },
  { id: 'studio_pop', name: 'Nổi Chủ Thể Studio', desc: 'Dịu nền nhẹ để chủ thể bật khối', patch: { blurAmount: 36, focusSize: 50, feather: 52, bokehLight: 12, bgDim: 22 } },
]

export function BokehDialog({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const [opts, setOpts] = useState<BokehOptions>(DEFAULT_BOKEH)
  const [faces, setFaces] = useState<NormalizedLandmark[][]>([])
  const [useAiSubject, setUseAiSubject] = useState(true)
  const [detecting, setDetecting] = useState(true)
  const [compareOrig, setCompareOrig] = useState(false)
  const [applying, setApplying] = useState(false)

  const srcRef = useRef<HTMLCanvasElement | null>(null)
  const previewRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (!image) return
    let cancelled = false
    setDetecting(true)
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
        srcRef.current = c

        try {
          const detected = await detectFaces(c)
          if (!cancelled) setFaces(detected)
        } catch {
          if (!cancelled) setFaces([])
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
    const src = srcRef.current
    const out = previewRef.current
    if (!src || !out) return
    if (compareOrig) {
      out.width = src.width
      out.height = src.height
      out.getContext('2d')!.drawImage(src, 0, 0)
      return
    }
    renderPortraitBokeh(src, out, opts, useAiSubject ? faces : [])
  }, [opts, faces, useAiSubject, compareOrig, detecting])

  const pickFocusPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const fx = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width))
    const fy = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height))
    setUseAiSubject(false)
    setOpts((o) => ({ ...o, focusX: fx, focusY: fy }))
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
      renderPortraitBokeh(fullSrc, fullOut, opts, useAiSubject ? faces : [])

      const blob = await new Promise<Blob>((resolve, reject) => {
        fullOut.toBlob((b) => (b ? resolve(b) : reject(new Error('Không xuất được ảnh xóa phông.'))), 'image/png')
      })
      const file = new File([blob], `${image.name}.png`, { type: 'image/png' })
      await useEditor.getState().openFile(file)
      useEditor.getState().commit(
        { adjustments: savedAdjustments, grade: savedGrade },
        { kind: 'text', text: 'Xóa phông chân dung (Bokeh)' },
      )
      void window.sacDesktop?.trackEvent('portrait_bokeh')
      useEditor.getState().notify({
        kind: 'info',
        message: 'Đã áp dụng Xóa phông Bokeh hậu cảnh (giữ nguyên màu đang chỉnh).',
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
        aria-label="Xóa Phông Chân Dung (Portrait Bokeh)"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">Xóa Phông Chân Dung (Portrait Depth Bokeh f/1.4)</div>
        <div className="dialog__body studio-modal__grid">
          <div className="studio-modal__preview">
            <canvas
              ref={previewRef}
              className="id-canvas"
              style={{ maxHeight: 430, cursor: 'crosshair' }}
              title="Bấm lên ảnh để chọn tâm lấy nét thủ công"
              onPointerDown={pickFocusPoint}
            />
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <span className="version-badge">
                {detecting
                  ? 'Đang nhận diện chủ thể…'
                  : faces.length > 0 && useAiSubject
                    ? `✓ AI khóa nét ${faces.length} chủ thể`
                    : 'Tâm lấy nét thủ công (bấm lên ảnh)'}
              </span>
              {faces.length > 0 && (
                <label className="ai-check">
                  <input
                    type="checkbox"
                    checked={useAiSubject}
                    onChange={(e) => setUseAiSubject(e.target.checked)}
                  />
                  <span>AI khóa nét mặt & vai</span>
                </label>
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
              <label className="field__label">1. Chọn khẩu độ ống kính mô phỏng</label>
              <div className="lumato-preset-grid">
                {BOKEH_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="lumato-preset-card"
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
                Độ mờ hậu cảnh (Bokeh): <b>{opts.blurAmount}%</b>
              </label>
              <input
                type="range"
                min={5}
                max={100}
                value={opts.blurAmount}
                onChange={(e) => setOpts((o) => ({ ...o, blurAmount: Number(e.target.value) }))}
              />

              <label className="field__label">
                Vùng giữ nét chủ thể: <b>{opts.focusSize}%</b>
              </label>
              <input
                type="range"
                min={20}
                max={85}
                value={opts.focusSize}
                onChange={(e) => setOpts((o) => ({ ...o, focusSize: Number(e.target.value) }))}
              />

              <label className="field__label">
                Chuyển mượt viền tóc / vai: <b>{opts.feather}%</b>
              </label>
              <input
                type="range"
                min={10}
                max={100}
                value={opts.feather}
                onChange={(e) => setOpts((o) => ({ ...o, feather: Number(e.target.value) }))}
              />

              <label className="field__label">
                Độ trong & ánh sáng Bokeh: <b>{opts.bokehLight}%</b>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={opts.bokehLight}
                onChange={(e) => setOpts((o) => ({ ...o, bokehLight: Number(e.target.value) }))}
              />

              <label className="field__label">
                Dịu sáng hậu cảnh (âm = sáng trong hơn): <b>{opts.bgDim}</b>
              </label>
              <input
                type="range"
                min={-40}
                max={50}
                value={opts.bgDim}
                onChange={(e) => setOpts((o) => ({ ...o, bgDim: Number(e.target.value) }))}
              />
            </div>

            <div className="ai-footer">
              <div style={{ flex: 1 }} />
              <button className="btn" disabled={applying} onClick={onClose}>
                Đóng
              </button>
              <button className="btn btn--primary" disabled={applying} onClick={() => void applyToImage()}>
                {applying ? 'Đang áp dụng…' : 'Áp dụng xóa phông'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
