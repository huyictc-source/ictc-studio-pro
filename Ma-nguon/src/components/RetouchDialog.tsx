import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { applyDewrinkle, applySpotHeal, applyStrayHairCleanup, type RetouchTool } from '../lib/retouchBrush'

const MAX_UNDO = 25

export function RetouchDialog({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const [tool, setTool] = useState<RetouchTool>('heal')
  const [brushSize, setBrushSize] = useState(26)
  const [strength, setStrength] = useState(85)
  const [compareOriginal, setCompareOriginal] = useState(false)
  const [undoCount, setUndoCount] = useState(0)
  const [saving, setSaving] = useState(false)
  const [cursor, setCursor] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  })

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const historyRef = useRef<ImageData[]>([])
  const paintingRef = useRef(false)
  const lastPosRef = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (!image || !canvasRef.current) return
    const c = canvasRef.current
    c.width = image.bitmap.width
    c.height = image.bitmap.height
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(image.bitmap, 0, 0)

    const orig = document.createElement('canvas')
    orig.width = image.bitmap.width
    orig.height = image.bitmap.height
    orig.getContext('2d')!.drawImage(image.bitmap, 0, 0)
    originalCanvasRef.current = orig
    historyRef.current = []
    setUndoCount(0)
  }, [image])

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!
    const rect = c.getBoundingClientRect()
    const scaleX = c.width / Math.max(rect.width, 1)
    const scaleY = c.height / Math.max(rect.height, 1)
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
      displayRadius: (brushSize / Math.max(scaleX, 0.01)),
    }
  }

  const pushHistory = () => {
    const c = canvasRef.current
    if (!c) return
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    historyRef.current.push(ctx.getImageData(0, 0, c.width, c.height))
    if (historyRef.current.length > MAX_UNDO) historyRef.current.shift()
    setUndoCount(historyRef.current.length)
  }

  const undo = () => {
    const c = canvasRef.current
    const prev = historyRef.current.pop()
    if (!c || !prev) return
    c.getContext('2d', { willReadFrequently: true })!.putImageData(prev, 0, 0)
    setUndoCount(historyRef.current.length)
  }

  const dabAt = (x: number, y: number) => {
    const c = canvasRef.current
    if (!c) return
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    const str = strength / 100
    if (tool === 'heal') {
      applySpotHeal(ctx, x, y, brushSize, str)
    } else if (tool === 'stray-hair') {
      applyStrayHairCleanup(ctx, x, y, brushSize, str)
    } else {
      applyDewrinkle(ctx, x, y, brushSize, str * 0.78)
    }
  }

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (compareOriginal || saving) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pushHistory()
    paintingRef.current = true
    const pt = getCanvasPoint(e)
    lastPosRef.current = { x: pt.x, y: pt.y }
    dabAt(pt.x, pt.y)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    setCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top, visible: true })
    if (!paintingRef.current || compareOriginal) return
    const pt = getCanvasPoint(e)
    const last = lastPosRef.current
    const step = Math.max(4, brushSize * (tool === 'heal' ? 0.55 : 0.4))
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= step) {
      dabAt(pt.x, pt.y)
      lastPosRef.current = { x: pt.x, y: pt.y }
    }
  }

  const onPointerUp = () => {
    paintingRef.current = false
    lastPosRef.current = null
  }

  const applyAndClose = async () => {
    if (!image || !canvasRef.current || saving) return
    if (undoCount === 0) {
      onClose()
      return
    }
    setSaving(true)
    const state = useEditor.getState()
    const savedAdjustments = structuredClone(state.edit.adjustments)
    const savedGrade = structuredClone(state.edit.grade)
    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvasRef.current!.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Không lưu được ảnh đã chấm sửa.'))),
          'image/png',
        )
      })
      const file = new File([blob], `${image.name}.png`, { type: 'image/png' })
      await useEditor.getState().openFile(file)
      useEditor.getState().commit(
        { adjustments: savedAdjustments, grade: savedGrade },
        { kind: 'text', text: 'Chấm sửa mụn / Là phẳng áo' },
      )
      useEditor.getState().notify({
        kind: 'info',
        message: 'Đã áp dụng các nét xóa mụn & là phẳng vào ảnh gốc (giữ nguyên màu đang chỉnh).',
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const displayScale = (() => {
    const c = canvasRef.current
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
        aria-label="Cọ Xóa mụn & Là phẳng quần áo"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">✦ Cọ Xóa Mụn (Spot Healing) & Là Phẳng Quần Áo / Dọn Nền</div>
        <div className="retouch-toolbar">
          <div className="segmented">
            <button
              type="button"
              aria-pressed={tool === 'heal'}
              onClick={() => {
                setTool('heal')
                setBrushSize(22)
              }}
            >
              ● Xóa mụn / Khuyết điểm
            </button>
            <button
              type="button"
              aria-pressed={tool === 'dewrinkle'}
              onClick={() => {
                setTool('dewrinkle')
                setBrushSize(48)
              }}
            >
              Là phẳng áo / Dọn nền
            </button>
            <button
              type="button"
              aria-pressed={tool === 'stray-hair'}
              onClick={() => {
                setTool('stray-hair')
                setBrushSize(32)
              }}
            >
              Xóa tóc con bay
            </button>
          </div>

          <label className="retouch-slider">
            <span>Cỡ cọ <b>{brushSize}px</b></span>
            <input
              type="range"
              min={6}
              max={120}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
            />
          </label>

          <label className="retouch-slider">
            <span>Lực cọ <b>{strength}%</b></span>
            <input
              type="range"
              min={20}
              max={100}
              value={strength}
              onChange={(e) => setStrength(Number(e.target.value))}
            />
          </label>

          <button className="btn" disabled={undoCount === 0} onClick={undo}>
            ↶ Hoàn tác ({undoCount})
          </button>

          <button
            className={`btn${compareOriginal ? ' btn--active' : ''}`}
            onPointerDown={() => setCompareOriginal(true)}
            onPointerUp={() => setCompareOriginal(false)}
            onPointerLeave={() => setCompareOriginal(false)}
          >
            Giữ xem ảnh gốc
          </button>
        </div>

        <div className="retouch-stage">
          <div className="retouch-canvas-wrap">
            <canvas
              ref={canvasRef}
              className="retouch-canvas"
              style={{ opacity: compareOriginal ? 0 : 1 }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerLeave={() => {
                onPointerUp()
                setCursor((c) => ({ ...c, visible: false }))
              }}
            />
            {compareOriginal && originalCanvasRef.current && (
              <img
                className="retouch-orig"
                src={originalCanvasRef.current.toDataURL('image/jpeg', 0.85)}
                alt="Ảnh gốc"
              />
            )}
            {cursor.visible && !compareOriginal && (
              <div
                className="retouch-cursor"
                style={{
                  left: cursor.x,
                  top: cursor.y,
                  width: Math.max(8, brushSize * 2 * displayScale),
                  height: Math.max(8, brushSize * 2 * displayScale),
                }}
              />
            )}
          </div>
        </div>

        <div className="retouch-footer">
          <span className="ai-note">
            {tool === 'heal'
              ? 'Bấm trực tiếp lên nốt mụn, vết thâm, hạt bụi để xóa tự nhiên giữ kết cấu da.'
              : tool === 'stray-hair'
                ? 'Quét nhẹ qua sợi tóc con bay dọc trán, má hoặc nền sáng để dọn sạch tự nhiên.'
                : 'Quét dọc theo nếp nhăn áo vest/váy cưới hoặc vết gấp phông nền để làm phẳng.'}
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
