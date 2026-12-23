import { useEffect, useMemo, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { LOOKS, blendLook } from '../types/looks'
import { freshEdit } from '../types/edit'
import { Renderer } from '../engine/Renderer'
import { exportDimensions } from '../lib/export'

const FAVORITES_KEY = 'sac-favorite-looks-v1'
const THUMB_EDGE = 200

function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

async function canvasToBlob(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<Blob> {
  if (canvas instanceof HTMLCanvasElement) {
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('thumb failed'))),
        'image/jpeg',
        0.72,
      )
    })
  }
  return await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.72 })
}

export function LooksPanel() {
  const image = useEditor((s) => s.image)
  const commit = useEditor((s) => s.commit)
  const [family, setFamily] = useState('Tất cả')
  const [query, setQuery] = useState('')
  const [favorites, setFavorites] = useState<string[]>(loadFavorites)
  const [selected, setSelected] = useState('neutral')
  const [amount, setAmount] = useState(100)
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const thumbUrlsRef = useRef<string[]>([])

  const families = useMemo(
    () => ['Tất cả', 'Yêu thích', ...new Set(LOOKS.map((p) => p.family))],
    [],
  )

  const visibleLooks = useMemo(() => {
    const q = query.trim().toLowerCase()
    return LOOKS.filter((l) => {
      if (family === 'Yêu thích' && !favorites.includes(l.id)) return false
      if (family !== 'Tất cả' && family !== 'Yêu thích' && l.family !== family) return false
      if (!q) return true
      return (
        l.name.toLowerCase().includes(q) ||
        l.family.toLowerCase().includes(q) ||
        l.description.toLowerCase().includes(q)
      )
    })
  }, [family, favorites, query])

  useEffect(() => {
    setSelected('neutral')
    setAmount(100)
    thumbUrlsRef.current.forEach(URL.revokeObjectURL)
    thumbUrlsRef.current = []
    setThumbs({})
  }, [image])

  // Render thumbnails lazily for visible looks using ONE reusable WebGL2 Renderer.
  // This avoids creating 60+ GPU contexts and keeps 69+ filters silky smooth.
  useEffect(() => {
    if (!image) return
    const missing = visibleLooks.filter((l) => !thumbs[l.id])
    if (missing.length === 0) return

    let cancelled = false
    const { width, height } = exportDimensions(
      image.bitmap.width,
      image.bitmap.height,
      THUMB_EDGE,
    )
    const canvas =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(width, height)
        : Object.assign(document.createElement('canvas'), { width, height })

    let renderer: Renderer | null = null
    try {
      renderer = new Renderer(canvas, 'srgb')
      renderer.setImage(image.bitmap)
    } catch {
      return
    }

    const baseEdit = freshEdit(image.bitmap.width, image.bitmap.height)

    void (async () => {
      try {
        for (const look of missing) {
          if (cancelled || !renderer) break
          renderer.render({ ...baseEdit, ...blendLook(look, 100) }, width, height)
          const blob = await canvasToBlob(canvas)
          if (cancelled) break
          const url = URL.createObjectURL(blob)
          thumbUrlsRef.current.push(url)
          setThumbs((prev) => (prev[look.id] ? prev : { ...prev, [look.id]: url }))
        }
      } catch {
        /* ignore transient GPU loss on thumbnails */
      } finally {
        renderer?.dispose()
        const gl = canvas.getContext('webgl2') as WebGL2RenderingContext | null
        gl?.getExtension('WEBGL_lose_context')?.loseContext()
      }
    })()

    return () => {
      cancelled = true
    }
  }, [image, visibleLooks, thumbs])

  useEffect(() => {
    return () => {
      thumbUrlsRef.current.forEach(URL.revokeObjectURL)
      thumbUrlsRef.current = []
    }
  }, [])

  const toggleFavorite = (id: string, event: React.MouseEvent) => {
    event.stopPropagation()
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(next))
      } catch {
        /* storage unavailable */
      }
      return next
    })
  }

  const apply = (id: string, value = amount) => {
    const look = LOOKS.find((p) => p.id === id)
    if (!look) return
    setSelected(id)
    commit(blendLook(look, value), { kind: 'text', text: `${look.name} · ${value}%` })
  }

  return (
    <aside className="looks-panel">
      <div className="looks-head">
        <span className="eyebrow">ICTC / PRO COLOR LIBRARY</span>
        <h2>Kho Bộ Màu Pro</h2>
        <p>{LOOKS.length} bộ màu chuyên nghiệp · {families.length - 2} thể loại.</p>
      </div>

      <div className="looks-search">
        <input
          type="search"
          className="input looks-search__input"
          placeholder="Tìm bộ màu (Phim, Hàn, CCD…)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Tìm bộ màu"
        />
      </div>

      <div className="family-list">
        {families.map((f) => (
          <button
            key={f}
            className={family === f ? 'selected' : ''}
            onClick={() => setFamily(f)}
          >
            {f === 'Yêu thích' ? `★ ${f}${favorites.length ? ` (${favorites.length})` : ''}` : f}
          </button>
        ))}
      </div>

      <div className="look-strength">
        <label htmlFor="look-strength">
          Cường độ bộ màu <b>{amount}%</b>
        </label>
        <input
          id="look-strength"
          type="range"
          min="0"
          max="150"
          value={amount}
          disabled={!image}
          onChange={(e) => {
            const v = +e.target.value
            setAmount(v)
            if (image) {
              const look = LOOKS.find((l) => l.id === selected)!
              useEditor.getState().startEdit()
              useEditor.setState((s) => ({ edit: { ...s.edit, ...blendLook(look, v) } }))
            }
          }}
          onPointerUp={() => useEditor.getState().endEdit()}
          onKeyUp={() => useEditor.getState().endEdit()}
        />
      </div>

      {visibleLooks.length === 0 ? (
        <p className="looks-empty">
          {family === 'Yêu thích'
            ? 'Chưa có bộ màu yêu thích. Bấm biểu tượng ★ trên thẻ màu để lưu nhanh.'
            : 'Không tìm thấy bộ màu phù hợp.'}
        </p>
      ) : (
        <div className="look-grid">
          {visibleLooks.map((l) => {
            const isFav = favorites.includes(l.id)
            const idx = LOOKS.indexOf(l)
            return (
              <div
                key={l.id}
                role="button"
                tabIndex={image ? 0 : -1}
                aria-disabled={!image}
                className={`look-card ${selected === l.id ? 'active' : ''}${!image ? ' look-card--disabled' : ''}`}
                title={l.description}
                onClick={() => image && apply(l.id)}
                onKeyDown={(e) => {
                  if (image && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault()
                    apply(l.id)
                  }
                }}
              >
                <div
                  className="look-photo"
                  style={{
                    backgroundColor: l.color,
                    backgroundImage: thumbs[l.id] ? `url("${thumbs[l.id]}")` : undefined,
                  }}
                >
                  <span>{l.id === 'neutral' ? '00' : String(idx).padStart(2, '0')}</span>
                  {l.id !== 'neutral' && (
                    <button
                      type="button"
                      className={`look-fav${isFav ? ' look-fav--on' : ''}`}
                      title={isFav ? 'Bỏ yêu thích' : 'Thêm vào yêu thích'}
                      aria-label={isFav ? `Bỏ yêu thích ${l.name}` : `Yêu thích ${l.name}`}
                      onClick={(e) => toggleFavorite(l.id, e)}
                    >
                      {isFav ? '★' : '☆'}
                    </button>
                  )}
                </div>
                <strong>{l.name}</strong>
                <small>{l.family}</small>
              </div>
            )
          })}
        </div>
      )}

      <p className="looks-note">
        Bộ màu đa tầng độc lập (Curve + Calibration + Wheels + HSL + Glow/Halation), xử lý 100% tại máy.
      </p>
    </aside>
  )
}
