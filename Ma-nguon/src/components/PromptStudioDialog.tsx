import { useEffect, useMemo, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { Renderer } from '../engine/Renderer'
import { workingSpace } from '../lib/colorSpace'
import { resolveRetouchedBitmap, type FaceRetouchLayer } from '../lib/retouchLayer'
import { decodeBlob } from '../lib/decode'
import {
  runPromptAiEnhance,
  type PromptEnhanceResult,
} from '../lib/promptAiEngine'
import {
  PROMPT_CATEGORIES,
  PROMPT_LIBRARY,
  loadUserPrompts,
  saveUserPrompts,
  type PromptCategory,
  type PromptTemplate,
} from '../types/promptLibrary'
import { IconCheck, IconClose, IconSparkles } from './icons'

const PREVIEW_MAX_EDGE = 720

export function PromptStudioDialog({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const currentEdit = useEditor((s) => s.edit)

  const [promptText, setPromptText] = useState(PROMPT_LIBRARY[0].prompt)
  const [promptStrength, setPromptStrength] = useState(100)
  const [refStrength, setRefStrength] = useState(70)
  const [refBitmap, setRefBitmap] = useState<ImageBitmap | null>(null)
  const [refPreviewUrl, setRefPreviewUrl] = useState<string | null>(null)
  const [refName, setRefName] = useState('')
  const [category, setCategory] = useState<'Tất cả' | PromptCategory>('Tất cả')
  const [search, setSearch] = useState('')
  const [userPrompts, setUserPrompts] = useState<PromptTemplate[]>(loadUserPrompts)
  const [activeTemplateId, setActiveTemplateId] = useState<string>(PROMPT_LIBRARY[0].id)

  const [processing, setProcessing] = useState(false)
  const [result, setResult] = useState<PromptEnhanceResult | null>(null)
  const [compareOrig, setCompareOrig] = useState(false)
  const [applying, setApplying] = useState(false)

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const baseBitmapRef = useRef<ImageBitmap | null>(null)
  const refInputRef = useRef<HTMLInputElement | null>(null)
  const refBitmapRef = useRef<ImageBitmap | null>(null)
  const refUrlRef = useRef<string | null>(null)

  const allPrompts = useMemo(() => [...userPrompts, ...PROMPT_LIBRARY], [userPrompts])

  const filteredPrompts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allPrompts.filter((p) => {
      if (category !== 'Tất cả' && p.category !== category) return false
      if (!q) return true
      return (
        p.title.toLowerCase().includes(q) ||
        p.prompt.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      )
    })
  }, [allPrompts, category, search])

  // Prepare scaled preview bitmap & run initial prompt evaluation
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

      await evaluatePrompt(PROMPT_LIBRARY[0].prompt, 100, null, '', 70, () => cancelled)
    })()

    return () => {
      cancelled = true
      baseBitmapRef.current?.close()
      baseBitmapRef.current = null
      refBitmapRef.current?.close()
      refBitmapRef.current = null
      if (refUrlRef.current) {
        URL.revokeObjectURL(refUrlRef.current)
        refUrlRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image])

  const evaluatePrompt = async (
    text: string,
    pStrength: number,
    rBmp: ImageBitmap | null,
    rName: string,
    rStrength: number,
    isCancelled?: () => boolean,
  ) => {
    if (!image) return
    if (!text.trim() && !rBmp) {
      useEditor.getState().notify({
        kind: 'info',
        message: 'Hãy nhập mô tả Prompt hoặc chèn thêm Ảnh mẫu để AI nâng cấp ảnh.',
      })
      return
    }
    setProcessing(true)
    try {
      const res = await runPromptAiEnhance(image.bitmap, text, {
        referenceBitmap: rBmp,
        referenceName: rName,
        promptStrength: pStrength,
        referenceStrength: rStrength,
      })
      if (isCancelled?.()) return
      setResult(res)
    } finally {
      if (!isCancelled?.()) setProcessing(false)
    }
  }

  // Live WebGL2 Preview Render whenever result or compareOrig changes
  useEffect(() => {
    const out = previewCanvasRef.current
    const baseBmp = baseBitmapRef.current
    if (!image || !out || !baseBmp) return

    if (compareOrig || !result) {
      out.width = baseBmp.width
      out.height = baseBmp.height
      out.getContext('2d')!.drawImage(baseBmp, 0, 0)
      return
    }

    let cancelled = false
    void (async () => {
      const layer: FaceRetouchLayer | null =
        result.faceBeauty && result.faces.length > 0
          ? {
              options: { ...result.faceBeauty, showMesh: false },
              faces: result.faces,
              lockedFaceIndices: [],
              preserveIdentity: true,
              gentleMode: false,
            }
          : null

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
            adjustments: result.adjustments,
            grade: result.grade,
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
  }, [image, compareOrig, result, currentEdit.geometry])

  const handlePickReferenceFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const decoded = await decodeBlob(file, file.name)
      refBitmapRef.current?.close()
      refBitmapRef.current = decoded.bitmap
      if (refUrlRef.current) URL.revokeObjectURL(refUrlRef.current)
      const url = URL.createObjectURL(file)
      refUrlRef.current = url
      setRefBitmap(decoded.bitmap)
      setRefPreviewUrl(url)
      setRefName(file.name)
      await evaluatePrompt(promptText, promptStrength, decoded.bitmap, file.name, refStrength)
    } catch {
      useEditor.getState().notify({
        kind: 'error',
        message: 'Không đọc được tệp ảnh mẫu. Hãy chọn ảnh JPG, PNG hoặc WebP.',
      })
    }
  }

  const clearReference = async () => {
    refBitmapRef.current?.close()
    refBitmapRef.current = null
    if (refUrlRef.current) {
      URL.revokeObjectURL(refUrlRef.current)
      refUrlRef.current = null
    }
    setRefBitmap(null)
    setRefPreviewUrl(null)
    setRefName('')
    if (promptText.trim()) {
      await evaluatePrompt(promptText, promptStrength, null, '', refStrength)
    }
  }

  const selectTemplate = async (tpl: PromptTemplate) => {
    setActiveTemplateId(tpl.id)
    setPromptText(tpl.prompt)
    await evaluatePrompt(tpl.prompt, promptStrength, refBitmap, refName, refStrength)
  }

  const saveCurrentPrompt = () => {
    const clean = promptText.trim()
    if (!clean) return
    const title = window.prompt('Đặt tên cho Prompt mẫu cá nhân:', clean.slice(0, 36))
    if (!title || !title.trim()) return
    const next: PromptTemplate = {
      id: `user_prompt_${Date.now()}`,
      title: title.trim(),
      category: 'Của tôi',
      badge: 'CỦA TÔI',
      prompt: clean,
      tags: ['cá nhân'],
      isUser: true,
    }
    const updated = [next, ...userPrompts]
    setUserPrompts(updated)
    saveUserPrompts(updated)
    setActiveTemplateId(next.id)
    useEditor.getState().notify({
      kind: 'info',
      message: `Đã lưu Prompt "${next.title}" vào thư viện Của tôi.`,
    })
  }

  const deleteUserPrompt = (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    const updated = userPrompts.filter((p) => p.id !== id)
    setUserPrompts(updated)
    saveUserPrompts(updated)
  }

  const applyToImage = () => {
    if (!image || !result || applying) return
    setApplying(true)
    try {
      const layer: FaceRetouchLayer | null =
        result.faceBeauty && result.faces.length > 0
          ? {
              options: { ...result.faceBeauty, showMesh: false },
              faces: result.faces,
              lockedFaceIndices: [],
              preserveIdentity: true,
              gentleMode: false,
            }
          : null

      useEditor.getState().commit(
        {
          adjustments: result.adjustments,
          grade: result.grade,
          faceRetouch: layer,
        },
        {
          kind: 'text',
          text: `AI Prompt Studio${refName ? ` + Ảnh mẫu (${refName})` : ''}`,
        },
      )
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã áp dụng không phá hủy AI Prompt Studio (${result.metrics.verifiedScore}/100đ kiểm chứng GPU). Bấm Ctrl+Z để hoàn tác 1 bước.`,
      })
      onClose()
    } finally {
      setApplying(false)
    }
  }

  return (
    <div className="backdrop" onClick={() => !applying && !processing && onClose()}>
      <div
        className="dialog studio-modal ai-scan-modal"
        role="dialog"
        aria-modal="true"
        aria-label="AI Prompt Studio & Chèn Ảnh Mẫu"
        style={{ width: 'min(1120px, 95vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <IconSparkles size={16} /> AI Prompt Studio &amp; Chèn Ảnh Mẫu (100% Cục Bộ · Kiểm Chứng GPU)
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

        <div className="dialog__body studio-modal__grid" style={{ gridTemplateColumns: '1.02fr 1.18fr' }}>
          {/* LEFT: Live GPU Preview + Metrics + Reference Image Box */}
          <div className="studio-modal__preview">
            <div className="ai-scan-stage">
              <canvas ref={previewCanvasRef} className="id-canvas" style={{ maxHeight: 370, display: 'block' }} />
              {processing && (
                <div className="ai-scan-hud" aria-hidden="true">
                  <div className="ai-scan-grid" />
                  <div className="ai-scan-laser" />
                  <div className="ai-scan-readout">
                    <span className="ai-scan-dot" />
                    <span>Đang giải mã Prompt &amp; kiểm chứng pixel trên GPU WebGL2…</span>
                  </div>
                </div>
              )}
              {!processing && result && !compareOrig && (
                <div className="ai-scan-badge-top">
                  ✓ Kiểm chứng GPU: {result.metrics.verifiedScore}/100đ
                  {result.referenceReport ? ` · Học màu ảnh mẫu (${refStrength}%)` : ''}
                </div>
              )}
            </div>

            {result && (
              <div
                style={{
                  marginTop: 8,
                  padding: '7px 10px',
                  borderRadius: 6,
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: 6,
                  fontSize: 10.5,
                  textAlign: 'center',
                }}
              >
                <div>
                  <span style={{ color: 'var(--text-faint)', display: 'block' }}>Sáng chủ thể</span>
                  <b>{result.metrics.beforeSubjectPct}% → {result.metrics.afterSubjectPct}%</b>
                </div>
                <div>
                  <span style={{ color: 'var(--text-faint)', display: 'block' }}>Sương mù</span>
                  <b>{result.metrics.beforeHazePct}% → {result.metrics.afterHazePct}%</b>
                </div>
                <div>
                  <span style={{ color: 'var(--text-faint)', display: 'block' }}>Cháy sáng</span>
                  <b>{result.metrics.beforeClipPct}% → {result.metrics.afterClipPct}%</b>
                </div>
                <div>
                  <span style={{ color: 'var(--text-faint)', display: 'block' }}>Tông da</span>
                  <b style={{ color: result.metrics.skinCastWarning === 'none' ? '#22c55e' : '#f59e0b' }}>
                    {result.metrics.skinHueDeg}° {result.metrics.skinCastWarning === 'none' ? '✓' : '⚠'}
                  </b>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, justifyContent: 'center' }}>
              <button
                type="button"
                className={`btn${compareOrig ? ' btn--active' : ''}`}
                onPointerDown={() => setCompareOrig(true)}
                onPointerUp={() => setCompareOrig(false)}
                onPointerLeave={() => setCompareOrig(false)}
              >
                Giữ so sánh ảnh gốc
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => refInputRef.current?.click()}
              >
                {refPreviewUrl ? 'Đổi ảnh mẫu' : '+ Chèn ảnh mẫu tham chiếu'}
              </button>
              <input
                ref={refInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  void handlePickReferenceFile(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </div>

            {/* Reference Image Card */}
            <div
              className="lumato-tool-box"
              style={{ marginTop: 10, padding: '8px 10px' }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                void handlePickReferenceFile(e.dataTransfer.files?.[0])
              }}
            >
              {refPreviewUrl ? (
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <img
                    src={refPreviewUrl}
                    alt={refName}
                    style={{ width: 58, height: 58, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border)' }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        Ảnh mẫu: {refName}
                      </strong>
                      <button type="button" className="btn" style={{ height: 22, padding: '0 7px', fontSize: 10.5 }} onClick={() => void clearReference()}>
                        Gỡ ảnh
                      </button>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 5 }}>
                      <span style={{ fontSize: 10.5, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        Học màu mẫu: {refStrength}%
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={refStrength}
                        style={{ flex: 1 }}
                        onChange={(e) => setRefStrength(Number(e.target.value))}
                        onPointerUp={() => void evaluatePrompt(promptText, promptStrength, refBitmap, refName, refStrength)}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', padding: '4px 0' }}>
                  Kéo thả hoặc bấm <b>+ Chèn ảnh mẫu tham chiếu</b> để AI trích xuất bảng màu 3D OKLab LUT kết hợp với Prompt.
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Prompt Editor + Prompt Library + Reasoning */}
          <div className="studio-modal__controls" style={{ maxHeight: 590, overflowY: 'auto', gap: 10 }}>
            <div className="ai-row" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label className="field__label" style={{ margin: 0 }}>Mô tả yêu cầu nâng cấp ảnh (Prompt):</label>
                <button
                  type="button"
                  className="btn"
                  style={{ height: 22, fontSize: 10.5, padding: '0 8px' }}
                  onClick={saveCurrentPrompt}
                >
                  + Lưu Prompt mẫu
                </button>
              </div>
              <textarea
                value={promptText}
                onChange={(e) => {
                  setPromptText(e.target.value)
                  setActiveTemplateId('')
                }}
                rows={3}
                placeholder="VD: Làm ảnh trong trẻo Hàn Quốc, nâng sáng khuôn mặt, da mịn giữ lỗ chân lông, xóa sương mù, bầu trời xanh mát..."
                style={{
                  width: '100%',
                  resize: 'vertical',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                  padding: '8px 10px',
                  fontSize: 12,
                  lineHeight: 1.45,
                  fontFamily: 'inherit',
                }}
              />
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  Cường độ Prompt: {promptStrength}%
                </span>
                <input
                  type="range"
                  min={20}
                  max={150}
                  value={promptStrength}
                  style={{ flex: 1 }}
                  onChange={(e) => setPromptStrength(Number(e.target.value))}
                />
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={processing}
                  onClick={() => void evaluatePrompt(promptText, promptStrength, refBitmap, refName, refStrength)}
                >
                  <IconSparkles size={13} /> {processing ? 'Đang chạy GPU…' : 'Nâng cấp theo Prompt'}
                </button>
              </div>
            </div>

            {/* Matched Tags & Reasoning */}
            {result && (
              <div className="lumato-tool-box" style={{ padding: '7px 10px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 5 }}>
                  {result.matchedTags.map((tag) => (
                    <span key={tag} className="version-badge" style={{ fontSize: 10 }}>
                      ✓ {tag}
                    </span>
                  ))}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  {result.metrics.reasoning[result.metrics.reasoning.length - 1]}
                </div>
              </div>
            )}

            {/* Prompt Template Library */}
            <div className="ai-row" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <label className="field__label" style={{ margin: 0 }}>
                  Thư viện Prompt Mẫu ({filteredPrompts.length} mẫu)
                </label>
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm prompt (Hàn Quốc, cưới, Remini…)"
                  style={{
                    width: 210,
                    height: 26,
                    borderRadius: 6,
                    border: '1px solid var(--border)',
                    background: 'var(--bg)',
                    color: 'var(--text)',
                    padding: '0 8px',
                    fontSize: 11,
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
                {(['Tất cả', ...PROMPT_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`btn${category === cat ? ' btn--active' : ''}`}
                    style={{ height: 23, fontSize: 10.5, padding: '0 7px' }}
                    onClick={() => setCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 6,
                  maxHeight: 235,
                  overflowY: 'auto',
                  paddingRight: 2,
                }}
              >
                {filteredPrompts.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    className={`lumato-preset-card${activeTemplateId === tpl.id ? ' lumato-preset-card--active' : ''}`}
                    style={{ textAlign: 'left', padding: '7px 9px' }}
                    onClick={() => void selectTemplate(tpl)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                      <strong style={{ fontSize: 11.5 }}>{tpl.title}</strong>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <span className="version-badge" style={{ fontSize: 8.5 }}>{tpl.badge}</span>
                        {tpl.isUser && (
                          <span
                            role="button"
                            tabIndex={0}
                            title="Xóa prompt cá nhân"
                            style={{ fontSize: 12, color: '#f87171', padding: '0 2px' }}
                            onClick={(e) => deleteUserPrompt(tpl.id, e)}
                          >
                            ×
                          </span>
                        )}
                      </div>
                    </div>
                    <small style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', marginTop: 3 }}>
                      {tpl.prompt}
                    </small>
                  </button>
                ))}
              </div>
            </div>

            <div className="ai-footer" style={{ marginTop: 4 }}>
              <div style={{ flex: 1 }} />
              <button className="btn" disabled={applying} onClick={onClose}>
                Đóng
              </button>
              <button
                className="btn btn--primary"
                disabled={applying || processing || !result}
                onClick={applyToImage}
              >
                <IconCheck size={14} /> {applying ? 'Đang áp dụng…' : 'Áp dụng nâng cấp này'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
