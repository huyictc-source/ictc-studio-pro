import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { downloadBlob, renderToBlob } from '../lib/export'
import {
  BG_COLORS,
  ID_PHOTO_PRESETS,
  composePrintSheet,
  renderIdPhotoCrop,
  replaceBackgroundOnCanvas,
} from '../lib/idPhoto'
import { ID_ATTIRES, drawIdAttire, type IdAttireId } from '../lib/idAttire'

const PREVIEW_MAX_EDGE = 720

function canvasToBlob(canvas: HTMLCanvasElement, type: 'image/png' | 'image/jpeg'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Không thể xuất ảnh thẻ.'))),
      type,
      type === 'image/jpeg' ? 0.96 : undefined,
    )
  })
}

export function IdPhotoDialog({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const [presetId, setPresetId] = useState(ID_PHOTO_PRESETS[0].id)
  const [bgHex, setBgHex] = useState<string | null>('#2274c7')
  const [sensitivity, setSensitivity] = useState(34)
  const [feather, setFeather] = useState(48)
  const [despill, setDespill] = useState(55)
  const [zoom, setZoom] = useState(1.08)
  const [offsetX, setOffsetX] = useState(0)
  const [offsetY, setOffsetY] = useState(-0.08)
  const [attire, setAttire] = useState<IdAttireId>('none')
  const [attireOffsetY, setAttireOffsetY] = useState(0)
  const [attireScale, setAttireScale] = useState(100)
  const [showGuide, setShowGuide] = useState(true)
  const [busy, setBusy] = useState(false)

  const gradedCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const previewResultRef = useRef<HTMLCanvasElement | null>(null)

  const preset = ID_PHOTO_PRESETS.find((p) => p.id === presetId) ?? ID_PHOTO_PRESETS[0]

  // Prepare a graded preview copy of the current photo so ID photo includes user's retouch/color.
  useEffect(() => {
    if (!image) return
    let cancelled = false
    void (async () => {
      const edit = useEditor.getState().edit
      const blob = await renderToBlob(image.bitmap, edit, {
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
      gradedCanvasRef.current = c
      drawPreview()
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image])

  const drawPreview = () => {
    const src = gradedCanvasRef.current
    const out = previewCanvasRef.current
    if (!src || !out) return

    const matted = (previewResultRef.current ??= document.createElement('canvas'))
    replaceBackgroundOnCanvas(src, matted, {
      sensitivity,
      feather,
      despill,
      bgColor: bgHex,
    })

    const cropped = renderIdPhotoCrop(matted, preset, zoom, offsetX, offsetY)
    out.width = cropped.width
    out.height = cropped.height
    const ctx = out.getContext('2d')!
    ctx.clearRect(0, 0, out.width, out.height)
    ctx.drawImage(cropped, 0, 0)
    if (attire !== 'none') {
      drawIdAttire(ctx, out.width, out.height, {
        attire,
        offsetY: attireOffsetY,
        scale: attireScale,
      })
    }

    if (showGuide) {
      ctx.save()
      ctx.strokeStyle = 'rgba(216, 185, 138, 0.85)'
      ctx.lineWidth = Math.max(2, out.width * 0.005)
      ctx.setLineDash([8, 6])
      // Head oval guide
      ctx.beginPath()
      ctx.ellipse(out.width * 0.5, out.height * 0.42, out.width * 0.24, out.height * 0.27, 0, 0, Math.PI * 2)
      ctx.stroke()
      // Eye line
      ctx.beginPath()
      ctx.moveTo(out.width * 0.15, out.height * 0.42)
      ctx.lineTo(out.width * 0.85, out.height * 0.42)
      ctx.stroke()
      // Shoulder line
      ctx.beginPath()
      ctx.moveTo(out.width * 0.1, out.height * 0.78)
      ctx.lineTo(out.width * 0.9, out.height * 0.78)
      ctx.stroke()
      ctx.restore()
    }
  }

  useEffect(() => {
    drawPreview()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetId, bgHex, sensitivity, feather, despill, zoom, offsetX, offsetY, attire, attireOffsetY, attireScale, showGuide])

  const buildFullResIdCanvas = async (): Promise<HTMLCanvasElement> => {
    const current = useEditor.getState().image!
    const edit = useEditor.getState().edit
    const blob = await renderToBlob(current.bitmap, edit, {
      format: 'image/png',
      quality: 1,
      maxEdge: 2200,
      colorSpace: 'srgb',
    })
    const bmp = await createImageBitmap(blob)
    const src = document.createElement('canvas')
    src.width = bmp.width
    src.height = bmp.height
    src.getContext('2d')!.drawImage(bmp, 0, 0)
    bmp.close()

    const matted = document.createElement('canvas')
    replaceBackgroundOnCanvas(src, matted, {
      sensitivity,
      feather,
      despill,
      bgColor: bgHex,
    })
    const out = renderIdPhotoCrop(matted, preset, zoom, offsetX, offsetY)
    if (attire !== 'none') {
      drawIdAttire(out.getContext('2d')!, out.width, out.height, {
        attire,
        offsetY: attireOffsetY,
        scale: attireScale,
      })
    }
    return out
  }

  const exportSingle = async () => {
    if (!image || busy) return
    setBusy(true)
    try {
      const idCanvas = await buildFullResIdCanvas()
      const isPng = bgHex === null
      const blob = await canvasToBlob(idCanvas, isPng ? 'image/png' : 'image/jpeg')
      downloadBlob(blob, `${image.name}-${preset.id}-300DPI.${isPng ? 'png' : 'jpg'}`)
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã lưu ${preset.name} (${idCanvas.width}×${idCanvas.height} px · 300 DPI).`,
      })
    } finally {
      setBusy(false)
    }
  }

  const exportSheet = async () => {
    if (!image || busy) return
    setBusy(true)
    try {
      const idCanvas = await buildFullResIdCanvas()
      const sheet = composePrintSheet(idCanvas, preset)
      const blob = await canvasToBlob(sheet, 'image/jpeg')
      downloadBlob(blob, `${image.name}-To-in-10x15-${preset.id}.jpg`)
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã xuất tờ ghép in 10×15 cm (${preset.sheetCols * preset.sheetRows} ảnh ${preset.name} · 300 DPI).`,
      })
    } finally {
      setBusy(false)
    }
  }

  const applyToEditor = async () => {
    if (!image || busy) return
    setBusy(true)
    try {
      const idCanvas = await buildFullResIdCanvas()
      const blob = await canvasToBlob(idCanvas, 'image/png')
      const file = new File([blob], `${image.name}-${preset.id}.png`, { type: 'image/png' })
      await useEditor.getState().openFile(file)
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã áp dụng ảnh thẻ ${preset.name} vào khung làm việc.`,
      })
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="backdrop" onClick={() => !busy && onClose()}>
      <div
        className="dialog studio-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Studio Ảnh Thẻ & Tách Nền 1 Chạm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">Studio Ảnh Thẻ, Tách Nền & Thay Trang Phục 1 Chạm (300 DPI)</div>
        <div className="dialog__body studio-modal__grid">
          <div className="studio-modal__preview">
            <canvas ref={previewCanvasRef} className="id-canvas" />
            <label className="ai-check" style={{ marginTop: 10 }}>
              <input
                type="checkbox"
                checked={showGuide}
                onChange={(e) => setShowGuide(e.target.checked)}
              />
              <span>Hiện lưới căn đầu / mắt / vai chuẩn ảnh thẻ</span>
            </label>
          </div>

          <div className="studio-modal__controls">
            <div className="ai-row">
              <label className="field__label">1. Khổ ảnh thẻ (300 DPI)</label>
              <select
                className="input"
                value={presetId}
                onChange={(e) => setPresetId(e.target.value)}
              >
                {ID_PHOTO_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · Ghép {p.sheetCols * p.sheetRows} ảnh/tờ 10×15
                  </option>
                ))}
              </select>
            </div>

            <div className="ai-row">
              <label className="field__label">2. Màu phông nền tách tự động</label>
              <div className="bg-swatches">
                {BG_COLORS.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    className={`bg-swatch${bgHex === bg.hex ? ' bg-swatch--active' : ''}`}
                    title={bg.name}
                    style={{ background: bg.swatch }}
                    onClick={() => setBgHex(bg.hex)}
                  />
                ))}
              </div>
              <small className="ai-note">
                Đang chọn: <strong>{BG_COLORS.find((b) => b.hex === bgHex)?.name}</strong>
              </small>
            </div>

            {bgHex !== '__keep__' && (
              <div className="ai-row">
                <label className="field__label">
                  Độ nhạy tách nền: <b>{sensitivity}</b>
                </label>
                <input
                  type="range"
                  min={10}
                  max={85}
                  value={sensitivity}
                  onChange={(e) => setSensitivity(Number(e.target.value))}
                />

                <label className="field__label">
                  Làm mềm viền tóc: <b>{feather}%</b>
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={feather}
                  onChange={(e) => setFeather(Number(e.target.value))}
                />

                <label className="field__label">
                  Khử ám màu nền cũ quanh tóc: <b>{despill}%</b>
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={despill}
                  onChange={(e) => setDespill(Number(e.target.value))}
                />
              </div>
            )}

            <div className="ai-row">
              <label className="field__label">3. Thay trang phục ảnh thẻ 1 chạm</label>
              <div className="family-list" style={{ marginBottom: 4 }}>
                {ID_ATTIRES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={attire === item.id ? 'selected' : ''}
                    onClick={() => setAttire(item.id)}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
              {attire !== 'none' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <label className="field__label" style={{ margin: 0 }}>
                    Cao/thấp cổ áo: <b>{attireOffsetY}%</b>
                    <input
                      type="range"
                      min={-25}
                      max={25}
                      style={{ width: '100%' }}
                      value={attireOffsetY}
                      onChange={(e) => setAttireOffsetY(Number(e.target.value))}
                    />
                  </label>
                  <label className="field__label" style={{ margin: 0 }}>
                    Cỡ vai áo: <b>{attireScale}%</b>
                    <input
                      type="range"
                      min={70}
                      max={135}
                      style={{ width: '100%' }}
                      value={attireScale}
                      onChange={(e) => setAttireScale(Number(e.target.value))}
                    />
                  </label>
                </div>
              )}
            </div>

            <div className="ai-row">
              <label className="field__label">
                Thu phóng khuôn mặt: <b>{Math.round(zoom * 100)}%</b>
              </label>
              <input
                type="range"
                min={100}
                max={240}
                value={Math.round(zoom * 100)}
                onChange={(e) => setZoom(Number(e.target.value) / 100)}
              />

              <label className="field__label">
                Dịch ngang / dọc: <b>{Math.round(offsetX * 100)}% / {Math.round(offsetY * 100)}%</b>
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={Math.round(offsetX * 100)}
                  onChange={(e) => setOffsetX(Number(e.target.value) / 100)}
                />
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={Math.round(offsetY * 100)}
                  onChange={(e) => setOffsetY(Number(e.target.value) / 100)}
                />
              </div>
            </div>

            <div className="ai-footer" style={{ flexWrap: 'wrap' }}>
              <button className="btn" disabled={busy} onClick={() => void applyToEditor()}>
                Đưa vào khung chỉnh
              </button>
              <button className="btn" disabled={busy} onClick={() => void exportSingle()}>
                Lưu 1 ảnh đơn
              </button>
              <button className="btn btn--primary" disabled={busy} onClick={() => void exportSheet()}>
                {busy ? 'Đang xuất…' : `Xuất tờ in 10×15 (${preset.sheetCols * preset.sheetRows} ảnh)`}
              </button>
              <button className="btn" disabled={busy} onClick={onClose}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
