import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { applyLiquifyPush, renderLegStretch } from '../lib/bodyShape'

type BodyMode = 'legs' | 'liquify'
const MAX_UNDO = 20

export function BodyShapeDialog({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const [mode, setMode] = useState<BodyMode>('legs')
  const [topPct, setTopPct] = useState(54)
  const [bottomPct, setBottomPct] = useState(90)
  const [stretch, setStretch] = useState(0)
  const [brushSize, setBrushSize] = useState(72)
  const [strength, setStrength] = useState(55)
  const [undoCount, setUndoCount] = useState(0)
  const [compareOrig, setCompareOrig] = useState(false)
  const [saving, setSaving] = useState(false)
  const [cursor, setCursor] = useState({ x: 0, y: 0, visible: false })

  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const historyRef = useRef<ImageData[]>([])
  const draggingRef = useRef(false)
  const lastPtRef = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (!image || !workCanvasRef.current) return
    const base = document.createElement('canvas')
    base.width = image.bitmap.width
    base.height = image.bitmap.height
    base.getContext('2d')!.drawImage(image.bitmap, 0, 0)
    baseCanvasRef.current = base

    const work = workCanvasRef.current
    work.width = base.width
    work.height = base.height
    work.getContext('2d', { willReadFrequently: true })!.drawImage(base, 0, 0)
    historyRef.current = []
    setUndoCount(0)
  }, [image])

  // Re-render leg stretch preview whenever sliders move in 'legs' mode
  useEffect(() => {
    if (mode !== 'legs' || !baseCanvasRef.current || !workCanvasRef.current) return
    renderLegStretch(
      baseCanvasRef.current,
      workCanvasRef.current,
      topPct / 100,
      bottomPct / 100,
      stretch,
    )
  }, [mode, topPct, bottomPct, stretch])

  const bakeLegsAndSwitchToLiquify = () => {
    if (mode === 'legs' && workCanvasRef.current && baseCanvasRef.current && stretch > 0) {
      baseCanvasRef.current.width = workCanvasRef.current.width
      baseCanvasRef.current.height = workCanvasRef.current.height
      baseCanvasRef.current.getContext('2d')!.drawImage(workCanvasRef.current, 0, 0)
      setStretch(0)
    }
    setMode('liquify')
  }

  const getPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = workCanvasRef.current!
    const rect = c.getBoundingClientRect()
    return {
      x: (e.clientX - rect.left) * (c.width / Math.max(rect.width, 1)),
      y: (e.clientY - rect.top) * (c.height / Math.max(rect.height, 1)),
    }
  }

  const pushHistory = () => {
    const c = workCanvasRef.current
    if (!c) return
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    historyRef.current.push(ctx.getImageData(0, 0, c.width, c.height))
    if (historyRef.current.length > MAX_UNDO) historyRef.current.shift()
    setUndoCount(historyRef.current.length)
  }

  const undo = () => {
    const c = workCanvasRef.current
    const prev = historyRef.current.pop()
    if (!c || !prev) return
    c.width = prev.width
    c.height = prev.height
    c.getContext('2d', { willReadFrequently: true })!.putImageData(prev, 0, 0)
    setUndoCount(historyRef.current.length)
  }

  const applyAndClose = async () => {
    if (!image || !workCanvasRef.current || saving) return
    if (stretch === 0 && undoCount === 0) {
      onClose()
      return
    }
    setSaving(true)
    const state = useEditor.getState()
    const savedAdjustments = structuredClone(state.edit.adjustments)
    const savedGrade = structuredClone(state.edit.grade)
    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        workCanvasRef.current!.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Không xuất được ảnh chỉnh vóc dáng.'))),
          'image/png',
        )
      })
      const file = new File([blob], `${image.name}.png`, { type: 'image/png' })
      await useEditor.getState().openFile(file)
      useEditor.getState().commit(
        { adjustments: savedAdjustments, grade: savedGrade },
        { kind: 'text', text: 'Chỉnh vóc dáng & Kéo dài chân' },
      )
      useEditor.getState().notify({
        kind: 'info',
        message: 'Đã áp dụng chỉnh vóc dáng & kéo dài chân (giữ nguyên công thức màu đang chỉnh).',
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const displayScale = (() => {
    const c = workCanvasRef.current
    if (!c || !c.width) return 1
    const rect = c.getBoundingClientRect()
    return rect.width > 0 ? rect.width / c.width : 1
  })()

  return (
    <div className="backdrop" onClick={() => !saving && onClose()}>
      <div
        className="dialog retouch-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Studio Chỉnh Vóc Dáng & Kéo Dài Chân"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">Studio Chỉnh Vóc Dáng, Bóp Eo (Liquify) & Kéo Dài Chân Thông Minh</div>

        <div className="retouch-toolbar">
          <div className="segmented">
            <button type="button" aria-pressed={mode === 'legs'} onClick={() => setMode('legs')}>
              Kéo dài chân
            </button>
            <button type="button" aria-pressed={mode === 'liquify'} onClick={bakeLegsAndSwitchToLiquify}>
              Cọ Bóp eo / Gọt dáng (Liquify)
            </button>
          </div>

          {mode === 'legs' ? (
            <>
              <label className="retouch-slider">
                <span>Kéo dài <b>+{stretch}%</b></span>
                <input type="range" min={0} max={25} value={stretch} onChange={(e) => setStretch(Number(e.target.value))} />
              </label>
              <label className="retouch-slider">
                <span>Vạch hông <b>{topPct}%</b></span>
                <input type="range" min={25} max={75} value={topPct} onChange={(e) => setTopPct(Number(e.target.value))} />
              </label>
              <label className="retouch-slider">
                <span>Vạch cổ chân <b>{bottomPct}%</b></span>
                <input type="range" min={60} max={98} value={bottomPct} onChange={(e) => setBottomPct(Number(e.target.value))} />
              </label>
            </>
          ) : (
            <>
              <label className="retouch-slider">
                <span>Cỡ cọ <b>{brushSize}px</b></span>
                <input type="range" min={24} max={200} value={brushSize} onChange={(e) => setBrushSize(Number(e.target.value))} />
              </label>
              <label className="retouch-slider">
                <span>Lực đẩy <b>{strength}%</b></span>
                <input type="range" min={15} max={100} value={strength} onChange={(e) => setStrength(Number(e.target.value))} />
              </label>
              <button className="btn" disabled={undoCount === 0} onClick={undo}>
                Hoàn tác ({undoCount})
              </button>
            </>
          )}

          <button
            className={`btn${compareOrig ? ' btn--active' : ''}`}
            onPointerDown={() => setCompareOrig(true)}
            onPointerUp={() => setCompareOrig(false)}
            onPointerLeave={() => setCompareOrig(false)}
          >
            Giữ xem gốc
          </button>
        </div>

        <div className="retouch-stage">
          <div className="retouch-canvas-wrap">
            <canvas
              ref={workCanvasRef}
              className="retouch-canvas"
              style={{
                opacity: compareOrig ? 0 : 1,
                cursor: mode === 'liquify' ? 'none' : 'default',
              }}
              onPointerDown={(e) => {
                if (mode !== 'liquify' || compareOrig || saving) return
                e.currentTarget.setPointerCapture(e.pointerId)
                pushHistory()
                draggingRef.current = true
                lastPtRef.current = getPt(e)
              }}
              onPointerMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect()
                setCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top, visible: true })
                if (mode !== 'liquify' || !draggingRef.current || compareOrig) return
                const pt = getPt(e)
                const last = lastPtRef.current
                if (last && workCanvasRef.current) {
                  applyLiquifyPush(
                    workCanvasRef.current.getContext('2d', { willReadFrequently: true })!,
                    last.x,
                    last.y,
                    pt.x,
                    pt.y,
                    brushSize,
                    strength / 100,
                  )
                  lastPtRef.current = pt
                }
              }}
              onPointerUp={() => {
                draggingRef.current = false
                lastPtRef.current = null
              }}
              onPointerLeave={() => {
                draggingRef.current = false
                lastPtRef.current = null
                setCursor((c) => ({ ...c, visible: false }))
              }}
            />

            {mode === 'legs' && !compareOrig && (
              <>
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: `${topPct}%`,
                    borderTop: '1.5px dashed #06b6d4',
                    pointerEvents: 'none',
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: `${bottomPct}%`,
                    borderTop: '1.5px dashed #7c3aed',
                    pointerEvents: 'none',
                  }}
                />
              </>
            )}

            {compareOrig && baseCanvasRef.current && (
              <img
                className="retouch-orig"
                src={baseCanvasRef.current.toDataURL('image/jpeg', 0.85)}
                alt="Ảnh gốc"
              />
            )}

            {mode === 'liquify' && cursor.visible && !compareOrig && (
              <div
                className="retouch-cursor"
                style={{
                  left: cursor.x,
                  top: cursor.y,
                  width: Math.max(12, brushSize * 2 * displayScale),
                  height: Math.max(12, brushSize * 2 * displayScale),
                }}
              />
            )}
          </div>
        </div>

        <div className="retouch-footer">
          <span className="ai-note">
            {mode === 'legs'
              ? 'Đặt 2 đường kẻ vào vùng hông và cổ chân rồi kéo dài — khuôn mặt & thân trên giữ nguyên 100%.'
              : 'Kéo nhẹ chuột theo hướng muốn bóp eo, gọt bắp tay hoặc tăng độ phồng tóc.'}
          </span>
          <div style={{ flex: 1 }} />
          <button className="btn" disabled={saving} onClick={onClose}>
            Hủy
          </button>
          <button className="btn btn--primary" disabled={saving} onClick={() => void applyAndClose()}>
            {saving ? 'Đang áp dụng…' : 'Áp dụng vào ảnh'}
          </button>
        </div>
      </div>
    </div>
  )
}
