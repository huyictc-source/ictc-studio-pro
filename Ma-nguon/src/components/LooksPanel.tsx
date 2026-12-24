import { useEffect, useMemo, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { LOOKS, blendLook, type Look } from '../types/looks'
import { freshEdit } from '../types/edit'
import { Renderer } from '../engine/Renderer'
import { downloadBlob, exportDimensions } from '../lib/export'
import { loadUserLooks, parseUserPack, saveUserLooks, serializeUserPack } from '../lib/userPresets'

const FAVORITES_KEY = 'sac-favorite-looks-v1'
const THUMB_EDGE = 180
const PAGE_SIZE = 60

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

/** Measures median luminance & WB cast so Adaptive AI Look balances any photo before grading. */
function measureAdaptiveOffset(bitmap: ImageBitmap): { exposure: number; temperature: number; tint: number } {
  const w = 160
  const h = Math.max(1, Math.round((w * bitmap.height) / Math.max(1, bitmap.width)))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  if (!ctx) return { exposure: 0, temperature: 0, tint: 0 }
  ctx.drawImage(bitmap, 0, 0, w, h)
  const px = ctx.getImageData(0, 0, w, h).data
  const lums: number[] = []
  let sr = 0, sg = 0, sb = 0, n = 0
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue
    const l = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255
    lums.push(l)
    if (l > 0.12 && l < 0.92) {
      sr += px[i]
      sg += px[i + 1]
      sb += px[i + 2]
      n++
    }
  }
  if (!lums.length) return { exposure: 0, temperature: 0, tint: 0 }
  lums.sort((a, b) => a - b)
  const median = lums[Math.floor(lums.length * 0.5)]
  const exposure = Math.max(-0.9, Math.min(0.9, Math.log2(0.46 / Math.max(0.08, median)) * 0.45))
  if (!n) return { exposure, temperature: 0, tint: 0 }
  const mr = sr / n, mg = sg / n, mb = sb / n, avg = Math.max(20, (mr + mg + mb) / 3)
  const temperature = Math.round(Math.max(-22, Math.min(22, ((mb - mr) / avg) * 38)))
  const tint = Math.round(Math.max(-16, Math.min(16, ((mg - (mr + mb) / 2) / avg) * 34)))
  return { exposure, temperature, tint }
}

