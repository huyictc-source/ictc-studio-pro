import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { downloadBlob, renderToBlob } from '../lib/export'
import { PRO_TEMPLATES, renderTemplateComposition } from '../lib/templates'

export function TemplatesDialog({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const [tplId, setTplId] = useState(PRO_TEMPLATES[0].id)
  const [title, setTitle] = useState(PRO_TEMPLATES[0].defaultTitle)
  const [subtitle, setSubtitle] = useState(PRO_TEMPLATES[0].defaultSubtitle)
  const [meta, setMeta] = useState(PRO_TEMPLATES[0].defaultMeta)
  const [busy, setBusy] = useState(false)

  const gradedRef = useRef<HTMLCanvasElement | null>(null)
  const previewRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (image?.exif?.formatted) setMeta(image.exif.formatted)
  }, [image])

  const selectTemplate = (id: string) => {
    const found = PRO_TEMPLATES.find((t) => t.id === id)
    if (!found) return
    setTplId(id)
    setTitle(found.defaultTitle)
    setSubtitle(found.defaultSubtitle)
    setMeta(image?.exif?.formatted || found.defaultMeta)
  }

  useEffect(() => {
    if (!image) return
    let cancelled = false
    void (async () => {
      const blob = await renderToBlob(image.bitmap, useEditor.getState().edit, {
        format: 'image/png',
        quality: 1,
        maxEdge: 1200,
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
      gradedRef.current = c
      draw()
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image])

  const draw = () => {
    if (!gradedRef.current || !previewRef.current) return
    const composed = renderTemplateComposition(gradedRef.current, {
      templateId: tplId,
      title,
      subtitle,
      meta,
    })
    previewRef.current.width = composed.width
    previewRef.current.height = composed.height
    previewRef.current.getContext('2d')!.drawImage(composed, 0, 0)
  }

  useEffect(() => {
    draw()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tplId, title, subtitle, meta])

  const exportTemplate = async () => {
    if (!image || busy) return
    setBusy(true)
    try {
      const blob = await renderToBlob(image.bitmap, useEditor.getState().edit, {
        format: 'image/png',
        quality: 1,
        maxEdge: 2400,
        colorSpace: 'srgb',
      })
      const bmp = await createImageBitmap(blob)
      const full = document.createElement('canvas')
      full.width = bmp.width
      full.height = bmp.height
      full.getContext('2d')!.drawImage(bmp, 0, 0)
      bmp.close()

      const composed = renderTemplateComposition(full, {
        templateId: tplId,
        title,
        subtitle,
        meta,
      })
      const outBlob = await new Promise<Blob>((resolve, reject) => {
        composed.toBlob((b) => (b ? resolve(b) : reject(new Error('Không xuất được mẫu.'))), 'image/jpeg', 0.96)
      })
      downloadBlob(outBlob, `${image.name}-${tplId}-ICTC.jpg`)
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã xuất ảnh theo mẫu (${composed.width}×${composed.height} px).`,
      })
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
        aria-label="Kho Mẫu Khung & Bố Cục Chuyên Nghiệp"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">Kho Mẫu Khung & Bố Cục Chuyên Nghiệp (12 Mẫu In / MXH)</div>
        <div className="dialog__body studio-modal__grid">
          <div className="studio-modal__preview">
            <canvas ref={previewRef} className="id-canvas" style={{ maxHeight: 440 }} />
          </div>

          <div className="studio-modal__controls">
            <div className="ai-row">
              <label className="field__label">1. Chọn mẫu thiết kế sẵn</label>
              <div className="lumato-preset-grid" style={{ maxHeight: 210, overflow: 'auto' }}>
                {PRO_TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`lumato-preset-card${tplId === t.id ? ' lumato-preset-card--active' : ''}`}
                    onClick={() => selectTemplate(t.id)}
                  >
                    <strong>{t.name}</strong>
                    <small>{t.category}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="ai-row">
              <label className="field__label">2. Tiêu đề chính</label>
              <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />

              <label className="field__label">Phụ đề / Tên cặp đôi / Mô tả</label>
              <input className="input" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />

              <label className="field__label">Thông số máy ảnh / Ngày tháng / Thương hiệu</label>
              <input className="input" value={meta} onChange={(e) => setMeta(e.target.value)} />
            </div>

            <div className="ai-footer">
              <div style={{ flex: 1 }} />
              <button className="btn" disabled={busy} onClick={onClose}>
                Đóng
              </button>
              <button className="btn btn--primary" disabled={busy} onClick={() => void exportTemplate()}>
                {busy ? 'Đang xuất…' : 'Xuất ảnh mẫu chất lượng cao'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
