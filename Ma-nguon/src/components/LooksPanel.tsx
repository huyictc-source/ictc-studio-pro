import { useEffect, useMemo, useRef, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { LOOKS, blendLook, type BlendLookOptions, type Look } from '../types/looks'
import { cloneGrade } from '../types/grade'
import { Renderer } from '../engine/Renderer'
import { downloadBlob, exportDimensions } from '../lib/export'
import { loadUserLooks, saveUserLooks, serializeUserPack } from '../lib/userPresets'
import { importExternalPresetFiles } from '../lib/presetImport'
import { measureQuickRadiometric } from '../lib/deepImageAnalysis'
import { recommendTopLooksGpu } from '../lib/aiDeepEngine'
import { workingSpace } from '../lib/colorSpace'

const RECENT_KEY = 'sac-recent-looks-v1'

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 12) : []
  } catch {
    return []
  }
}

const FAVORITES_KEY = 'sac-favorite-looks-v1'
const HIDDEN_KEY = 'sac-hidden-looks-v1'
const THUMB_EDGE = 180
const PAGE_SIZE = 60

function loadIdList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function loadFavorites(): string[] {
  return loadIdList(FAVORITES_KEY)
}

function loadHidden(): string[] {
  return loadIdList(HIDDEN_KEY)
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
  const [hiddenIds, setHiddenIds] = useState<string[]>(loadHidden)
  const [recentIds, setRecentIds] = useState<string[]>(loadRecent)
  const [top5Ids, setTop5Ids] = useState<string[]>([])
  const [top5Notes, setTop5Notes] = useState<Record<string, string>>({})
  const [recommending, setRecommending] = useState(false)
  const [userLooks, setUserLooks] = useState<Look[]>(loadUserLooks)

  useEffect(() => {
    const syncUserLooks = () => {
      setUserLooks(loadUserLooks())
      setFamily('Của tôi')
    }
    window.addEventListener('sac:user-looks-updated', syncUserLooks)
    return () => window.removeEventListener('sac:user-looks-updated', syncUserLooks)
  }, [])
  const [adaptive, setAdaptive] = useState(false)
  const [colorOnly, setColorOnly] = useState(false)
  const [lockWb, setLockWb] = useState(false)
  const [selected, setSelected] = useState('neutral')
  const [amount, setAmount] = useState(100)
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE)
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const thumbUrlsRef = useRef<string[]>([])
  const packInputRef = useRef<HTMLInputElement>(null)
  /** Preserves the user's pre-preset edit so switching A -> B -> A or dragging to 0% restores exact base. */
  const baseEditRef = useRef<{ adjustments: ReturnType<typeof useEditor.getState>['edit']['adjustments']; grade: ReturnType<typeof useEditor.getState>['edit']['grade'] } | null>(null)

  const allLooks = useMemo(
    () => [...LOOKS, ...userLooks].filter((l) => l.id === 'neutral' || !hiddenIds.includes(l.id)),
    [userLooks, hiddenIds],
  )

  const families = useMemo(
    () => [
      'Tất cả',
      ...(top5Ids.length ? ['AI Gợi ý Top 5'] : []),
      'Yêu thích',
      ...(recentIds.length ? ['Gần đây'] : []),
      'Của tôi',
      ...new Set(allLooks.filter((p) => p.family !== 'Của tôi').map((p) => p.family)),
    ],
    [top5Ids.length, recentIds.length, allLooks],
  )

  const visibleLooks = useMemo(() => {
    const q = query.trim().toLowerCase()
    const baseList =
      family === 'AI Gợi ý Top 5'
        ? top5Ids.map((id) => allLooks.find((l) => l.id === id)).filter((x): x is Look => Boolean(x))
        : family === 'Gần đây'
          ? recentIds.map((id) => allLooks.find((l) => l.id === id)).filter((x): x is Look => Boolean(x))
          : allLooks.filter((l) => {
              if (family === 'Yêu thích' && !favorites.includes(l.id)) return false
              if (family === 'Của tôi' && l.family !== 'Của tôi') return false
              if (family !== 'Tất cả' && family !== 'Yêu thích' && family !== 'Của tôi' && l.family !== family) return false
              return true
            })
    if (!q) return baseList
    return baseList.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.family.toLowerCase().includes(q) ||
        l.description.toLowerCase().includes(q),
    )
  }, [allLooks, family, favorites, query, top5Ids, recentIds])

  const displayedLooks = useMemo(
    () => visibleLooks.slice(0, visibleLimit),
    [visibleLooks, visibleLimit],
  )

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE)
  }, [family, query])

  const adaptiveOffset = useMemo(
    () => (image ? measureQuickRadiometric(image.bitmap) : { exposure: 0, temperature: 0, tint: 0, wbConfidence: 0, medianLinearLum: 0.18, isHighKey: false, isLowKey: false }),
    [image],
  )

  useEffect(() => {
    setSelected('neutral')
    setAmount(100)
    setTop5Ids([])
    setTop5Notes({})
    baseEditRef.current = null
    thumbUrlsRef.current.forEach(URL.revokeObjectURL)
    thumbUrlsRef.current = []
    setThumbs({})
  }, [image])

  const runRecommendTop5 = async () => {
    if (!image || recommending) return
    if (allLooks.length <= 1) {
      useEditor.getState().notify({
        kind: 'info',
        message: 'Kho bộ màu đang trống — hãy lưu màu cá nhân (+ Lưu) hoặc dùng AI Làm đẹp / AI Prompt để nâng cấp ảnh.',
      })
      return
    }
    setRecommending(true)
    try {
      const blendOpts: BlendLookOptions = { colorOnly, lockWhiteBalance: lockWb, lockRetouch: true }
      const res = await recommendTopLooksGpu(image.bitmap, allLooks, blendOpts)
      setTop5Ids(res.top5.map((x) => x.id))
      setTop5Notes(Object.fromEntries(res.top5.map((x) => [x.id, x.reason])))
      setFamily('AI Gợi ý Top 5')
      useEditor.getState().notify({
        kind: 'info',
        message: `AI đã dựng thử bộ màu trên GPU WebGL2 & chọn Top ${res.top5.length} chuẩn nhất cho "${res.sceneLabel}" (Top #1: ${res.top5[0]?.score ?? 0}/100đ).`,
      })
    } finally {
      setRecommending(false)
    }
  }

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
      renderer = new Renderer(canvas, workingSpace())
      renderer.setImage(image.bitmap)
    } catch {
      return
    }

    const currentEdit = useEditor.getState().edit
    const thumbBase = baseEditRef.current ?? {
      adjustments: { ...currentEdit.adjustments },
      grade: cloneGrade(currentEdit.grade),
    }
    const blendOpts: BlendLookOptions = { colorOnly, lockWhiteBalance: lockWb, lockRetouch: true }

    void (async () => {
      try {
        let rendered = 0
        for (const look of missing) {
          if (cancelled || !renderer) break
          const blended = blendLook(look, 100, thumbBase, blendOpts)
          renderer.render({ ...currentEdit, ...blended }, width, height)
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
  }, [image, displayedLooks, thumbs, colorOnly, lockWb])

  useEffect(() => {
    const onImported = (event: Event) => {
      const detail = (event as CustomEvent<{ imported: Look[]; allUserLooks: Look[]; appliedId: string | null }>).detail
      if (!detail) return
      setUserLooks(detail.allUserLooks)
      setFamily('Của tôi')
      if (detail.appliedId) {
        setSelected(detail.appliedId)
        setAmount(100)
      }
    }
    window.addEventListener('sac:presets-imported', onImported)
    return () => window.removeEventListener('sac:presets-imported', onImported)
  }, [])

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

  const ensureBase = () => {
    if (!baseEditRef.current) {
      const cur = useEditor.getState().edit
      baseEditRef.current = {
        adjustments: { ...cur.adjustments },
        grade: cloneGrade(cur.grade),
      }
    }
    return baseEditRef.current
  }

  const buildBlended = (look: Look, value: number) => {
    const base = ensureBase()
    const blendOpts: BlendLookOptions = { colorOnly, lockWhiteBalance: lockWb, lockRetouch: true }
    const res = blendLook(look, value, base, blendOpts)
    // Guarantee 0% returns exact untouched base even when Adaptive is toggled on
    const factor = Math.max(0, Math.min(1, value / 100))
    if (adaptive && factor > 0 && look.id !== 'neutral') {
      res.adjustments = {
        ...res.adjustments,
        exposure: colorOnly
          ? res.adjustments.exposure
          : Math.max(-5, Math.min(5, res.adjustments.exposure + adaptiveOffset.exposure * factor)),
        temperature: lockWb
          ? res.adjustments.temperature
          : Math.max(-100, Math.min(100, res.adjustments.temperature + Math.round(adaptiveOffset.temperature * factor))),
        tint: lockWb
          ? res.adjustments.tint
          : Math.max(-100, Math.min(100, res.adjustments.tint + Math.round(adaptiveOffset.tint * factor))),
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
    if (id !== 'neutral') {
      setRecentIds((prev) => {
        const next = [id, ...prev.filter((x) => x !== id)].slice(0, 12)
        try {
          localStorage.setItem(RECENT_KEY, JSON.stringify(next))
        } catch {
          /* ignore */
        }
        return next
      })
    }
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

  const hidePreset = (look: Look, event: React.MouseEvent) => {
    event.stopPropagation()
    event.preventDefault()
    if (look.id === 'neutral') return
    if (look.family === 'Của tôi') {
      deleteUserLook(look.id, event)
      return
    }
    setHiddenIds((prev) => {
      if (prev.includes(look.id)) return prev
      const next = [...prev, look.id]
      try {
        localStorage.setItem(HIDDEN_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
    if (selected === look.id) setSelected('neutral')
    useEditor.getState().notify({
      kind: 'info',
      message: `Đã loại bỏ bộ màu "${look.name}" khỏi danh sách. Bạn có thể bấm "Khôi phục đã ẩn" bất cứ lúc nào.`,
    })
  }

  const restoreHiddenPresets = () => {
    setHiddenIds([])
    try {
      localStorage.removeItem(HIDDEN_KEY)
    } catch {
      /* ignore */
    }
    useEditor.getState().notify({ kind: 'info', message: 'Đã khôi phục toàn bộ các bộ màu đã loại bỏ.' })
  }

  return (
    <aside className="looks-panel">
      <div className="looks-head">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <span className="eyebrow">ICTC / STUDIO COLOR</span>
          <span className="looks-count">{allLooks.length} màu</span>
        </div>
        <h2>Kho Bộ Màu Pro</h2>
        <p>Phím <b>[ / ]</b> duyệt nhanh · Kéo thả tệp <b>.xmp / .cube / .json</b> vào để áp &amp; tự lưu.</p>
      </div>

      <div className="looks-search">
        <input
          type="search"
          className="input looks-search__input"
          placeholder="Tìm bộ màu (DSLR, Cưới, Trong trẻo, Film…)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Tìm bộ màu"
        />
      </div>

      <div className="looks-smart-bar">
        <button
          type="button"
          className="btn btn--primary looks-smart-bar__ai"
          disabled={!image || recommending}
          onClick={() => void runRecommendTop5()}
          title="Dựng thử 16 bộ màu trên GPU WebGL2, đo tông da & dải sáng thực tế để chọn Top 5 chuẩn nhất"
        >
          {recommending ? 'Đang dựng thử GPU (16 màu)…' : '✦ AI Gợi ý Top 5 màu hợp ảnh'}
        </button>
        <div className="looks-smart-bar__row">
          <button
            type="button"
            className={`btn${adaptive ? ' btn--active' : ''}`}
            onClick={() => setAdaptive((v) => !v)}
            title="Chế độ AI Adaptive: tự bù sáng & cân bằng trắng theo bộ phân tích tuyến tính (0% trả đúng nền)"
          >
            {adaptive ? '✓ Thích ứng' : 'Thích ứng'}
          </button>
          <button
            type="button"
            className={`btn${colorOnly ? ' btn--active' : ''}`}
            onClick={() => setColorOnly((v) => !v)}
            title="Chỉ áp màu sắc, giữ nguyên ánh sáng bạn đã chỉnh"
          >
            {colorOnly ? '✓ Chỉ màu' : 'Chỉ màu'}
          </button>
          <button
            type="button"
            className={`btn${lockWb ? ' btn--active' : ''}`}
            onClick={() => setLockWb((v) => !v)}
            title="Khóa Cân bằng trắng hiện tại khi đổi bộ màu"
          >
            {lockWb ? '✓ Khóa WB' : 'Khóa WB'}
          </button>
          <button
            type="button"
            className="btn"
            disabled={!image}
            onClick={saveCurrentAsUserLook}
            title="Lưu toàn bộ thông số hiện tại thành Bộ màu cá nhân"
          >
            + Lưu
          </button>
        </div>
        {hiddenIds.length > 0 && (
          <button
            type="button"
            className="looks-restore-btn"
            onClick={restoreHiddenPresets}
            title="Hiện lại tất cả các bộ màu bạn đã bấm loại bỏ"
          >
            ↺ Khôi phục {hiddenIds.length} màu đã loại bỏ
          </button>
        )}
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
            title="Nhập tệp Preset ngoài (.xmp, .cube, .lrtemplate, .json) — tự áp dụng & lưu vào Của tôi"
          >
            + Nhập Preset
          </button>
          <input
            ref={packInputRef}
            type="file"
            hidden
            multiple
            accept=".xmp,.cube,.lrtemplate,.json"
            onChange={async (e) => {
              const files = [...(e.target.files ?? [])]
              if (files.length) {
                const { imported, allUserLooks, errors } = await importExternalPresetFiles(files)
                if (imported.length > 0) {
                  setUserLooks(allUserLooks)
                  setFamily('Của tôi')
                  if (image) {
                    setSelected(imported[0].id)
                    setAmount(100)
                    commit(buildBlended(imported[0], 100), {
                      kind: 'text',
                      text: `Preset ngoài: ${imported[0].name}`,
                    })
                  }
                  useEditor.getState().notify({
                    kind: 'info',
                    message: image
                      ? `Đã áp dụng "${imported[0].name}" và lưu ${imported.length} bộ màu vào Của tôi.`
                      : `Đã lưu ${imported.length} bộ màu vào Của tôi.`,
                  })
                }
                if (errors.length > 0) {
                  useEditor.getState().notify({ kind: 'error', message: errors[0] })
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
              ? 'Chưa có bộ màu cá nhân. Kéo thả tệp .xmp, .cube, .lrtemplate, .json vào cửa sổ hoặc bấm "+ Lưu" ở trên.'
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
                  title={`${l.description} (Chuột phải hoặc bấm × để loại bỏ)`}
                  onClick={() => image && apply(l.id)}
                  onContextMenu={(e) => hidePreset(l, e)}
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
                      <>
                        <button
                          type="button"
                          className="look-remove"
                          title={isUser ? 'Xóa bộ màu cá nhân' : 'Loại bỏ bộ màu không đẹp này khỏi danh sách'}
                          aria-label={`Loại bỏ ${l.name}`}
                          onClick={(e) => hidePreset(l, e)}
                        >
                          ×
                        </button>
                        {!isUser && (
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
                      </>
                    )}
                  </div>
                  <strong>{l.name}</strong>
                  <small>{family === 'AI Gợi ý Top 5' && top5Notes[l.id] ? top5Notes[l.id] : l.family}</small>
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
        {allLooks.length}+ bộ màu đa tầng độc lập (Color Density + Film Print 2383 + 3-Way Wheels + Curve + Calibration + HSL), xử lý 100% tại máy.
      </p>
    </aside>
  )
}
