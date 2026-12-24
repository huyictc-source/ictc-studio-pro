import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { DEFAULT_ADJUSTMENTS } from '../types/adjustments'
import { freshEdit } from '../types/edit'
import { Renderer } from '../engine/Renderer'
import { renderFaceBeauty } from '../lib/faceAi'
import { runAiPixelScan, type AiProposal, type AiScanResult } from '../lib/aiSmartScan'
import { IconCheck, IconClose, IconSparkles } from './icons'

const PREVIEW_MAX_EDGE = 760

export function AiScanOverlay({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const [scanning, setScanning] = useState(true)
  const [stage, setStage] = useState(1)
  const [stageText, setStageText] = useState('Khởi tạo lõi quét điểm ảnh AI…')
  const [result, setResult] = useState<AiScanResult | null>(null)
  const [selectedId, setSelectedId] = useState('ai_clear_natural')
  const [applyFaceAi, setApplyFaceAi] = useState(true)
  const [compareOrig, setCompareOrig] = useState(false)
  const [applying, setApplying] = useState(false)

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (!image) return
    let cancelled = false

    // Draw initial original onto preview canvas immediately so the laser scans over the live photo
    const scale = Math.min(1, PREVIEW_MAX_EDGE / Math.max(image.bitmap.width, image.bitmap.height, 1))
    const pw = Math.max(1, Math.round(image.bitmap.width * scale))
    const ph = Math.max(1, Math.round(image.bitmap.height * scale))
    const base = document.createElement('canvas')
    base.width = pw
    base.height = ph
    base.getContext('2d')!.drawImage(image.bitmap, 0, 0, pw, ph)
    baseCanvasRef.current = base

    if (previewCanvasRef.current) {
      previewCanvasRef.current.width = pw
      previewCanvasRef.current.height = ph
      previewCanvasRef.current.getContext('2d')!.drawImage(base, 0, 0)
    }

    void (async () => {
      const scanRes = await runAiPixelScan(image.bitmap, (st, txt) => {
        if (!cancelled) {
          setStage(st)
          setStageText(txt)
        }
      })
      if (cancelled) return
      setResult(scanRes)
      setSelectedId(scanRes.proposals[0].id)
      setScanning(false)
    })()

    return () => {
      cancelled = true
    }
  }, [image])

  const selectedProposal: AiProposal | null =
    result?.proposals.find((p) => p.id === selectedId) ?? result?.proposals[0] ?? null

  // Render live preview of selected AI proposal (GPU color grade + 468-pt AI face beauty)
  useEffect(() => {
    const out = previewCanvasRef.current
    const base = baseCanvasRef.current
    if (!image || !out || !base) return

    if (scanning || compareOrig || !selectedProposal || !result) {
      out.width = base.width
      out.height = base.height
      const ctx = out.getContext('2d')!
      ctx.drawImage(base, 0, 0)
      return
    }

    let cancelled = false
    void (async () => {
      const work = document.createElement('canvas')
      work.width = base.width
      work.height = base.height
      if (applyFaceAi && selectedProposal.faceBeauty && result.telemetry.faces.length > 0) {
        renderFaceBeauty(base, work, result.telemetry.faces, selectedProposal.faceBeauty)
      } else {
        work.getContext('2d')!.drawImage(base, 0, 0)
      }

      const bmp = await createImageBitmap(work)
      if (cancelled) {
        bmp.close()
        return
      }
      const glCanvas = document.createElement('canvas')
      glCanvas.width = base.width
      glCanvas.height = base.height
      let renderer: Renderer | null = null
      try {
        renderer = new Renderer(glCanvas, 'srgb')
        renderer.setImage(bmp)
        const edit = freshEdit(bmp.width, bmp.height)
        edit.adjustments = { ...DEFAULT_ADJUSTMENTS, ...selectedProposal.adjustments }
        renderer.render(edit, base.width, base.height)
        out.width = base.width
        out.height = base.height
        out.getContext('2d')!.drawImage(glCanvas, 0, 0)
      } finally {
        renderer?.dispose()
        const gl = glCanvas.getContext('webgl2') as WebGL2RenderingContext | null
        gl?.getExtension('WEBGL_lose_context')?.loseContext()
        bmp.close()
      }
    })()

    return () => {
      cancelled = true
    }
  }, [image, scanning, compareOrig, selectedProposal, applyFaceAi, result])

  const applyProposal = async () => {
    if (!image || !selectedProposal || !result || applying) return
    setApplying(true)
    try {
      const nextAdj = {
        ...DEFAULT_ADJUSTMENTS,
        ...selectedProposal.adjustments,
      }
      if (applyFaceAi && selectedProposal.faceBeauty && result.telemetry.faces.length > 0) {
        const fullSrc = document.createElement('canvas')
        fullSrc.width = image.bitmap.width
        fullSrc.height = image.bitmap.height
        fullSrc.getContext('2d')!.drawImage(image.bitmap, 0, 0)
        const fullOut = document.createElement('canvas')
        renderFaceBeauty(fullSrc, fullOut, result.telemetry.faces, {
          ...selectedProposal.faceBeauty,
          showMesh: false,
        })
        const blob = await new Promise<Blob>((resolve, reject) => {
          fullOut.toBlob((b) => (b ? resolve(b) : reject(new Error('Không xuất được ảnh AI.'))), 'image/png')
        })
        const file = new File([blob], `${image.name}.png`, { type: 'image/png' })
        await useEditor.getState().openFile(file)
      }

      useEditor.getState().commit(
        { adjustments: nextAdj },
        { kind: 'text', text: `AI Làm đẹp: ${selectedProposal.title}` },
      )
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã áp dụng phương án "${selectedProposal.title}"${applyFaceAi && result.telemetry.faceCount > 0 ? ` + AI 468 điểm (${result.telemetry.faceCount} khuôn mặt)` : ''}.`,
      })
      onClose()
    } finally {
      setApplying(false)
    }
  }

  return (
    <div className="backdrop" onClick={() => !applying && !scanning && onClose()}>
      <div
        className="dialog studio-modal ai-scan-modal"
        role="dialog"
        aria-modal="true"
        aria-label="AI Quét Điểm Ảnh & Làm Đẹp Thông Minh"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <IconSparkles size={16} /> AI Quét Điểm Ảnh & Đề Xuất Làm Đẹp Thông Minh (100% Cục Bộ)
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
            <div className="ai-scan-stage">
              <canvas ref={previewCanvasRef} className="id-canvas" style={{ maxHeight: 430, display: 'block' }} />
              {scanning && (
                <div className="ai-scan-hud" aria-hidden="true">
                  <div className="ai-scan-grid" />
                  <div className="ai-scan-laser" />
                  <div className="ai-scan-corners" />
                  <div className="ai-scan-readout">
                    <span className="ai-scan-dot" />
                    <span>{stageText}</span>
                  </div>
                </div>
              )}
              {!scanning && result && result.telemetry.faces.length > 0 && !compareOrig && (
                <div className="ai-scan-badge-top">
                  ✓ AI 468 điểm · {result.telemetry.sceneLabel}
                </div>
              )}
            </div>

            {!scanning && (
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  className={`btn${compareOrig ? ' btn--active' : ''}`}
                  onPointerDown={() => setCompareOrig(true)}
                  onPointerUp={() => setCompareOrig(false)}
                  onPointerLeave={() => setCompareOrig(false)}
                >
                  Giữ để so sánh ảnh gốc
                </button>
                {result && result.telemetry.faceCount > 0 && (
                  <label className="ai-check">
                    <input
                      type="checkbox"
                      checked={applyFaceAi}
                      onChange={(e) => setApplyFaceAi(e.target.checked)}
                    />
                    <span>Kèm AI 468 điểm (Xóa mụn, rãnh cười, mắt ánh sao)</span>
                  </label>
                )}
              </div>
            )}
          </div>

          <div className="studio-modal__controls">
            {scanning ? (
              <div className="lumato-tool-box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <strong style={{ fontSize: 13, color: 'var(--text)' }}>
                  Đang phân tích chuyên sâu từng điểm ảnh…
                </strong>
                {[
                  [1, 'Quét ma trận điểm ảnh & độ phân giải'],
                  [2, 'Đo dải động sáng, cân bằng trắng & lớp mù'],
                  [3, 'Nhận diện lưới AI 468 điểm khuôn mặt'],
                  [4, 'Tính toán 3 phương án ảnh đẹp nhất'],
                ].map(([idx, label]) => (
                  <div
                    key={String(idx)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 11.5,
                      color: stage >= Number(idx) ? 'var(--text)' : 'var(--text-faint)',
                    }}
                  >
                    <span style={{ color: stage > Number(idx) ? '#22c55e' : stage === Number(idx) ? 'var(--accent-cyan)' : 'var(--text-faint)' }}>
                      {stage > Number(idx) ? '✓' : stage === Number(idx) ? '◉' : '○'}
                    </span>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            ) : result ? (
              <>
                <div className="lumato-tool-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <strong style={{ fontSize: 12, color: 'var(--text)' }}>Chẩn đoán AI: {result.telemetry.sceneLabel}</strong>
                    <span className="version-badge">{(result.telemetry.totalPixels / 1_000_000).toFixed(1)} MP</span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                    {result.telemetry.diagnostics.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>

                <div className="ai-row">
                  <label className="field__label">Chọn 1 trong 3 phương án AI tối ưu nhất:</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {result.proposals.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`lumato-preset-card${selectedId === p.id ? ' lumato-preset-card--active' : ''}`}
                        onClick={() => setSelectedId(p.id)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <strong>{p.title}</strong>
                          <span className="version-badge" style={{ fontSize: 9 }}>{p.badge}</span>
                        </div>
                        <small>{p.subtitle}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="ai-footer">
                  <div style={{ flex: 1 }} />
                  <button className="btn" disabled={applying} onClick={onClose}>
                    Đóng
                  </button>
                  <button
                    className="btn btn--primary"
                    disabled={applying || !selectedProposal}
                    onClick={() => void applyProposal()}
                  >
                    <IconCheck size={14} /> {applying ? 'Đang áp dụng…' : 'Áp dụng phương án này'}
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
