import { useEffect, useMemo, useRef, useState } from 'react'
import { useEditor, type HistoryEntry } from '../state/editorStore'
import { decodeBlob } from '../lib/decode'
import { freshEdit, type Edit } from '../types/edit'
import { downloadBlob, renderToBlob, extensionFor } from '../lib/export'
import { measureMedianLuminance } from '../lib/colorMatch'
import { analyzePhotoForCull, groupBurstShots, type CullReport } from '../lib/autoCull'
import {
  buildClientProofingHtml,
  buildProofingDataUrl,
  fileStem,
  parseClientSelection,
  type ProofingItem,
} from '../lib/clientGallery'
import { DEFAULT_FACE_BEAUTY, detectFaces, renderFaceBeauty } from '../lib/faceAi'
import { mergeHdrExposureFusion } from '../lib/hdrMerge'
import { zipFiles } from '../lib/zip'

type FlagState = 'none' | 'pick' | 'reject'
type FilterMode = 'all' | 'pick' | '3plus' | '5star' | 'reject'

type Item = {
  id: string
  file: File
  url: string
  edit?: Edit
  history?: HistoryEntry[]
  index?: number
  colorOnly?: boolean
  rating: number // 0..5
  flag: FlagState
  cull?: CullReport
  /** Retouch / print note imported from Client Proofing Gallery. */
  clientNote?: string
}

function measureWbCast(bitmap: ImageBitmap): { rRatio: number; bRatio: number } {
  const w = 128
  const h = Math.max(1, Math.round((w * bitmap.height) / Math.max(1, bitmap.width)))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  if (!ctx) return { rRatio: 1, bRatio: 1 }
  ctx.drawImage(bitmap, 0, 0, w, h)
  const px = ctx.getImageData(0, 0, w, h).data
  let sr = 0, sg = 0, sb = 0, n = 0
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue
    const l = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
    if (l > 30 && l < 230) {
      sr += px[i]
      sg += px[i + 1]
      sb += px[i + 2]
      n++
    }
  }
  if (!n) return { rRatio: 1, bRatio: 1 }
  const mg = Math.max(15, sg / n)
  return { rRatio: sr / n / mg, bRatio: sb / n / mg }
}

