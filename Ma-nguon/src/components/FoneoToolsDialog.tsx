import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { decodeBlob } from '../lib/decode'
import {
  STUDIO_BACKDROPS,
  compositeStudioBackground,
  computeSubjectAlphaMatte,
  eraseMaskedObject,
  removeGlassReflection,
  restoreOldPhoto,
  type StudioBackdropPreset,
} from '../lib/aiRestoreTools'
import {
  scanImageDistractions,
  type DetectedDistraction,
  type DistractionKind,
} from '../lib/aiDistractionDetector'
import { IconCheck, IconClose, IconSparkles } from './icons'

type FoneoTab = 'eraser' | 'glare' | 'restore' | 'backdrop'

const WORK_MAX_EDGE = 1400

export function FoneoToolsDialog({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const [tab, setTab] = useState<FoneoTab>('eraser')
  const [brushSize, setBrushSize] = useState(32)
  const [compareOrig, setCompareOrig] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [undoCount, setUndoCount] = useState(0)

  // AI Auto-Distraction Detection state
  const [detectedItems, setDetectedItems] = useState<DetectedDistraction[]>([])
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([])
  const [scanMsg, setScanMsg] = useState('')

  // Reflection removal state
  const [glareStrength, setGlareStrength] = useState(65)
  const [glareDetail, setGlareDetail] = useState(50)
  const [glareUseMask, setGlareUseMask] = useState(false)

  // Old photo restore state
  const [scratchRepair, setScratchRepair] = useState(60)
  const [deFade, setDeFade] = useState(72)
  const [clarityRestore, setClarityRestore] = useState(55)
  const [colorize, setColorize] = useState(0)

  // Backdrop replacement state
  const [selectedBackdropId, setSelectedBackdropId] = useState<string>(STUDIO_BACKDROPS[0].id)
  const [customBackdrop, setCustomBackdrop] = useState<ImageBitmap | null>(null)
  const [customBackdropName, setCustomBackdropName] = useState('')
  const [matteSensitivity, setMatteSensitivity] = useState(38)
  const [harmonize, setHarmonize] = useState(40)
  const [bgBlur, setBgBlur] = useState(12)

  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const origDataRef = useRef<ImageData | null>(null)
  const workDataRef = useRef<ImageData | null>(null)
  const maskRef = useRef<Uint8Array | null>(null)
  const historyRef = useRef<ImageData[]>([])
  const paintingRef = useRef(false)
  const lastPtRef = useRef<{ x: number; y: number } | null>(null)
  const bgInputRef = useRef<HTMLInputElement | null>(null)
  const customBgRef = useRef<ImageBitmap | null>(null)

  // Initialize working canvas
  useEffect(() => {
    if (!image) return
    const scale = Math.min(1, WORK_MAX_EDGE / Math.max(image.bitmap.width, image.bitmap.height, 1))
    const w = Math.max(1, Math.round(image.bitmap.width * scale))
    const h = Math.max(1, Math.round(image.bitmap.height * scale))

    const c = displayCanvasRef.current
    const ov = overlayCanvasRef.current
    if (!c || !ov) return
    c.width = w
    c.height = h
    ov.width = w
    ov.height = h
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(image.bitmap, 0, 0, w, h)
    const snap = ctx.getImageData(0, 0, w, h)
    origDataRef.current = new ImageData(new Uint8ClampedArray(snap.data), w, h)
    workDataRef.current = new ImageData(new Uint8ClampedArray(snap.data), w, h)
    maskRef.current = new Uint8Array(w * h)
    historyRef.current = []
    setUndoCount(0)

    return () => {
      customBgRef.current?.close()
      customBgRef.current = null
    }
  }, [image])

  const redrawDisplay = (showOriginal = compareOrig) => {
    const c = displayCanvasRef.current
    const src = showOriginal ? origDataRef.current : workDataRef.current
    if (!c || !src) return
    c.getContext('2d')!.putImageData(src, 0, 0)
  }

  useEffect(() => {
    redrawDisplay(compareOrig)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compareOrig])

  const clearMask = () => {
    const ov = overlayCanvasRef.current
    if (maskRef.current) maskRef.current.fill(0)
    if (ov) ov.getContext('2d')!.clearRect(0, 0, ov.width, ov.height)
    setDetectedItems([])
    setSelectedItemIds([])
    setScanMsg('')
  }

  const paintCombinedAutoMask = (items: DetectedDistraction[], activeIds: string[]) => {
    const ov = overlayCanvasRef.current
    const mask = maskRef.current
    if (!ov || !mask) return
    mask.fill(0)
    const ctx = ov.getContext('2d')!
    ctx.clearRect(0, 0, ov.width, ov.height)

    const w = ov.width
    const h = ov.height
    const ovImg = ctx.createImageData(w, h)
    const d = ovImg.data
    for (const item of items) {
      if (!activeIds.includes(item.id)) continue
      const isWire = item.kind === 'powerlines'
      const isPerson = item.kind === 'bystanders'
      const r = isWire ? 168 : isPerson ? 239 : 245
      const g = isWire ? 85 : isPerson ? 68 : 158
      const b = isWire ? 247 : isPerson ? 68 : 11
      for (let i = 0; i < mask.length; i++) {
        if (item.mask[i] > 40) {
          mask[i] = 255
          const p = i * 4
          d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 165
        }
      }
    }
    ctx.putImageData(ovImg, 0, 0)
  }

  const runAiDistractionScan = async (kinds: DistractionKind[]) => {
    const c = displayCanvasRef.current
    if (!c || busy) return
    setBusy(true)
    setScanMsg('AI đang phân tích dây điện, người phía sau & rác mặt đất…')
    try {
      redrawDisplay(false)
      const res = await scanImageDistractions(c, kinds)
      setDetectedItems(res.items)
      const ids = res.items.map((x) => x.id)
      setSelectedItemIds(ids)
      setScanMsg(res.summary)
      paintCombinedAutoMask(res.items, ids)
    } finally {
      setBusy(false)
    }
  }

  const toggleDetectedItem = (id: string) => {
    const next = selectedItemIds.includes(id)
      ? selectedItemIds.filter((x) => x !== id)
      : [...selectedItemIds, id]
    setSelectedItemIds(next)
    paintCombinedAutoMask(detectedItems, next)
  }

  const pushHistory = () => {
    if (!workDataRef.current) return
    const w = workDataRef.current.width
    const h = workDataRef.current.height
    historyRef.current.push(new ImageData(new Uint8ClampedArray(workDataRef.current.data), w, h))
    if (historyRef.current.length > 15) historyRef.current.shift()
    setUndoCount(historyRef.current.length)
  }

  const undoStep = () => {
    const prev = historyRef.current.pop()
    if (!prev) return
    workDataRef.current = prev
    setUndoCount(historyRef.current.length)
    redrawDisplay(false)
  }

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ov = overlayCanvasRef.current!
    const rect = ov.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) * ov.width) / Math.max(rect.width, 1),
      y: ((e.clientY - rect.top) * ov.height) / Math.max(rect.height, 1),
    }
  }

  const paintMaskAt = (x: number, y: number) => {
    const ov = overlayCanvasRef.current
    const mask = maskRef.current
    if (!ov || !mask) return
    const ctx = ov.getContext('2d')!
    ctx.fillStyle = tab === 'eraser' ? 'rgba(239, 68, 68, 0.55)' : 'rgba(56, 189, 248, 0.5)'
    ctx.beginPath()
    ctx.arc(x, y, brushSize, 0, Math.PI * 2)
    ctx.fill()

    const w = ov.width
    const h = ov.height
    const r = Math.ceil(brushSize)
    const r2 = brushSize * brushSize
    const x0 = Math.max(0, Math.floor(x - r))
    const x1 = Math.min(w - 1, Math.ceil(x + r))
    const y0 = Math.max(0, Math.floor(y - r))
    const y1 = Math.min(h - 1, Math.ceil(y + r))
    for (let py = y0; py <= y1; py++) {
      const dy = py - y
      const row = py * w
      for (let px = x0; px <= x1; px++) {
        const dx = px - x
        if (dx * dx + dy * dy <= r2) mask[row + px] = 255
      }
    }
  }

  const canPaint = tab === 'eraser' || (tab === 'glare' && glareUseMask)

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canPaint || compareOrig || busy || saving) return
    e.currentTarget.setPointerCapture(e.pointerId)
    paintingRef.current = true
    const pt = getCanvasPoint(e)
    lastPtRef.current = pt
    paintMaskAt(pt.x, pt.y)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!paintingRef.current || !canPaint) return
    const pt = getCanvasPoint(e)
    const prev = lastPtRef.current ?? pt
    const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y)
    const steps = Math.max(1, Math.ceil(dist / Math.max(4, brushSize * 0.3)))
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      paintMaskAt(prev.x + (pt.x - prev.x) * t, prev.y + (pt.y - prev.y) * t)
    }
    lastPtRef.current = pt
  }

  const onPointerUp = () => {
    paintingRef.current = false
    lastPtRef.current = null
  }

  const runMagicErase = () => {
    if (!workDataRef.current || !maskRef.current || busy) return
    const hasMask = maskRef.current.some((v) => v > 40)
    if (!hasMask) {
      useEditor.getState().notify({
        kind: 'info',
        message: 'Hãy dùng cọ tô màu đỏ lên vật thể cần xóa trước khi bấm Xóa vật thể.',
      })
      return
    }
    setBusy(true)
    setTimeout(() => {
      try {
        pushHistory()
        workDataRef.current = eraseMaskedObject(workDataRef.current!, maskRef.current!)
        clearMask()
        redrawDisplay(false)
      } finally {
        setBusy(false)
      }
    }, 10)
  }

  const runGlareRemoval = () => {
    if (!workDataRef.current || busy) return
    setBusy(true)
    setTimeout(() => {
      try {
        pushHistory()
        const activeMask = glareUseMask && maskRef.current?.some((v) => v > 20) ? maskRef.current : null
        workDataRef.current = removeGlassReflection(workDataRef.current!, {
          strength: glareStrength,
          detailRecovery: glareDetail,
          mask: activeMask,
        })
        if (activeMask) clearMask()
        redrawDisplay(false)
      } finally {
        setBusy(false)
      }
    }, 10)
  }

  const runOldPhotoRestore = () => {
    if (!origDataRef.current || busy) return
    setBusy(true)
    setTimeout(() => {
      try {
        pushHistory()
        workDataRef.current = restoreOldPhoto(origDataRef.current!, {
          scratchRepair,
          deFade,
          clarityRestore,
          colorize,
        })
        redrawDisplay(false)
      } finally {
        setBusy(false)
      }
    }, 10)
  }

  const runBackdropSwap = (
    backdropOverride?: StudioBackdropPreset | ImageBitmap,
  ) => {
    if (!origDataRef.current || busy) return
    setBusy(true)
    setTimeout(() => {
      try {
        pushHistory()
        const alpha = computeSubjectAlphaMatte(origDataRef.current!, matteSensitivity)
        const target =
          backdropOverride ??
          customBackdrop ??
          STUDIO_BACKDROPS.find((b) => b.id === selectedBackdropId) ??
          STUDIO_BACKDROPS[0]
        workDataRef.current = compositeStudioBackground(
          origDataRef.current!,
          alpha,
          target,
          harmonize,
          bgBlur,
        )
        redrawDisplay(false)
      } finally {
        setBusy(false)
      }
    }, 10)
  }

  const handleUploadCustomBackdrop = async (file: File | undefined) => {
    if (!file) return
    try {
      const decoded = await decodeBlob(file, file.name)
      customBgRef.current?.close()
      customBgRef.current = decoded.bitmap
      setCustomBackdrop(decoded.bitmap)
      setCustomBackdropName(file.name)
      setSelectedBackdropId('custom')
      runBackdropSwap(decoded.bitmap)
    } catch {
      useEditor.getState().notify({
        kind: 'error',
        message: 'Không đọc được ảnh phông nền. Hãy chọn JPG/PNG/WebP.',
      })
    }
  }

  const applyAndSave = async () => {
    if (!image || !displayCanvasRef.current || saving) return
    setSaving(true)
    const st = useEditor.getState()
    const savedAdj = structuredClone(st.edit.adjustments)
    const savedGrade = structuredClone(st.edit.grade)
    const savedFace = st.edit.faceRetouch ? structuredClone(st.edit.faceRetouch) : null
    try {
      redrawDisplay(false)
      const blob = await new Promise<Blob>((resolve, reject) => {
        displayCanvasRef.current!.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Không xuất được ảnh đã xử lý.'))),
          'image/png',
        )
      })
      const file = new File([blob], `${image.name}.png`, { type: 'image/png' })
      await useEditor.getState().openFile(file)
      useEditor.getState().commit(
        { adjustments: savedAdj, grade: savedGrade, faceRetouch: savedFace },
        {
          kind: 'text',
          text:
            tab === 'eraser'
              ? 'Xóa vật thể AI'
              : tab === 'glare'
                ? 'Khử lóa & phản chiếu kính'
                : tab === 'restore'
                  ? 'Phục chế ảnh cũ AI'
                  : 'Thay phông Studio AI',
        },
      )
      useEditor.getState().notify({
        kind: 'info',
        message: 'Đã áp dụng xử lý AI vào ảnh (giữ nguyên toàn bộ màu đang chỉnh).',
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="backdrop" onClick={() => !busy && !saving && onClose()}>
      <div
        className="dialog studio-modal ai-scan-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Xưởng AI Phục Chế, Xóa Vật Thể & Thay Phông"
        style={{ width: 'min(1080px, 95vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <IconSparkles size={16} /> Xưởng AI Xóa Vật Thể · Khử Lóa Kính · Phục Chế Ảnh Cũ · Thay Phông (100% Cục Bộ)
          </span>
          <button type="button" className="btn btn--icon" disabled={saving} onClick={onClose} aria-label="Đóng">
            <IconClose />
          </button>
        </div>

        <div className="dialog__body studio-modal__grid" style={{ gridTemplateColumns: '1.15fr 0.95fr' }}>
          {/* LEFT: Interactive Canvas */}
          <div className="studio-modal__preview">
            <div className="ai-scan-stage" style={{ position: 'relative', display: 'inline-block' }}>
              <canvas
                ref={displayCanvasRef}
                className="id-canvas"
                style={{ maxHeight: 440, display: 'block' }}
              />
              <canvas
                ref={overlayCanvasRef}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  cursor: canPaint ? 'crosshair' : 'default',
                  pointerEvents: canPaint ? 'auto' : 'none',
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn${compareOrig ? ' btn--active' : ''}`}
                onPointerDown={() => setCompareOrig(true)}
                onPointerUp={() => setCompareOrig(false)}
                onPointerLeave={() => setCompareOrig(false)}
              >
                Giữ so sánh ảnh gốc
              </button>
              <button type="button" className="btn" disabled={undoCount === 0 || busy} onClick={undoStep}>
                ↺ Hoàn tác ({undoCount})
              </button>
              {canPaint && (
                <button type="button" className="btn" onClick={clearMask}>
                  Xóa nét tô
                </button>
              )}
            </div>
          </div>

          {/* RIGHT: 4-Tab Tool Controls */}
          <div className="studio-modal__controls" style={{ maxHeight: 540, overflowY: 'auto' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, marginBottom: 10 }}>
              {(
                [
                  ['eraser', 'Xóa vật thể'],
                  ['glare', 'Khử lóa kính'],
                  ['restore', 'Phục chế cũ'],
                  ['backdrop', 'Thay phông'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`btn${tab === id ? ' btn--primary' : ''}`}
                  style={{ height: 28, fontSize: 10.5, padding: '0 4px' }}
                  onClick={() => {
                    clearMask()
                    setTab(id)
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === 'eraser' && (
              <div className="lumato-tool-box" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <strong style={{ fontSize: 12 }}>AI Tự Động Nhận Diện &amp; Xóa Vật Thể Thừa</strong>
                <p style={{ fontSize: 10.5, color: 'var(--text-muted)', margin: 0 }}>
                  Bấm nút AI bên dưới để tự khoanh vùng <b>dây điện, người lọt khung phía sau, rác mặt đất</b> (tự bảo vệ chủ thể chính), hoặc tô cọ đỏ thủ công rồi bấm <b>Xóa vật thể</b>.
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 5 }}>
                  <button
                    type="button"
                    className="btn btn--active"
                    disabled={busy}
                    onClick={() => void runAiDistractionScan(['powerlines', 'bystanders', 'litter'])}
                  >
                    <IconSparkles size={12} /> AI Quét Tất Cả
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => void runAiDistractionScan(['powerlines'])}
                  >
                    ⚡ Quét Dây điện
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => void runAiDistractionScan(['bystanders'])}
                  >
                    👥 Quét Người thừa
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => void runAiDistractionScan(['litter'])}
                  >
                    🗑️ Quét Rác mặt đất
                  </button>
                </div>

                {scanMsg && (
                  <div style={{ fontSize: 10.5, color: '#93c5fd', background: 'var(--bg)', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)' }}>
                    {scanMsg}
                  </div>
                )}

                {detectedItems.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {detectedItems.map((item) => (
                      <label key={item.id} className="ai-check" style={{ fontSize: 11 }}>
                        <input
                          type="checkbox"
                          checked={selectedItemIds.includes(item.id)}
                          onChange={() => toggleDetectedItem(item.id)}
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                )}

                <label className="field__label" style={{ marginTop: 2 }}>
                  Cọ tô bổ sung thủ công: <b>{brushSize}px</b>
                  <input
                    type="range"
                    min={8}
                    max={90}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    style={{ width: '100%', marginTop: 4 }}
                  />
                </label>
                <button type="button" className="btn btn--primary" disabled={busy} onClick={runMagicErase}>
                  <IconSparkles size={13} /> {busy ? 'Đang tái tạo nền…' : 'Xóa vật thể đã chọn'}
                </button>
              </div>
            )}

            {tab === 'glare' && (
              <div className="lumato-tool-box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <strong style={{ fontSize: 12 }}>Xóa Phản Chiếu Kính &amp; Khử Lóa Đèn</strong>
                <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: 0 }}>
                  Tách lớp phản xạ trắng trên mắt kính, cửa kính hoặc bề mặt bóng và phục hồi màu sắc, độ tương phản phía sau.
                </p>
                <label className="ai-check">
                  <input type="checkbox" checked={glareUseMask} onChange={(e) => setGlareUseMask(e.target.checked)} />
                  <span>Chỉ khử lóa trong vùng tô cọ xanh (dành cho mắt kính)</span>
                </label>
                {glareUseMask && (
                  <label className="field__label">
                    Cỡ cọ vùng kính: <b>{brushSize}px</b>
                    <input type="range" min={8} max={80} value={brushSize} onChange={(e) => setBrushSize(Number(e.target.value))} style={{ width: '100%' }} />
                  </label>
                )}
                <label className="field__label">
                  Mức khử phản chiếu: <b>{glareStrength}%</b>
                  <input type="range" min={10} max={100} value={glareStrength} onChange={(e) => setGlareStrength(Number(e.target.value))} style={{ width: '100%' }} />
                </label>
                <label className="field__label">
                  Phục hồi chi tiết &amp; màu sau kính: <b>{glareDetail}%</b>
                  <input type="range" min={0} max={100} value={glareDetail} onChange={(e) => setGlareDetail(Number(e.target.value))} style={{ width: '100%' }} />
                </label>
                <button type="button" className="btn btn--primary" disabled={busy} onClick={runGlareRemoval}>
                  <IconSparkles size={13} /> {busy ? 'Đang khử lóa…' : 'Khử phản chiếu & Lóa kính'}
                </button>
              </div>
            )}

            {tab === 'restore' && (
              <div className="lumato-tool-box" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <strong style={{ fontSize: 12 }}>Phục Chế Ảnh Cũ &amp; Tô Màu Ảnh Đen Trắng</strong>
                <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: 0 }}>
                  Tự động xóa vết xước/bụi trắng, khử ố vàng phai màu, tăng nét chi tiết khuôn mặt và tùy chọn tô màu tự nhiên cho ảnh đen trắng.
                </p>
                <label className="field__label">
                  Xóa vết xước &amp; bụi ảnh cũ: <b>{scratchRepair}%</b>
                  <input type="range" min={0} max={100} value={scratchRepair} onChange={(e) => setScratchRepair(Number(e.target.value))} style={{ width: '100%' }} />
                </label>
                <label className="field__label">
                  Khử ố vàng &amp; phục hồi tương phản: <b>{deFade}%</b>
                  <input type="range" min={0} max={100} value={deFade} onChange={(e) => setDeFade(Number(e.target.value))} style={{ width: '100%' }} />
                </label>
                <label className="field__label">
                  Phục hồi độ nét &amp; chi tiết: <b>{clarityRestore}%</b>
                  <input type="range" min={0} max={100} value={clarityRestore} onChange={(e) => setClarityRestore(Number(e.target.value))} style={{ width: '100%' }} />
                </label>
                <label className="field__label">
                  Tô màu ảnh đen trắng / Sepia: <b>{colorize}%</b>
                  <input type="range" min={0} max={100} value={colorize} onChange={(e) => setColorize(Number(e.target.value))} style={{ width: '100%' }} />
                </label>
                <button type="button" className="btn btn--primary" disabled={busy} onClick={runOldPhotoRestore}>
                  <IconSparkles size={13} /> {busy ? 'Đang phục chế…' : 'Chạy Phục Chế Ảnh Cũ'}
                </button>
              </div>
            )}

            {tab === 'backdrop' && (
              <div className="lumato-tool-box" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 12 }}>Thay Phông Studio &amp; Hòa Ánh Sáng</strong>
                  <button type="button" className="btn" style={{ height: 24, fontSize: 10.5 }} onClick={() => bgInputRef.current?.click()}>
                    + Chọn ảnh phông từ máy
                  </button>
                  <input
                    ref={bgInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      void handleUploadCustomBackdrop(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                </div>
                {customBackdropName && (
                  <div style={{ fontSize: 10.5, color: 'var(--accent-text)' }}>
                    Phông đang dùng từ máy: <b>{customBackdropName}</b>
                  </div>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                  {STUDIO_BACKDROPS.map((bp) => (
                    <button
                      key={bp.id}
                      type="button"
                      className={`lumato-preset-card${selectedBackdropId === bp.id ? ' lumato-preset-card--active' : ''}`}
                      style={{ padding: 5, textAlign: 'center' }}
                      onClick={() => {
                        setSelectedBackdropId(bp.id)
                        setCustomBackdrop(null)
                        setCustomBackdropName('')
                        runBackdropSwap(bp)
                      }}
                    >
                      <div style={{ height: 32, borderRadius: 4, background: bp.preview, marginBottom: 4 }} />
                      <strong style={{ fontSize: 9.5, display: 'block' }}>{bp.name}</strong>
                    </button>
                  ))}
                </div>
                <label className="field__label">
                  Độ nhạy tách nền chủ thể: <b>{matteSensitivity}</b>
                  <input type="range" min={12} max={80} value={matteSensitivity} onChange={(e) => setMatteSensitivity(Number(e.target.value))} style={{ width: '100%' }} />
                </label>
                <label className="field__label">
                  Hòa ánh sáng chủ thể khớp nền mới: <b>{harmonize}%</b>
                  <input type="range" min={0} max={100} value={harmonize} onChange={(e) => setHarmonize(Number(e.target.value))} style={{ width: '100%' }} />
                </label>
                {customBackdrop && (
                  <label className="field__label">
                    Độ mờ phông nền (Bokeh): <b>{bgBlur}</b>
                    <input type="range" min={0} max={40} value={bgBlur} onChange={(e) => setBgBlur(Number(e.target.value))} style={{ width: '100%' }} />
                  </label>
                )}
                <button type="button" className="btn btn--primary" disabled={busy} onClick={() => runBackdropSwap()}>
                  <IconSparkles size={13} /> {busy ? 'Đang tách nền & hòa sáng…' : 'Áp dụng Phông Nền Mới'}
                </button>
              </div>
            )}

            <div className="ai-footer" style={{ marginTop: 12 }}>
              <div style={{ flex: 1 }} />
              <button className="btn" disabled={saving} onClick={onClose}>
                Đóng
              </button>
              <button className="btn btn--primary" disabled={saving || busy} onClick={() => void applyAndSave()}>
                <IconCheck size={14} /> {saving ? 'Đang lưu vào ảnh…' : 'Áp dụng vào ảnh'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
