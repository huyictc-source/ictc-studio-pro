import { useEffect, useMemo, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { DEFAULT_ADJUSTMENTS } from '../types/adjustments'
import { cloneGrade } from '../types/grade'
import { Renderer } from '../engine/Renderer'
import { workingSpace } from '../lib/colorSpace'
import { resolveRetouchedBitmap, type FaceRetouchLayer } from '../lib/retouchLayer'
import {
  AI_INTENSITY_SCALE,
  scaleProposal,
  type AiMasterIntensity,
} from '../lib/aiSmartScan'
import {
  runDeepAiReasoning,
  type DeepProposal,
  type DeepReasoningResult,
} from '../lib/aiDeepEngine'
import { IconCheck, IconClose, IconSparkles } from './icons'

const PREVIEW_MAX_EDGE = 760

export function AiScanOverlay({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const currentEdit = useEditor((s) => s.edit)
  const [scanning, setScanning] = useState(true)
  const [stage, setStage] = useState(1)
  const [stageText, setStageText] = useState('Khởi tạo lõi AI Suy Tính & Mô Phỏng GPU 5 giai đoạn…')
  const [result, setResult] = useState<DeepReasoningResult | null>(null)
  const [selectedId, setSelectedId] = useState('')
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

      const scanRes = await runDeepAiReasoning(image.bitmap, (st, txt) => {
        if (!cancelled) {
          setStage(st)
          setStageText(txt)
        }
      })
      if (cancelled) return
      setResult(scanRes)
      setSelectedId(scanRes.proposals[0]?.id ?? '')
      setScanning(false)
    })()

    return () => {
      cancelled = true
      baseBitmapRef.current?.close()
      baseBitmapRef.current = null
    }
  }, [image])

  const selectedProposal: DeepProposal | null =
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
        { kind: 'text', text: `AI Deep Master: ${selectedProposal.title} (${AI_INTENSITY_SCALE[intensity].label})` },
      )
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã áp dụng không phá hủy "${selectedProposal.title}" (${selectedProposal.metrics.verifiedScore}/100đ kiểm chứng GPU). Bấm Ctrl+Z để hoàn tác 1 bước.`,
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
        aria-label="AI Suy Tính Chuyên Sâu & Kiểm Chứng GPU (Lightroom · Remini · VSCO)"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <IconSparkles size={16} /> AI Suy Tính Chuyên Sâu & Kiểm Chứng GPU 5 Vòng (Lightroom · Remini · VSCO)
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

        <div className="dialog__body studio-modal__grid" style={{ gridTemplateColumns: '1.08fr 1.12fr' }}>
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
                    : `✓ ${analysis.sceneLabel}${result?.spatial.brightBackgroundTrap ? ' · Đã chống bẫy nền sáng' : ''}`}
                </div>
              )}
            </div>

            {!scanning && selectedProposal && (
              <div
                style={{
                  marginTop: 8,
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(5, 1fr)',
                  gap: 6,
                  fontSize: 10.2,
                  textAlign: 'center',
                }}
              >
                <div>
                  <span style={{ color: 'var(--text-faint)', display: 'block' }}>Sáng chủ thể</span>
                  <b>{selectedProposal.metrics.beforeSubjectPct}% → {selectedProposal.metrics.afterSubjectPct}%</b>
                </div>
                <div>
                  <span style={{ color: 'var(--text-faint)', display: 'block' }}>Lớp sương mù</span>
                  <b>{selectedProposal.metrics.beforeHazePct}% → {selectedProposal.metrics.afterHazePct}%</b>
                </div>
                <div>
                  <span style={{ color: 'var(--text-faint)', display: 'block' }}>Cháy sáng</span>
                  <b>{selectedProposal.metrics.beforeClipPct}% → {selectedProposal.metrics.afterClipPct}%</b>
                </div>
                <div>
                  <span style={{ color: 'var(--text-faint)', display: 'block' }}>Vi chi tiết</span>
                  <b>{selectedProposal.metrics.beforeMicroContrast} → {selectedProposal.metrics.afterMicroContrast}</b>
                </div>
                <div>
                  <span style={{ color: 'var(--text-faint)', display: 'block' }}>Tông da</span>
                  <b style={{ color: selectedProposal.metrics.skinCastWarning === 'none' ? '#22c55e' : '#f59e0b' }}>
                    {selectedProposal.metrics.skinHueDeg}° {selectedProposal.metrics.skinCastWarning === 'none' ? '✓' : '⚠'}
                  </b>
                </div>
              </div>
            )}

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
                    <label className="ai-check">
                      <input
                        type="checkbox"
                        checked={preserveIdentity}
                        disabled={!applyFaceAi}
                        onChange={(e) => setPreserveIdentity(e.target.checked)}
                      />
                      <span>Bảo vệ diện mạo gốc</span>
                    </label>
                    <label className="ai-check">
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
                    >
                      {isLocked ? `🔒 Mặt #${idx + 1} (Giữ gốc)` : `✓ Mặt #${idx + 1}`}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="studio-modal__controls" style={{ maxHeight: 560, overflowY: 'auto' }}>
            {scanning ? (
              <div className="lumato-tool-box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <strong style={{ fontSize: 13, color: 'var(--text)' }}>
                  AI đang phân tích đa vùng &amp; dựng thử kiểm chứng trên GPU…
                </strong>
                {[
                  [1, 'Đo ánh sáng tuyến tính & ma trận 25 vùng (tách chủ thể vs nền sáng, Dark-Channel Haze)'],
                  [2, 'Nhận diện khuôn mặt đa tỷ lệ (chống bỏ sót khuôn mặt nhỏ trên ảnh nhóm 24MP)'],
                  [3, 'Tổng hợp 4 chiến lược: Lightroom Auto · Remini HD · Studio Pro · VSCO Film'],
                  [4, 'Dựng thử từng phương án trên GPU WebGL2 & đọc pixel kiểm chứng'],
                  [5, 'Tự phản biện vòng 2 (sửa tối mặt / cháy sáng / còn mù) & xếp hạng tối ưu'],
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
                      Nhật ký suy tính AI · {analysis.sceneLabel}
                    </strong>
                    <span className="version-badge">{(analysis.totalPixels / 1_000_000).toFixed(1)} MP · {analysis.dynamicRangeStops} EV</span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.55 }}>
                    {result.reasoningTrace.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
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
                  <label className="field__label">4 Phương án đã kiểm chứng trên GPU (xếp hạng từ cao xuống thấp):</label>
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
                          <span className="version-badge" style={{ fontSize: 9 }}>
                            {p.badge} ({p.metrics.verifiedScore}/100)
                          </span>
                        </div>
                        <small>{p.subtitle}</small>
                        <div style={{ fontSize: 10, color: '#93c5fd', marginTop: 4, textAlign: 'left' }}>
                          {p.metrics.reasoning[p.metrics.reasoning.length - 1]}
                        </div>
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
