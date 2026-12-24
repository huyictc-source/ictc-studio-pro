import { useEffect, useMemo, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { DEFAULT_ADJUSTMENTS } from '../types/adjustments'
import { cloneGrade } from '../types/grade'
import { Renderer } from '../engine/Renderer'
import { workingSpace } from '../lib/colorSpace'
import { resolveRetouchedBitmap, type FaceRetouchLayer } from '../lib/retouchLayer'
import {
  AI_INTENSITY_SCALE,
  runAiPixelScan,
  scaleProposal,
  type AiMasterIntensity,
  type AiProposal,
  type AiScanResult,
} from '../lib/aiSmartScan'
import { IconCheck, IconClose, IconSparkles } from './icons'

const PREVIEW_MAX_EDGE = 760

export function AiScanOverlay({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const currentEdit = useEditor((s) => s.edit)
  const [scanning, setScanning] = useState(true)
  const [stage, setStage] = useState(1)
  const [stageText, setStageText] = useState('Khởi tạo bộ phân tích ảnh chuyên sâu AI…')
  const [result, setResult] = useState<AiScanResult | null>(null)
  const [selectedId, setSelectedId] = useState('ai_natural_premium')
  const [intensity, setIntensity] = useState<AiMasterIntensity>('natural')
  const [applyFaceAi, setApplyFaceAi] = useState(true)
  const [preserveIdentity, setPreserveIdentity] = useState(true)
  const [gentleMode, setGentleMode] = useState(false)
  const [lockedFaces, setLockedFaces] = useState<number[]>([])
  const [compareOrig, setCompareOrig] = useState(false)
  const [applying, setApplying] = useState(false)

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const baseBitmapRef = useRef<ImageBitmap | null>(null)

  useEffect(() => {
    if (!image) return
    let cancelled = false

    const scale = Math.min(1, PREVIEW_MAX_EDGE / Math.max(image.bitmap.width, image.bitmap.height, 1))
    const pw = Math.max(1, Math.round(image.bitmap.width * scale))
    const ph = Math.max(1, Math.round(image.bitmap.height * scale))

    void (async () => {
      const scaledBmp = await createImageBitmap(image.bitmap, {
        resizeWidth: pw,
        resizeHeight: ph,
        resizeQuality: 'high',
      })
      if (cancelled) {
        scaledBmp.close()
        return
      }
      baseBitmapRef.current?.close()
      baseBitmapRef.current = scaledBmp

      if (previewCanvasRef.current) {
        previewCanvasRef.current.width = pw
        previewCanvasRef.current.height = ph
        previewCanvasRef.current.getContext('2d')!.drawImage(scaledBmp, 0, 0)
      }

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
      baseBitmapRef.current?.close()
      baseBitmapRef.current = null
    }
  }, [image])

  const selectedProposal: AiProposal | null =
    result?.proposals.find((p) => p.id === selectedId) ?? result?.proposals[0] ?? null

  const scaled = useMemo(
    () => (selectedProposal ? scaleProposal(selectedProposal, intensity) : null),
    [selectedProposal, intensity],
  )

  const buildPreviewLayer = (): FaceRetouchLayer | null => {
    if (!applyFaceAi || !scaled?.faceBeauty || !result || result.telemetry.faces.length === 0) return null
    return {
      options: { ...scaled.faceBeauty, showMesh: false },
      faces: result.telemetry.faces,
      lockedFaceIndices: lockedFaces,
      preserveIdentity,
      gentleMode,
    }
  }

  // Render live preview using the EXACT same pipeline, working color space & user geometry as main canvas & export
  useEffect(() => {
    const out = previewCanvasRef.current
    const baseBmp = baseBitmapRef.current
    if (!image || !out || !baseBmp) return

    if (scanning || compareOrig || !scaled || !result) {
      out.width = baseBmp.width
      out.height = baseBmp.height
      out.getContext('2d')!.drawImage(baseBmp, 0, 0)
      return
    }

    let cancelled = false
    void (async () => {
      const layer = buildPreviewLayer()
      const resolved = await resolveRetouchedBitmap(baseBmp, layer)
      if (cancelled) {
        if (resolved.isOwned) resolved.bitmap.close()
        return
      }
      const glCanvas = document.createElement('canvas')
      glCanvas.width = baseBmp.width
      glCanvas.height = baseBmp.height
      let renderer: Renderer | null = null
      try {
        renderer = new Renderer(glCanvas, workingSpace())
        renderer.setImage(resolved.bitmap)
        renderer.render(
          {
            adjustments: { ...DEFAULT_ADJUSTMENTS, ...scaled.adjustments },
            grade: cloneGrade(currentEdit.grade),
            geometry: currentEdit.geometry,
            faceRetouch: layer,
          },
          baseBmp.width,
          baseBmp.height,
        )
        out.width = baseBmp.width
        out.height = baseBmp.height
        out.getContext('2d')!.drawImage(glCanvas, 0, 0)
      } finally {
        renderer?.dispose()
        const gl = glCanvas.getContext('webgl2') as WebGL2RenderingContext | null
        gl?.getExtension('WEBGL_lose_context')?.loseContext()
        if (resolved.isOwned) resolved.bitmap.close()
      }
    })()

    return () => {
      cancelled = true
    }
  }, [image, scanning, compareOrig, scaled, applyFaceAi, preserveIdentity, gentleMode, lockedFaces, result, currentEdit.grade, currentEdit.geometry])

  // 100% NON-DESTRUCTIVE APPLY: never bakes a PNG or calls openFile() — 1x Undo restores everything!
  const applyProposal = () => {
    if (!image || !selectedProposal || !scaled || !result || applying) return
    setApplying(true)
    try {
      const layer = buildPreviewLayer()
      useEditor.getState().commit(
        {
          adjustments: { ...DEFAULT_ADJUSTMENTS, ...scaled.adjustments },
          faceRetouch: layer,
        },
        { kind: 'text', text: `AI Auto Master: ${selectedProposal.title} (${AI_INTENSITY_SCALE[intensity].label})` },
      )
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã áp dụng không phá hủy "${selectedProposal.title}"${layer ? ` + AI 468 điểm (${result.telemetry.faceCount - lockedFaces.length}/${result.telemetry.faceCount} khuôn mặt)` : ''}. Bấm Ctrl+Z để hoàn tác 1 bước.`,
      })
      onClose()
    } finally {
      setApplying(false)
    }
  }

  const toggleLockFace = (idx: number) => {
    setLockedFaces((prev) => (prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]))
  }

  const analysis = result?.telemetry.analysis

  return (
    <div className="backdrop" onClick={() => !applying && !scanning && onClose()}>
      <div
        className="dialog studio-modal ai-scan-modal"
        role="dialog"
        aria-modal="true"
        aria-label="AI Phân Tích Chuyên Sâu & AI Auto Master v4.0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <IconSparkles size={16} /> AI Phân Tích Chuyên Sâu & Auto Master v4.0 (Không Phá Hủy · 100% Cục Bộ)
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

        <div className="dialog__body studio-modal__grid" style={{ gridTemplateColumns: '1.1fr 1.05fr' }}>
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
              {!scanning && analysis && !compareOrig && (
                <div className="ai-scan-badge-top">
                  {analysis.faceStatus === 'detected'
                    ? `✓ AI 468 điểm (${analysis.faces.length} mặt) · ${analysis.sceneLabel}`
                    : analysis.faceStatus === 'error'
                      ? `⚠ Lỗi mô hình khuôn mặt · ${analysis.sceneLabel}`
                      : `✓ ${analysis.sceneLabel}`}
                </div>
              )}
            </div>

            {!scanning && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  className={`btn${compareOrig ? ' btn--active' : ''}`}
                  onPointerDown={() => setCompareOrig(true)}
                  onPointerUp={() => setCompareOrig(false)}
                  onPointerLeave={() => setCompareOrig(false)}
                >
                  Giữ so sánh ảnh gốc
                </button>
                {result && result.telemetry.faceCount > 0 && (
                  <>
                    <label className="ai-check">
                      <input type="checkbox" checked={applyFaceAi} onChange={(e) => setApplyFaceAi(e.target.checked)} />
                      <span>Làm đẹp khuôn mặt AI</span>
                    </label>
                    <label className="ai-check" title="Khóa cấu trúc mặt, giữ lỗ chân lông & nốt đặc trưng">
                      <input
                        type="checkbox"
                        checked={preserveIdentity}
                        disabled={!applyFaceAi}
                        onChange={(e) => setPreserveIdentity(e.target.checked)}
                      />
                      <span>Bảo vệ diện mạo gốc</span>
                    </label>
                    <label className="ai-check" title="Chế độ cực nhẹ cho trẻ em & người cao tuổi">
                      <input
                        type="checkbox"
                        checked={gentleMode}
                        disabled={!applyFaceAi}
                        onChange={(e) => setGentleMode(e.target.checked)}
                      />
                      <span>Nhẹ cho trẻ em/người lớn tuổi</span>
                    </label>
                  </>
                )}
              </div>
            )}

            {!scanning && result && result.telemetry.faceCount > 1 && applyFaceAi && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
                {result.telemetry.faces.map((_, idx) => {
                  const isLocked = lockedFaces.includes(idx)
                  return (
                    <button
                      key={idx}
                      type="button"
                      className={`btn${isLocked ? '' : ' btn--active'}`}
                      style={{ height: 22, padding: '0 8px', fontSize: 10.5 }}
                      onClick={() => toggleLockFace(idx)}
                      title="Bấm để khóa/mở khóa xử lý khuôn mặt này"
                    >
                      {isLocked ? `🔒 Mặt #${idx + 1} (Giữ gốc)` : `✓ Mặt #${idx + 1}`}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="studio-modal__controls" style={{ maxHeight: 540, overflowY: 'auto' }}>
            {scanning ? (
              <div className="lumato-tool-box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <strong style={{ fontSize: 13, color: 'var(--text)' }}>
                  Đang phân tích ảnh thực tế (không độ trễ giả)…
                </strong>
                {[
                  [1, 'Đo ánh sáng tuyến tính, phân vị P1–P99 & cháy sáng từng kênh R/G/B'],
                  [2, 'Đo độ nét Laplacian, nhiễu sáng/màu & nén JPEG ở độ phân giải gốc 1:1'],
                  [3, 'Nhận diện lưới AI 468 điểm khuôn mặt & đo ngược sáng từng mặt'],
                  [4, 'Tổng hợp phương án AI Auto Master thích ứng theo ảnh'],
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
            ) : result && analysis ? (
              <>
                <div className="lumato-tool-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <strong style={{ fontSize: 12, color: 'var(--text)' }}>
                      Điểm đo thực tế: {analysis.quality.overall}/100 · {analysis.sceneLabel}
                    </strong>
                    <span className="version-badge">{(analysis.totalPixels / 1_000_000).toFixed(1)} MP · {analysis.dynamicRangeStops} EV</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, fontSize: 10.5, marginBottom: 6, color: 'var(--text-muted)' }}>
                    <span>Sáng: <b>{analysis.quality.lighting}</b></span>
                    <span>Màu: <b>{analysis.quality.color}</b></span>
                    <span>Nét 1:1: <b>{analysis.quality.sharpness}</b></span>
                    <span>Nhiễu: <b>{analysis.quality.noise}</b></span>
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-faint)', marginBottom: 6 }}>
                    {analysis.quality.formulaNote}
                  </div>
                  {analysis.issues.length > 0 ? (
                    <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.55 }}>
                      {analysis.issues.slice(0, 4).map((iss) => (
                        <li key={iss.id}>
                          <strong style={{ color: iss.severity === 'high' ? '#fca5a5' : 'var(--text)' }}>{iss.title}</strong> ({iss.region}) — {iss.recommendation}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p style={{ margin: 0, fontSize: 11, color: '#86efac' }}>
                      Ảnh gốc cân bằng tốt về ánh sáng, màu sắc và độ nét.
                    </p>
                  )}
                </div>

                <div className="ai-row">
                  <label className="field__label">Mức độ xử lý AI:</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
                    {(Object.keys(AI_INTENSITY_SCALE) as AiMasterIntensity[]).map((key) => (
                      <button
                        key={key}
                        type="button"
                        className={`btn${intensity === key ? ' btn--active' : ''}`}
                        style={{ height: 26, fontSize: 10.5, padding: '0 6px' }}
                        onClick={() => setIntensity(key)}
                      >
                        {AI_INTENSITY_SCALE[key].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="ai-row">
                  <label className="field__label">Phương án AI Auto Master phù hợp với ảnh này:</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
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
                    onClick={applyProposal}
                  >
                    <IconCheck size={14} /> {applying ? 'Đang áp dụng…' : 'Áp dụng không phá hủy'}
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