export function LooksPanel() {
  const image = useEditor((s) => s.image)
  const commit = useEditor((s) => s.commit)
  const [family, setFamily] = useState('Tất cả')
  const [query, setQuery] = useState('')
  const [favorites, setFavorites] = useState<string[]>(loadFavorites)
  const [userLooks, setUserLooks] = useState<Look[]>(loadUserLooks)
  const [adaptive, setAdaptive] = useState(false)
  const [selected, setSelected] = useState('neutral')
  const [amount, setAmount] = useState(100)
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE)
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const thumbUrlsRef = useRef<string[]>([])
  const packInputRef = useRef<HTMLInputElement>(null)

  const allLooks = useMemo(() => [...LOOKS, ...userLooks], [userLooks])

  const families = useMemo(
    () => ['Tất cả', 'Yêu thích', 'Của tôi', ...new Set(LOOKS.map((p) => p.family))],
    [],
  )

  const visibleLooks = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allLooks.filter((l) => {
      if (family === 'Yêu thích' && !favorites.includes(l.id)) return false
      if (family === 'Của tôi' && l.family !== 'Của tôi') return false
      if (family !== 'Tất cả' && family !== 'Yêu thích' && family !== 'Của tôi' && l.family !== family) return false
      if (!q) return true
      return (
        l.name.toLowerCase().includes(q) ||
        l.family.toLowerCase().includes(q) ||
        l.description.toLowerCase().includes(q)
      )
    })
  }, [allLooks, family, favorites, query])

  const displayedLooks = useMemo(
    () => visibleLooks.slice(0, visibleLimit),
    [visibleLooks, visibleLimit],
  )

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE)
  }, [family, query])

  const adaptiveOffset = useMemo(
    () => (image ? measureAdaptiveOffset(image.bitmap) : { exposure: 0, temperature: 0, tint: 0 }),
    [image],
  )

  useEffect(() => {
    setSelected('neutral')
    setAmount(100)
    thumbUrlsRef.current.forEach(URL.revokeObjectURL)
    thumbUrlsRef.current = []
    setThumbs({})
  }, [image])

  // Render thumbnails lazily for displayed looks using ONE reusable WebGL2 Renderer,
  // yielding every 4 frames so 400+ presets stay smooth at 60fps.
  useEffect(() => {
    if (!image) return
    const missing = displayedLooks.filter((l) => !thumbs[l.id])
    if (missing.length === 0) return

    let cancelled = false
    const { width, height } = exportDimensions(image.bitmap.width, image.bitmap.height, THUMB_EDGE)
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
        let rendered = 0
        for (const look of missing) {
          if (cancelled || !renderer) break
          renderer.render({ ...baseEdit, ...blendLook(look, 100) }, width, height)
          const blob = await canvasToBlob(canvas)
          if (cancelled) break
          const url = URL.createObjectURL(blob)
          thumbUrlsRef.current.push(url)
          setThumbs((prev) => (prev[look.id] ? prev : { ...prev, [look.id]: url }))
          rendered++
          if (rendered % 4 === 0) {
            await new Promise<void>((r) => requestAnimationFrame(() => r()))
          }
        }
      } catch {
        /* ignore transient GPU loss */
      } finally {
        renderer?.dispose()
        const gl = canvas.getContext('webgl2') as WebGL2RenderingContext | null
        gl?.getExtension('WEBGL_lose_context')?.loseContext()
      }
    })()

    return () => {
      cancelled = true
    }
  }, [image, displayedLooks, thumbs])

  useEffect(() => {
    return () => {
      thumbUrlsRef.current.forEach(URL.revokeObjectURL)
      thumbUrlsRef.current = []
    }
  }, [])

  // Keyboard Speed-Edit: '[' and ']' step through visible looks quickly
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!image) return
      const target = e.target
      if (target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable]')) return
      if (e.key !== '[' && e.key !== ']') return
      if (!visibleLooks.length) return
      e.preventDefault()
      const idx = visibleLooks.findIndex((l) => l.id === selected)
      const nextIdx =
        e.key === ']'
          ? (idx + 1) % visibleLooks.length
          : (idx - 1 + visibleLooks.length) % visibleLooks.length
      apply(visibleLooks[nextIdx].id, amount)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [image, visibleLooks, selected, amount, adaptive, adaptiveOffset])

  const buildBlended = (look: Look, value: number) => {
    const res = blendLook(look, value)
    if (adaptive && look.id !== 'neutral') {
      res.adjustments = {
        ...res.adjustments,
        exposure: Math.max(-5, Math.min(5, res.adjustments.exposure + adaptiveOffset.exposure)),
        temperature: Math.max(-100, Math.min(100, res.adjustments.temperature + adaptiveOffset.temperature)),
        tint: Math.max(-100, Math.min(100, res.adjustments.tint + adaptiveOffset.tint)),
      }
    }
    return res
  }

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
    const look = allLooks.find((p) => p.id === id)
    if (!look) return
    setSelected(id)
    commit(buildBlended(look, value), {
      kind: 'text',
      text: `${look.name} · ${value}%${adaptive && id !== 'neutral' ? ' (AI)' : ''}`,
    })
  }

  const saveCurrentAsUserLook = () => {
    if (!image) return
    const name = window.prompt('Đặt tên cho bộ màu cá nhân của bạn:', `Màu Studio ${userLooks.length + 1}`)
    if (!name?.trim()) return
    const cur = useEditor.getState().edit
    const newLook: Look = {
      id: `user-${Date.now()}`,
      name: name.trim(),
      family: 'Của tôi',
      description: 'Bộ màu cá nhân đã lưu tại máy',
      color: '#7c3aed',
      adjustments: { ...cur.adjustments },
      grade: { ...cur.grade, secondaries: [] },
    }
    const next = [newLook, ...userLooks]
    setUserLooks(next)
    saveUserLooks(next)
    setFamily('Của tôi')
    setSelected(newLook.id)
    useEditor.getState().notify({ kind: 'info', message: `Đã lưu bộ màu "${newLook.name}" vào mục Của tôi.` })
  }

  const deleteUserLook = (id: string, event: React.MouseEvent) => {
    event.stopPropagation()
    const next = userLooks.filter((l) => l.id !== id)
    setUserLooks(next)
    saveUserLooks(next)
  }

  return (
    <aside className="looks-panel">
      <div className="looks-head">
        <span className="eyebrow">ICTC / PRO COLOR LIBRARY</span>
        <h2>Kho Bộ Màu Pro</h2>
        <p>{allLooks.length} bộ màu · {families.length - 3} thể loại · Phím [ / ] duyệt nhanh.</p>
      </div>

      <div className="looks-search">
        <input
          type="search"
          className="input looks-search__input"
          placeholder="Tìm màu (VIP, Cổ điển, Du lịch, Trong trẻo…)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Tìm bộ màu"
        />
      </div>

      <div style={{ display: 'flex', gap: 4, marginBottom: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`btn${adaptive ? ' btn--active' : ''}`}
          style={{ height: 24, padding: '0 8px', fontSize: 10, flex: 1 }}
          onClick={() => setAdaptive((v) => !v)}
          title="Chế độ AI Adaptive Look (Evoto): tự cân sáng & cân bằng trắng theo từng ảnh trước khi áp bộ màu"
        >
          {adaptive ? '✓ AI Thích ứng: Bật' : 'AI Thích ứng: Tắt'}
        </button>
        <button
          type="button"
          className="btn"
          style={{ height: 24, padding: '0 8px', fontSize: 10 }}
          disabled={!image}
          onClick={saveCurrentAsUserLook}
          title="Lưu toàn bộ thông số hiện tại thành Bộ màu cá nhân"
        >
          + Lưu màu
        </button>
      </div>

      <div className="family-list">
        {families.map((f) => (
          <button
            key={f}
            className={family === f ? 'selected' : ''}
            onClick={() => setFamily(f)}
          >
            {f === 'Yêu thích'
              ? `★ ${f}${favorites.length ? ` (${favorites.length})` : ''}`
              : f === 'Của tôi'
                ? `${f}${userLooks.length ? ` (${userLooks.length})` : ''}`
                : f}
          </button>
        ))}
      </div>

      {family === 'Của tôi' && (
        <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
          <button
            type="button"
            className="btn"
            style={{ height: 24, padding: '0 8px', fontSize: 10, flex: 1 }}
            disabled={userLooks.length === 0}
            onClick={() =>
              downloadBlob(
                new Blob([serializeUserPack(userLooks)], { type: 'application/json' }),
                'ICTC-My-Presets.ictc-pack.json',
              )
            }
          >
            Xuất gói .json
          </button>
          <button
            type="button"
            className="btn"
            style={{ height: 24, padding: '0 8px', fontSize: 10, flex: 1 }}
            onClick={() => packInputRef.current?.click()}
          >
            Nhập gói .json
          </button>
          <input
            ref={packInputRef}
            type="file"
            hidden
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (f) {
                try {
                  const imported = parseUserPack(await f.text())
                  const next = [...imported, ...userLooks]
                  setUserLooks(next)
                  saveUserLooks(next)
                  useEditor.getState().notify({ kind: 'info', message: `Đã nhập ${imported.length} bộ màu cá nhân.` })
                } catch (err) {
                  useEditor.getState().notify({
                    kind: 'error',
                    message: err instanceof Error ? err.message : 'Không đọc được gói màu.',
                  })
                }
              }
              e.target.value = ''
            }}
          />
        </div>
      )}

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
              const look = allLooks.find((l) => l.id === selected)
              if (look) {
                useEditor.getState().startEdit()
                useEditor.setState((s) => ({ edit: { ...s.edit, ...buildBlended(look, v) } }))
              }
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
            : family === 'Của tôi'
              ? 'Chưa có bộ màu cá nhân. Chỉnh ảnh rồi bấm "+ Lưu màu" ở trên.'
              : 'Không tìm thấy bộ màu phù hợp.'}
        </p>
      ) : (
        <>
          <div className="look-grid">
            {displayedLooks.map((l) => {
              const isFav = favorites.includes(l.id)
              const isUser = l.family === 'Của tôi'
              const idx = allLooks.indexOf(l)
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
                        title={isUser ? 'Xóa bộ màu cá nhân' : isFav ? 'Bỏ yêu thích' : 'Thêm vào yêu thích'}
                        aria-label={isUser ? `Xóa ${l.name}` : isFav ? `Bỏ yêu thích ${l.name}` : `Yêu thích ${l.name}`}
                        onClick={(e) => (isUser ? deleteUserLook(l.id, e) : toggleFavorite(l.id, e))}
                      >
                        {isUser ? '×' : isFav ? '★' : '☆'}
                      </button>
                    )}
                  </div>
                  <strong>{l.name}</strong>
                  <small>{l.family}</small>
                </div>
              )
            })}
          </div>
          {visibleLooks.length > displayedLooks.length && (
            <button
              type="button"
              className="btn"
              style={{ width: '100%', marginTop: 8, height: 28, fontSize: 11 }}
              onClick={() => setVisibleLimit((v) => v + PAGE_SIZE)}
            >
              Xem thêm ({visibleLooks.length - displayedLooks.length} bộ màu còn lại)
            </button>
          )}
        </>
      )}

      <p className="looks-note">
        400+ bộ màu đa tầng độc lập (Color Density + Film Print 2383 + 3-Way Wheels + Curve + Calibration + HSL), xử lý 100% tại máy.
      </p>
    </aside>
  )
}
