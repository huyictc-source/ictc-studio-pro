import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { ACCEPTED_FILE_TYPES, decodeBlob } from '../lib/decode'
import { renderToBlob } from '../lib/export'
import { SKY_PRESETS, applySkyReplacement } from '../lib/skyReplace'

const PREVIEW_EDGE = 760

export function SkyReplaceDialog({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const [presetId, setPresetId] = useState(SKY_PRESETS[0].id)
  const [sensitivity, setSensitivity] = useState(46)
  const [horizonLimit, setHorizonLimit] = useState(65)
  const [feather, setFeather] = useState(60)
  const [relight, setRelight] = useState(35)
  const [opacity, setOpacity] = useState(92)
  const [customSkyName, setCustomSkyName] = useState('')
  const [busy, setBusy] = useState(false)

  const srcCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const customSkyRef = useRef<HTMLCanvasElement | null>(null)
  const skyInputRef = useRef<HTMLInputElement | null>(null)

  const preset = SKY_PRESETS.find((p) => p.id === presetId) ?? SKY_PRESETS[0]

  useEffect(() => {
    if (!image) return
    let cancelled = false
    void (async () => {
      const edit = useEditor.getState().edit
      const blob = await renderToBlob(image.bitmap, edit, {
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
      draw()
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image])

  const draw = () => {
    if (!srcCanvasRef.current || !previewCanvasRef.current) return
    applySkyReplacement(srcCanvasRef.current, previewCanvasRef.current, {
      preset,
      customSky: customSkyRef.current,
      sensitivity,
      horizonLimit,
      feather,
      relight,
      opacity,
    })
  }

  useEffect(() => {
    draw()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetId, sensitivity, horizonLimit, feather, relight, opacity, customSkyName])

  const loadCustomSky = async (file: File) => {
    try {
      const decoded = await decodeBlob(file, file.name)
      const c = document.createElement('canvas')
      c.width = decoded.bitmap.width
      c.height = decoded.bitmap.height
      c.getContext('2d')!.drawImage(decoded.bitmap, 0, 0)
      decoded.bitmap.close()
      customSkyRef.current = c
      setCustomSkyName(file.name)
    } catch {
      useEditor.getState().notify({ kind: 'error', message: 'Không đọc được ảnh bầu trời tùy chỉnh.' })
    }
  }

  const applyToImage = async () => {
    if (!image || busy) return
    setBusy(true)
    const state = useEditor.getState()
    const savedAdjustments = structuredClone(state.edit.adjustments)
    const savedGrade = structuredClone(state.edit.grade)
    try {
      const fullCanvas = document.createElement('canvas')
      fullCanvas.width = image.bitmap.width
      fullCanvas.height = image.bitmap.height
      fullCanvas.getContext('2d')!.drawImage(image.bitmap, 0, 0)

      const out = document.createElement('canvas')
      applySkyReplacement(fullCanvas, out, {
        preset,
        customSky: customSkyRef.current,
        sensitivity,
        horizonLimit,
        feather,
        relight,
        opacity,
      })

      const blob = await new Promise<Blob>((resolve, reject) => {
        out.toBlob((b) => (b ? resolve(b) : reject(new Error('Xuất ảnh thất bại.'))), 'image/png')
      })
      const file = new File([blob], `${image.name}-Sky.png`, { type: 'image/png' })
      await useEditor.getState().openFile(file)
      useEditor.getState().commit(
        { adjustments: savedAdjustments, grade: savedGrade },
        { kind: 'text', text: `Thay bầu trời: ${customSkyName || preset.name}` },
      )
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã thay bầu trời "${customSkyName || preset.name}" và cân ánh sáng tiền cảnh.`,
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
        aria-label="Thay Bầu Trời & Hòa Ánh Sáng"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">☁ Thay Bầu Trời & Hòa Ánh Sáng Tiền Cảnh (ICTC Sky Engine)</div>
        <div className="dialog__body studio-modal__grid">
          <div className="studio-modal__preview">
            <canvas ref={previewCanvasRef} className="id-canvas" />
            <p className="ai-note" style={{ marginTop: 8 }}>
              Tự động tách vùng trời từ đỉnh ảnh và hòa màu ánh sáng tiền cảnh theo bầu trời mới.
            </p>
          </div>

          <div className="studio-modal__controls">
            <div className="ai-row">
              <label className="field__label">1. Chọn bầu trời có sẵn hoặc nạp ảnh từ máy</label>
              <div className="sky-grid">
                {SKY_PRESETS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`sky-card${!customSkyName && presetId === s.id ? ' sky-card--active' : ''}`}
                    onClick={() => {
                      customSkyRef.current = null
                      setCustomSkyName('')
                      setPresetId(s.id)
                    }}
                  >
                    <span className="sky-card__swatch" style={{ background: s.swatch }} />
                    <small>{s.name}</small>
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <button type="button" className="btn" onClick={() => skyInputRef.current?.click()}>
                  + Nạp ảnh bầu trời từ máy
                </button>
                {customSkyName && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      customSkyRef.current = null
                      setCustomSkyName('')
                    }}
                  >
                    Gỡ ({customSkyName.slice(0, 14)})
                  </button>
                )}
              </div>
              <input
                ref={skyInputRef}
                type="file"
                hidden
                accept={ACCEPTED_FILE_TYPES}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void loadCustomSky(f)
                  e.target.value = ''
                }}
              />
            </div>

            <div className="ai-row">
              <label className="field__label">
                Độ nhạy tách trời: <b>{sensitivity}%</b>
              </label>
              <input
                type="range"
                min={15}
                max={85}
                value={sensitivity}
                onChange={(e) => setSensitivity(Number(e.target.value))}
              />

              <label className="field__label">
                Vị trí đường chân trời: <b>{horizonLimit}%</b>
              </label>
              <input
                type="range"
                min={25}
                max={88}
                value={horizonLimit}
                onChange={(e) => setHorizonLimit(Number(e.target.value))}
              />

              <label className="field__label">
                Làm mềm viền cây / mái nhà: <b>{feather}%</b>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={feather}
                onChange={(e) => setFeather(Number(e.target.value))}
              />

              <label className="field__label">
                Hòa ánh sáng tiền cảnh (Relight): <b>{relight}%</b>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={relight}
                onChange={(e) => setRelight(Number(e.target.value))}
              />

              <label className="field__label">
                Cường độ bầu trời mới: <b>{opacity}%</b>
              </label>
              <input
                type="range"
                min={15}
                max={100}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
              />
            </div>

            <div className="ai-footer">
              <div style={{ flex: 1 }} />
              <button className="btn" disabled={busy} onClick={onClose}>
                Đóng
              </button>
              <button className="btn btn--primary" disabled={busy} onClick={() => void applyToImage()}>
                {busy ? 'Đang áp dụng…' : 'Áp dụng bầu trời'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