export function Library() {
  const [items, setItems] = useState<Item[]>([])
  const [selected, setSelected] = useState('')
  const [filter, setFilter] = useState<FilterMode>('all')
  const [hotFolder, setHotFolder] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const ref = useRef<Item[]>([])
  const active = useRef('')
  const locked = useRef(false)
  const clientSelectInputRef = useRef<HTMLInputElement>(null)
  const image = useEditor((s) => s.image)

  const save = () => {
    const item = ref.current.find((i) => i.id === active.current)
    if (item) {
      const s = useEditor.getState()
      item.edit = s.edit
      item.history = s.history
      item.index = s.index
    }
  }

  const select = async (item: Item) => {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    save()
    await useEditor.getState().openFile(item.file)
    if (
      useEditor.getState().status === 'ready' &&
      useEditor.getState().image?.name === item.file.name.replace(/\.[^.]+$/, '')
    ) {
      active.current = item.id
      setSelected(item.id)
      if (item.edit) {
        if (item.colorOnly) {
          item.edit = { ...item.edit, geometry: useEditor.getState().edit.geometry }
          item.history = [{ edit: item.edit, label: { kind: 'text', text: 'Đồng bộ màu' } }]
          item.index = 0
          item.colorOnly = false
        }
        useEditor.setState({
          edit: item.edit,
          history: item.history!,
          index: item.index!,
          snapshot: null,
        })
      }
    } else {
      ref.current = ref.current.filter((i) => i.id !== item.id)
      URL.revokeObjectURL(item.url)
      setItems([...ref.current])
    }
    setBusy(false)
    locked.current = false
  }

  const updateCurrentMeta = (patch: Partial<Pick<Item, 'rating' | 'flag'>>) => {
    const cur = ref.current.find((i) => i.id === active.current)
    if (!cur) return
    Object.assign(cur, patch)
    setItems([...ref.current])
  }

  // LightCraft-style instant keyboard culling: 0-5 stars, P=Pick, X=Reject, U=Unflag
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target
      if (
        target instanceof HTMLElement &&
        target.matches('input, textarea, select, [contenteditable]')
      ) {
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey || !active.current) return
      if (e.key >= '0' && e.key <= '5') {
        updateCurrentMeta({ rating: Number(e.key) })
      } else if (e.key.toLowerCase() === 'p') {
        updateCurrentMeta({ flag: 'pick' })
      } else if (e.key.toLowerCase() === 'x') {
        updateCurrentMeta({ flag: 'reject' })
      } else if (e.key.toLowerCase() === 'u') {
        updateCurrentMeta({ flag: 'none' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const handle = (event: Event) => {
      if (locked.current) return
      const files = (event as CustomEvent<File[]>).detail.slice(0, 60)
      const added: Item[] = files.map((file, i) => ({
        id: `${Date.now()}-${i}`,
        file,
        url: URL.createObjectURL(file),
        rating: 0,
        flag: 'none',
      }))
      save()
      ref.current = [...ref.current, ...added].slice(-120)
      setItems([...ref.current])
      if (added[0]) void select(added[0])
    }
    window.addEventListener('sac:files', handle)
    return () => window.removeEventListener('sac:files', handle)
  }, [])

  useEffect(() => () => ref.current.forEach((i) => URL.revokeObjectURL(i.url)), [])

  // Studio Hot Folder Live Tether: auto-imports incoming camera shots and applies current grade
  useEffect(() => {
    const bridge = window.sacDesktop
    if (!bridge?.onHotFolderFile) return
    return bridge.onHotFolderFile(({ name, bytes }) => {
      if (locked.current) return
      const ext = name.split('.').pop()?.toLowerCase() ?? ''
      const mimeMap: Record<string, string> = {
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        png: 'image/png',
        webp: 'image/webp',
        heic: 'image/heic',
      }
      const copy = new Uint8Array(bytes)
      const file = new File([copy], name, { type: mimeMap[ext] ?? '' })
      const currentState = useEditor.getState()
      const inheritEdit = currentState.image
        ? {
            ...freshEdit(1, 1),
            adjustments: structuredClone(currentState.edit.adjustments),
            grade: structuredClone(currentState.edit.grade),
          }
        : undefined

      const added: Item = {
        id: `hot-${Date.now()}`,
        file,
        url: URL.createObjectURL(file),
        edit: inheritEdit,
        colorOnly: Boolean(inheritEdit),
        rating: 0,
        flag: 'none',
      }
      save()
      ref.current = [...ref.current, added].slice(-120)
      setItems([...ref.current])
      void select(added)
      useEditor.getState().notify({
        kind: 'info',
        message: `Chụp trực tiếp: đã nhận "${name}"${inheritEdit ? ' và tự áp công thức màu hiện tại' : ''}.`,
      })
    })
  }, [])

  const toggleHotFolder = async () => {
    const bridge = window.sacDesktop
    if (!bridge?.startHotFolder) {
      useEditor.getState().notify({
        kind: 'info',
        message: 'Chế độ Chụp Trực Tiếp (Hot Folder) hoạt động trên ứng dụng Windows ICTC-Studio-Pro.exe.',
      })
      return
    }
    if (hotFolder) {
      await bridge.stopHotFolder()
      setHotFolder(null)
      useEditor.getState().notify({ kind: 'info', message: 'Đã dừng theo dõi thư mục Chụp Trực Tiếp.' })
    } else {
      const res = await bridge.startHotFolder()
      if (res.active && res.folder) {
        setHotFolder(res.folder)
        useEditor.getState().notify({
          kind: 'info',
          message: `Đang theo dõi thư mục "${res.folder}". Ảnh mới chụp sẽ tự hiện và áp màu tức thì!`,
        })
      }
    }
  }

  const runBatchAiBeauty = async () => {
    const targets = visibleItems
    if (locked.current || targets.length === 0) return
    locked.current = true
    setBusy(true)
    save()
    let enhanced = 0
    const preset = {
      ...DEFAULT_FACE_BEAUTY,
      faceRelight: 16,
      autoHeal: 24,
      wrinkleSoften: 14,
      darkCircles: 24,
      eyeBrighten: 18,
      eyeCleanCatchlight: 22,
      teethWhiten: 10,
      lipTint: 6,
      cheekBlush: 4,
    }
    for (let i = 0; i < targets.length; i++) {
      const item = targets[i]
      setProgress(`AI Làm đẹp ${i + 1}/${targets.length}`)
      let bitmap: ImageBitmap | undefined
      try {
        const decoded = await decodeBlob(item.file, item.file.name)
        bitmap = decoded.bitmap
        const c = document.createElement('canvas')
        c.width = bitmap.width
        c.height = bitmap.height
        c.getContext('2d')!.drawImage(bitmap, 0, 0)
        const faces = await detectFaces(c)
        if (faces.length > 0) {
          const out = document.createElement('canvas')
          renderFaceBeauty(c, out, faces, preset)
          const blob = await new Promise<Blob | null>((res) => out.toBlob(res, 'image/jpeg', 0.95))
          if (blob) {
            URL.revokeObjectURL(item.url)
            item.file = new File([blob], item.file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
            item.url = URL.createObjectURL(item.file)
            enhanced++
          }
        }
      } catch {
        /* skip unreadable photo */
      } finally {
        bitmap?.close()
      }
    }
    setItems([...ref.current])
    const cur = ref.current.find((i) => i.id === active.current)
    setBusy(false)
    setProgress('')
    locked.current = false
    if (cur) void select(cur)
    useEditor.getState().notify({
      kind: 'info',
      message: `AI 468 điểm đã làm đẹp tự động (xóa mụn, rãnh cười, sáng mắt, trắng răng) cho ${enhanced}/${targets.length} ảnh!`,
    })
  }

  const runAutoCull = async () => {
    if (locked.current || ref.current.length === 0) return
    locked.current = true
    setBusy(true)
    save()
    let rejected = 0
    let picked = 0
    const reports: CullReport[] = []
    for (let i = 0; i < ref.current.length; i++) {
      const item = ref.current[i]
      setProgress(`AI lọc & gom cụm ${i + 1}/${ref.current.length}`)
      let bitmap: ImageBitmap | undefined
      try {
        const decoded = await decodeBlob(item.file, item.file.name)
        bitmap = decoded.bitmap
        const report = await analyzePhotoForCull(bitmap, true)
        item.cull = report
        reports.push(report)
      } catch {
        /* skip unreadable file */
      } finally {
        bitmap?.close()
      }
    }
    const { groupCount, duplicatesMarked } = groupBurstShots(reports)
    for (const item of ref.current) {
      if (!item.cull) continue
      item.flag = item.cull.suggestedFlag
      item.rating = item.cull.suggestedRating
      if (item.cull.suggestedFlag === 'reject') rejected++
      if (item.cull.suggestedFlag === 'pick') picked++
    }
    setItems([...ref.current])
    setBusy(false)
    setProgress('')
    locked.current = false
    void window.sacDesktop?.trackEvent('ai_auto_cull', { total: ref.current.length, rejected, groupCount })
    useEditor.getState().notify({
      kind: 'info',
      message: `AI đã quét ${ref.current.length} ảnh (${groupCount} cụm cảnh, ${duplicatesMarked} tấm trùng góc): ${picked} ảnh Đẹp nhất (✓), ${rejected} ảnh Lỗi mờ/nhắm mắt (✕).`,
    })
  }

  const exportClientGallery = async () => {
    const targets = visibleItems
    if (locked.current || targets.length === 0) return
    const title = window.prompt('Tên Album gửi khách chọn ảnh (mở trực tiếp trên điện thoại/Zalo):', 'Album Chọn Ảnh Studio')
    if (!title?.trim()) return
    locked.current = true
    setBusy(true)
    save()
    const proofItems: ProofingItem[] = []
    for (let i = 0; i < targets.length; i++) {
      const item = targets[i]
      setProgress(`Tạo Album khách ${i + 1}/${targets.length}`)
      let bitmap: ImageBitmap | undefined
      try {
        const decoded = await decodeBlob(item.file, item.file.name)
        bitmap = decoded.bitmap
        proofItems.push({
          fileName: item.file.name,
          stem: fileStem(item.file.name),
          dataUrl: buildProofingDataUrl(bitmap, `${title.trim()} · ICTC`),
          rating: item.rating,
        })
      } catch {
        /* skip unreadable */
      } finally {
        bitmap?.close()
      }
    }
    const html = buildClientProofingHtml(proofItems, title.trim())
    downloadBlob(
      new Blob([html], { type: 'text/html;charset=utf-8' }),
      `Album-Khach-Chon-${title.trim().replace(/[^a-zA-Z0-9_-]/g, '_')}.html`,
    )
    setBusy(false)
    setProgress('')
    locked.current = false
    useEditor.getState().notify({
      kind: 'info',
      message: `Đã xuất Album khách chọn (${proofItems.length} ảnh, có watermark mờ) dạng 1 file .html — gửi thẳng qua Zalo cho khách chọn & ghi chú!`,
    })
  }

  const importClientSelection = async (file: File) => {
    try {
      const map = parseClientSelection(await file.text())
      if (map.size === 0) {
        useEditor.getState().notify({ kind: 'error', message: 'Không tìm thấy danh sách ảnh đã chọn trong tệp này.' })
        return
      }
      let matched = 0
      for (const item of ref.current) {
        const stem = fileStem(item.file.name)
        const hit = map.get(stem)
        if (hit) {
          item.flag = 'pick'
          item.rating = Math.max(item.rating, 5)
          item.clientNote = hit.note || undefined
          matched++
        }
      }
      setItems([...ref.current])
      setFilter('pick')
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã khớp ${matched}/${map.size} file gốc (RAW/JPG) khách chốt & gắn cờ Chọn (✓). Di chuột vào ảnh để xem ghi chú khách!`,
      })
    } catch {
      useEditor.getState().notify({ kind: 'error', message: 'Không đọc được tệp danh sách khách chốt.' })
    }
  }

  const runHdrMerge = async () => {
    const targets = visibleItems.slice(0, 5)
    if (locked.current || targets.length < 2) return
    locked.current = true
    setBusy(true)
    save()
    const bitmaps: ImageBitmap[] = []
    try {
      for (let i = 0; i < targets.length; i++) {
        setProgress(`Đang nạp ảnh HDR ${i + 1}/${targets.length}`)
        const decoded = await decodeBlob(targets[i].file, targets[i].file.name)
        bitmaps.push(decoded.bitmap)
      }
      setProgress(`Đang ghép HDR Exposure Fusion (${bitmaps.length} ảnh)…`)
      const blob = await mergeHdrExposureFusion(bitmaps)
      const hdrFile = new File([blob], `ICTC-HDR-${targets.length}shots.png`, { type: 'image/png' })
      await useEditor.getState().openFile(hdrFile)
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã ghép HDR (Mertens Exposure Fusion) từ ${bitmaps.length} ảnh lệch sáng thành công!`,
      })
    } catch (err) {
      useEditor.getState().notify({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Ghép ảnh HDR thất bại.',
      })
    } finally {
      bitmaps.forEach((b) => b.close())
      setBusy(false)
      setProgress('')
      locked.current = false
    }
  }

  const runImportLrcat = async () => {
    const bridge = window.sacDesktop
    if (!bridge?.importLightroomCatalog) {
      useEditor.getState().notify({
        kind: 'error',
        message: 'Đọc Catalog Lightroom Classic (.lrcat) chỉ hoạt động trên ứng dụng Windows (.exe).',
      })
      return
    }
    setBusy(true)
    try {
      const res = await bridge.importLightroomCatalog()
      if (res.canceled) return
      if (!res.ok || !res.entries) {
        useEditor.getState().notify({ kind: 'error', message: res.error || 'Không đọc được catalog .lrcat.' })
        return
      }
      const byStem = new Map(res.entries.map((e) => [e.stem, e]))
      let matched = 0
      for (const item of ref.current) {
        const hit = byStem.get(fileStem(item.file.name))
        if (hit) {
          item.rating = hit.rating
          item.flag = hit.flag
          if (hit.colorLabel) item.clientNote = `LR: ${hit.colorLabel}`
          matched++
        }
      }
      setItems([...ref.current])
      useEditor.getState().notify({
        kind: 'info',
        message: `Đã đọc chỉ-đọc "${res.catalogName}" (${res.total} ảnh trong Lightroom) — khớp ${matched}/${ref.current.length} ảnh đang mở (sao & cờ Chọn/Loại).`,
      })
    } finally {
      setBusy(false)
    }
  }

  const visibleItems = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'pick') return item.flag === 'pick'
      if (filter === 'reject') return item.flag === 'reject'
      if (filter === '3plus') return item.rating >= 3
      if (filter === '5star') return item.rating === 5
      return true
    })
  }, [items, filter])

  const currentItem = items.find((i) => i.id === selected)

  const sync = () => {
    save()
    const s = useEditor.getState()
    const targets = visibleItems.filter((i) => i.id !== active.current)
    for (const item of targets) {
      item.edit = {
        ...freshEdit(1, 1),
        adjustments: structuredClone(s.edit.adjustments),
        grade: structuredClone(s.edit.grade),
      }
      item.colorOnly = true
      item.history = [{ edit: item.edit, label: { kind: 'text', text: 'Đồng bộ màu' } }]
      item.index = 0
    }
    useEditor.getState().notify({
      kind: 'info',
      message: `Đã đồng bộ màu cho ${targets.length} ảnh đang lọc. Khung cắt từng ảnh được giữ an toàn.`,
    })
  }

  const smartSync = async () => {
    const s = useEditor.getState()
    const targets = visibleItems.filter((i) => i.id !== active.current)
    if (locked.current || !s.image || targets.length === 0) return
    locked.current = true
    setBusy(true)
    save()
    const masterLum = measureMedianLuminance(s.image.bitmap)
    const masterWb = measureWbCast(s.image.bitmap)
    let synced = 0
    for (const item of targets) {
      setProgress(`AI Đồng bộ ${synced + 1}/${targets.length}`)
      const adj = structuredClone(s.edit.adjustments)
      let bitmap: ImageBitmap | undefined
      try {
        const decoded = await decodeBlob(item.file, item.file.name)
        bitmap = decoded.bitmap
        const targetLum = measureMedianLuminance(bitmap)
        const targetWb = measureWbCast(bitmap)
        const deltaEv = Math.max(
          -1.2,
          Math.min(1.2, Math.log2(Math.max(0.05, masterLum) / Math.max(0.05, targetLum)) * 0.65),
        )
        const deltaTemp = Math.round(
          Math.max(-25, Math.min(25, ((masterWb.rRatio - targetWb.rRatio) - (masterWb.bRatio - targetWb.bRatio)) * 42)),
        )
        adj.exposure = Math.max(-5, Math.min(5, Number((adj.exposure + deltaEv).toFixed(2))))
        adj.temperature = Math.max(-100, Math.min(100, adj.temperature + deltaTemp))
      } catch {
        /* keep master exposure */
      } finally {
        bitmap?.close()
      }
      item.edit = { ...freshEdit(1, 1), adjustments: adj, grade: structuredClone(s.edit.grade) }
      item.colorOnly = true
      item.history = [{ edit: item.edit, label: { kind: 'text', text: 'AI Đồng bộ Sáng & WB' } }]
      item.index = 0
      synced++
    }
    setBusy(false)
    setProgress('')
    locked.current = false
    useEditor.getState().notify({
      kind: 'info',
      message: `Đã đồng bộ màu + tự cân phơi sáng & cân bằng trắng (WB) cho ${synced} ảnh theo ảnh chuẩn.`,
    })
  }

  const batch = async () => {
    const list = visibleItems
    if (locked.current || !list.length) return
    locked.current = true
    setBusy(true)
    save()
    const entries: { name: string; bytes: Uint8Array }[] = []
    const errors: string[] = []
    const options = useEditor.getState().exportOptions
    for (let i = 0; i < list.length; i++) {
      const item = list[i]
      setProgress(`Đang xuất ${i + 1}/${list.length}`)
      let bitmap: ImageBitmap | undefined
      try {
        const img = await decodeBlob(item.file, item.file.name)
        bitmap = img.bitmap
        const base = freshEdit(bitmap.width, bitmap.height)
        const edit = item.edit
          ? { ...item.edit, geometry: item.colorOnly ? base.geometry : item.edit.geometry }
          : base
        const blob = await renderToBlob(bitmap, edit, options)
        entries.push({
          name: `${String(i + 1).padStart(2, '0')}-${img.name}-ICTC.${extensionFor(options.format)}`,
          bytes: new Uint8Array(await blob.arrayBuffer()),
        })
      } catch (e) {
        errors.push(`${item.file.name}: ${e instanceof Error ? e.message : String(e)}`)
      } finally {
        bitmap?.close()
      }
    }
    if (errors.length) {
      entries.push({
        name: 'Anh-khong-xuat-duoc.txt',
        bytes: new TextEncoder().encode(errors.join('\n')),
      })
    }
    if (entries.length) downloadBlob(zipFiles(entries), 'ICTC-Studio-Pro-Bo-anh.zip')
    setBusy(false)
    setProgress('')
    locked.current = false
    void window.sacDesktop?.trackEvent('batch_zip', { count: list.length })
    useEditor.getState().notify({
      kind: errors.length ? 'error' : 'info',
      message: `Đã xuất ${entries.length - (errors.length ? 1 : 0)} ảnh.${errors.length ? ` ${errors.length} ảnh lỗi, xem tệp báo cáo trong ZIP.` : ''}`,
    })
  }

  return (
    <footer className="library">
      <div className="library-label">
        <strong>THƯ VIỆN · LỌC ẢNH</strong>
        <span>
          {items.length
            ? `${visibleItems.length}/${items.length} ảnh`
            : 'Mở nhiều ảnh · Phím 0–5★, P chọn, X loại'}
        </span>
        {items.length > 0 && (
          <div className="cull-filters">
            {([
              ['all', 'Tất cả'],
              ['pick', '✓ Chọn'],
              ['3plus', '≥3★'],
              ['5star', '5★'],
              ['reject', '✕ Loại'],
            ] as const).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                className={filter === mode ? 'active' : ''}
                onClick={() => setFilter(mode)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="filmstrip">
        {visibleItems.map((item) => (
          <button
            key={item.id}
            disabled={busy}
            className={`film-item${selected === item.id ? ' active' : ''}${item.flag === 'reject' ? ' film-item--reject' : ''}`}
            title={`${item.file.name}${item.rating ? ` · ${item.rating}★` : ''}${item.cull ? ` · Điểm ${item.cull.overallScore}/100 · Nét ${item.cull.sharpness}/100${item.cull.sceneGroup ? ` · Cụm #${item.cull.sceneGroup}` : ''}${item.cull.issues.length ? ` (${item.cull.issues.join(', ')})` : ' (Đạt)'}` : ''}${item.clientNote ? ` · Ghi chú khách: ${item.clientNote}` : ''}`}
            onClick={() => void select(item)}
          >
            <img src={item.url} alt={item.file.name} />
            {item.flag !== 'none' && (
              <span className={`film-flag film-flag--${item.flag}`}>
                {item.flag === 'pick' ? '✓' : '✕'}
              </span>
            )}
            {item.clientNote ? (
              <span className="film-issue" style={{ background: '#7c3aed' }} title={item.clientNote}>
                ✎ {item.clientNote.slice(0, 14)}
              </span>
            ) : item.cull && item.cull.issues.length > 0 ? (
              <span className="film-issue">{item.cull.issues[0]}</span>
            ) : null}
            {item.rating > 0 && <span className="film-stars">{'★'.repeat(item.rating)}</span>}
          </button>
        ))}
      </div>

      <div className="library-actions">
        {currentItem && !progress && (
          <div className="cull-controls" title="Phím tắt: P = Chọn, X = Loại, 0–5 = Đánh sao">
            <button
              type="button"
              className={`btn${currentItem.flag === 'pick' ? ' btn--active' : ''}`}
              onClick={() =>
                updateCurrentMeta({ flag: currentItem.flag === 'pick' ? 'none' : 'pick' })
              }
            >
              ✓
            </button>
            <button
              type="button"
              className={`btn${currentItem.flag === 'reject' ? ' btn--active' : ''}`}
              onClick={() =>
                updateCurrentMeta({ flag: currentItem.flag === 'reject' ? 'none' : 'reject' })
              }
            >
              ✕
            </button>
            <div className="star-row">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={currentItem.rating >= n ? 'on' : ''}
                  onClick={() =>
                    updateCurrentMeta({ rating: currentItem.rating === n ? 0 : n })
                  }
                >
                  ★
                </button>
              ))}
            </div>
          </div>
        )}
        {progress ? (
          <span>{progress}</span>
        ) : (
          <>
            <button
              className={`btn${hotFolder ? ' btn--active' : ''}`}
              disabled={busy}
              onClick={() => void toggleHotFolder()}
              title={
                hotFolder
                  ? `Đang theo dõi: ${hotFolder} (Bấm để dừng)`
                  : 'Chọn thư mục Chụp Trực Tiếp (Hot Folder / Tether) — ảnh mới tự hiện & áp màu'
              }
            >
              {hotFolder ? '● Đang nhận ảnh' : 'Chụp trực tiếp'}
            </button>
            <button
              className="btn"
              disabled={busy || !items.length}
              onClick={() => void runAutoCull()}
              title="AI tự động quét độ nét, nhắm mắt, biểu cảm, gom cụm ảnh trùng góc & chọn tấm đẹp nhất từng cụm"
            >
              AI Lọc & Gom cụm
            </button>
            <button
              className="btn"
              disabled={busy || !visibleItems.length}
              onClick={() => void exportClientGallery()}
              title="Xuất 1 file Album HTML (có watermark mờ) gửi Zalo cho khách chọn ảnh & ghi chú trực tiếp trên điện thoại"
            >
              Album khách chọn
            </button>
            <button
              className="btn"
              disabled={busy || !items.length}
              onClick={() => clientSelectInputRef.current?.click()}
              title="Nhập tệp .ictc-select.json (hoặc danh sách .txt) khách gửi về để tự khớp file gốc RAW/JPG & hiện ghi chú"
            >
              Nhập khách chốt
            </button>
            <input
              ref={clientSelectInputRef}
              type="file"
              hidden
              accept=".json,.txt"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void importClientSelection(f)
                e.target.value = ''
              }}
            />
            <button
              className="btn"
              disabled={busy || !visibleItems.length}
              onClick={() => void runBatchAiBeauty()}
              title="Chạy AI 468 điểm làm đẹp tự động (xóa mụn, rãnh cười, sáng mắt, trắng răng) cho cả bộ ảnh đang lọc"
            >
              AI Làm đẹp cả bộ
            </button>
            <button
              className="btn"
              disabled={busy || visibleItems.length < 2}
              onClick={() => void runHdrMerge()}
              title="Ghép 2–5 ảnh chụp lệch sáng (-2/0/+2 EV) đang lọc thành 1 ảnh HDR dải động rộng (Mertens Exposure Fusion)"
            >
              Ghép HDR ({Math.min(5, visibleItems.length)})
            </button>
            <button
              className="btn"
              disabled={busy || !items.length}
              onClick={() => void runImportLrcat()}
              title="Đọc trực tiếp tệp Catalog Lightroom Classic (.lrcat — chỉ đọc, không sửa file gốc) để đồng bộ sao & cờ Chọn/Loại"
            >
              Nhập .lrcat
            </button>
            <button className="btn" disabled={busy || !image || visibleItems.length < 2} onClick={sync}>
              Đồng bộ màu
            </button>
            <button
              className="btn"
              disabled={busy || !image || visibleItems.length < 2}
              onClick={() => void smartSync()}
              title="Đồng bộ màu + tự cân bù lệch phơi sáng giữa các ảnh đang lọc"
            >
              Đồng bộ thông minh
            </button>
            <button className="btn btn--primary" disabled={busy || !visibleItems.length} onClick={() => void batch()}>
              Xuất ZIP ({visibleItems.length})
            </button>
          </>
        )}
      </div>
    </footer>
  )
}
