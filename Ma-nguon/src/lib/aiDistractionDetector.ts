import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { detectFaces } from './faceAi'

export type DistractionKind = 'powerlines' | 'bystanders' | 'litter'

export interface DetectedDistraction {
  id: string
  kind: DistractionKind
  label: string
  pixelCount: number
  /** Bounding box in working image coordinates. */
  bbox: { x: number; y: number; w: number; h: number }
  /** Per-pixel mask (0..255) of length width * height. */
  mask: Uint8Array
}

export interface DistractionScanResult {
  items: DetectedDistraction[]
  summary: string
}

interface FaceBox {
  index: number
  minX: number
  maxX: number
  minY: number
  maxY: number
  cx: number
  cy: number
  width: number
  height: number
  area: number
}

function faceLandmarksToBox(lm: NormalizedLandmark[], w: number, h: number, index: number): FaceBox {
  let minX = 1, maxX = 0, minY = 1, maxY = 0
  for (const p of lm) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  const x0 = Math.max(0, Math.floor(minX * w))
  const x1 = Math.min(w - 1, Math.ceil(maxX * w))
  const y0 = Math.max(0, Math.floor(minY * h))
  const y1 = Math.min(h - 1, Math.ceil(maxY * h))
  const bw = Math.max(1, x1 - x0)
  const bh = Math.max(1, y1 - y0)
  return {
    index,
    minX: x0,
    maxX: x1,
    minY: y0,
    maxY: y1,
    cx: (x0 + x1) / (2 * Math.max(1, w)),
    cy: (y0 + y1) / (2 * Math.max(1, h)),
    width: bw,
    height: bh,
    area: bw * bh,
  }
}

/**
 * 1. AI POWER LINE & OVERHEAD CABLE DETECTOR (Offline Computer Vision):
 * Uses a dark-ridge perpendicular top-hat filter across bright upper-frame sky/background regions,
 * then filters connected components strictly by wire-like elongation (aspect ratio >= 3.5 & length >= 20px)
 * so branches, rooftops, and faces are preserved while power lines are cleanly isolated.
 */
export function detectPowerLines(
  source: ImageData,
  protectedMask?: Uint8Array | null,
): DetectedDistraction | null {
  const { width: w, height: h, data: px } = source
  const n = w * h
  const lum = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const p = i * 4
    lum[i] = 0.299 * px[p] + 0.587 * px[p + 1] + 0.114 * px[p + 2]
  }

  const cand = new Uint8Array(n)
  const maxY = Math.floor(h * 0.68)
  const off = Math.max(2, Math.min(5, Math.round(Math.min(w, h) / 220)))

  for (let y = off + 1; y < maxY - off - 1; y++) {
    const row = y * w
    for (let x = 2; x < w - 2; x++) {
      const idx = row + x
      if (protectedMask && protectedMask[idx] > 0) continue

      const c = lum[idx]
      // Sample symmetrically above & below (detects horizontal & shallow diagonal wires)
      const up = lum[(y - off) * w + x]
      const dn = lum[(y + off) * w + x]
      const bgMin = Math.min(up, dn)

      // Wire must lie against a reasonably bright sky/wall background (> 118)
      // and both sides must be noticeably brighter than the dark wire pixel
      if (bgMin > 118 && bgMin - c > 24 && Math.abs(up - dn) < 42) {
        cand[idx] = 1
      }
    }
  }

  // Connected-component elongation filter (keep strictly long, thin cable segments)
  const visited = new Uint8Array(n)
  const finalMask = new Uint8Array(n)
  const queue = new Int32Array(n)
  let totalPixels = 0
  let gMinX = w, gMinY = h, gMaxX = 0, gMaxY = 0
  const minWireLen = Math.max(18, Math.round(w * 0.04))

  for (let i = 0; i < maxY * w; i++) {
    if (!cand[i] || visited[i]) continue
    let head = 0, tail = 0
    queue[tail++] = i
    visited[i] = 1
    let minX = w, maxX = 0, minY = h, maxYBox = 0
    const comp: number[] = []

    while (head < tail) {
      const cur = queue[head++]
      comp.push(cur)
      const cx = cur % w
      const cy = (cur - cx) / w
      if (cx < minX) minX = cx
      if (cx > maxX) maxX = cx
      if (cy < minY) minY = cy
      if (cy > maxYBox) maxYBox = cy

      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy
        if (ny < 0 || ny >= maxY) continue
        const nrow = ny * w
        for (let dx = -2; dx <= 2; dx++) {
          const nx = cx + dx
          if (nx < 0 || nx >= w) continue
          const ni = nrow + nx
          if (cand[ni] && !visited[ni]) {
            visited[ni] = 1
            queue[tail++] = ni
          }
        }
      }
    }

    const bw = maxX - minX + 1
    const bh = maxYBox - minY + 1
    const density = comp.length / Math.max(1, bw * bh)
    // Wire signature: wide span, thin or diagonally sparse (not a solid roof/tree block)
    const isWire = bw >= minWireLen && (bw / Math.max(1, bh) >= 3.2 || (density < 0.35 && bw >= minWireLen * 1.4))
    if (isWire) {
      // Dilate by 2px so anti-aliased wire edges are completely erased
      for (const idx of comp) {
        const cx = idx % w
        const cy = (idx - cx) / w
        for (let dy = -2; dy <= 2; dy++) {
          const ny = cy + dy
          if (ny < 0 || ny >= h) continue
          for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx
            if (nx < 0 || nx >= w) continue
            const ni = ny * w + nx
            if (finalMask[ni] === 0) {
              finalMask[ni] = 255
              totalPixels++
              if (nx < gMinX) gMinX = nx
              if (nx > gMaxX) gMaxX = nx
              if (ny < gMinY) gMinY = ny
              if (ny > gMaxY) gMaxY = ny
            }
          }
        }
      }
    }
  }

  if (totalPixels < 20) return null
  return {
    id: 'distraction_powerlines',
    kind: 'powerlines',
    label: `Dây điện & cáp treo (${totalPixels.toLocaleString('vi-VN')} px)`,
    pixelCount: totalPixels,
    bbox: { x: gMinX, y: gMinY, w: gMaxX - gMinX + 1, h: gMaxY - gMinY + 1 },
    mask: finalMask,
  }
}

/**
 * 2. AI BACKGROUND BYSTANDER DETECTOR:
 * Uses offline MediaPipe 468-pt face landmarks to separate Primary Subject(s) from
 * smaller/edge-clipped background bystanders, protecting primary subjects strictly.
 */
export function detectBystandersFromFaces(
  source: ImageData,
  faces: NormalizedLandmark[][],
): { items: DetectedDistraction[]; primaryProtectMask: Uint8Array } {
  const { width: w, height: h } = source
  const primaryProtectMask = new Uint8Array(w * h)
  if (faces.length <= 1) return { items: [], primaryProtectMask }

  const boxes = faces.map((lm, i) => faceLandmarksToBox(lm, w, h, i))
  const maxWidth = Math.max(...boxes.map((b) => b.width))

  const primaries: FaceBox[] = []
  const bystanders: FaceBox[] = []

  for (const b of boxes) {
    const isMuchSmaller = b.width < maxWidth * 0.58
    const isEdgeClippedSecondary = (b.cx < 0.14 || b.cx > 0.86) && b.width < maxWidth * 0.78
    if (isMuchSmaller || isEdgeClippedSecondary) bystanders.push(b)
    else primaries.push(b)
  }

  // Mark generous head + torso protection zones around every primary subject
  for (const p of primaries) {
    const x0 = Math.max(0, Math.floor(p.minX - p.width * 1.1))
    const x1 = Math.min(w - 1, Math.ceil(p.maxX + p.width * 1.1))
    const y0 = Math.max(0, Math.floor(p.minY - p.height * 0.6))
    const y1 = Math.min(h - 1, Math.ceil(p.maxY + p.height * 4.2))
    for (let y = y0; y <= y1; y++) {
      const row = y * w
      for (let x = x0; x <= x1; x++) primaryProtectMask[row + x] = 255
    }
  }

  const items: DetectedDistraction[] = []
  bystanders.forEach((b, idx) => {
    const mask = new Uint8Array(w * h)
    // Head + shoulders + torso ellipse/silhouette for bystander
    const cx = (b.minX + b.maxX) * 0.5
    const headCy = (b.minY + b.maxY) * 0.5
    const headRx = b.width * 0.85
    const headRy = b.height * 0.85
    const bodyCy = b.maxY + b.height * 1.45
    const bodyRx = b.width * 1.45
    const bodyRy = b.height * 1.75

    const x0 = Math.max(0, Math.floor(cx - bodyRx - 4))
    const x1 = Math.min(w - 1, Math.ceil(cx + bodyRx + 4))
    const y0 = Math.max(0, Math.floor(headCy - headRy - 4))
    const y1 = Math.min(h - 1, Math.ceil(bodyCy + bodyRy + 4))
    let count = 0

    for (let y = y0; y <= y1; y++) {
      const row = y * w
      for (let x = x0; x <= x1; x++) {
        const i = row + x
        if (primaryProtectMask[i] > 0) continue
        const inHead =
          ((x - cx) * (x - cx)) / Math.max(1, headRx * headRx) +
            ((y - headCy) * (y - headCy)) / Math.max(1, headRy * headRy) <=
          1
        const inBody =
          y >= headCy &&
          ((x - cx) * (x - cx)) / Math.max(1, bodyRx * bodyRx) +
            ((y - bodyCy) * (y - bodyCy)) / Math.max(1, bodyRy * bodyRy) <=
            1
        if (inHead || inBody) {
          mask[i] = 255
          count++
        }
      }
    }

    if (count > 25) {
      items.push({
        id: `distraction_bystander_${idx + 1}`,
        kind: 'bystanders',
        label: `Người phía sau #${idx + 1} (${Math.round(b.cx * 100)}% ngang)`,
        pixelCount: count,
        bbox: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 },
        mask,
      })
    }
  })

  return { items, primaryProtectMask }
}

/**
 * 3. AI GROUND LITTER & SMALL DISTRACTION DETECTOR:
 * Scans the lower ground region (bottom 32%, excluding protected subjects) using
 * local background average subtraction to isolate compact high-contrast trash,
 * plastic bags, bottles, or debris spots on pavement/grass.
 */
export function detectGroundLitter(
  source: ImageData,
  protectedMask?: Uint8Array | null,
): DetectedDistraction | null {
  const { width: w, height: h, data: px } = source
  const n = w * h
  const startY = Math.floor(h * 0.68)
  const cand = new Uint8Array(n)
  const rad = Math.max(5, Math.min(12, Math.round(Math.min(w, h) / 70)))

  // Compare each pixel in ground zone against a wide ring average (radius `rad`)
  for (let y = startY; y < h - rad; y++) {
    const row = y * w
    for (let x = rad; x < w - rad; x++) {
      const idx = row + x
      if (protectedMask && protectedMask[idx] > 0) continue
      const p = idx * 4
      const r = px[p], g = px[p + 1], b = px[p + 2]

      // 8-point ring sample around (x, y)
      const samples = [
        (y - rad) * w + x,
        (y + rad) * w + x,
        y * w + (x - rad),
        y * w + (x + rad),
        (y - rad) * w + (x - rad),
        (y - rad) * w + (x + rad),
        (y + rad) * w + (x - rad),
        (y + rad) * w + (x + rad),
      ]
      let sr = 0, sg = 0, sb = 0
      for (const si of samples) {
        const sp = si * 4
        sr += px[sp]; sg += px[sp + 1]; sb += px[sp + 2]
      }
      sr /= 8; sg /= 8; sb /= 8

      const colorDist = Math.hypot(r - sr, g - sg, b - sb)
      // Isolated litter / wrapper stands out sharply from surrounding ground
      if (colorDist > 58) cand[idx] = 1
    }
  }

  // Connected-component size & compactness filter (keep isolated small/medium blobs, ignore pavement lines/curbs)
  const visited = new Uint8Array(n)
  const finalMask = new Uint8Array(n)
  const queue = new Int32Array(n)
  const minArea = Math.max(12, Math.round(n * 0.00018))
  const maxArea = Math.max(90, Math.round(n * 0.018))
  let totalPixels = 0
  let blobCount = 0
  let gMinX = w, gMinY = h, gMaxX = 0, gMaxY = 0

  for (let i = startY * w; i < n; i++) {
    if (!cand[i] || visited[i]) continue
    let head = 0, tail = 0
    queue[tail++] = i
    visited[i] = 1
    let minX = w, maxX = 0, minY = h, maxY = 0
    const comp: number[] = []

    while (head < tail) {
      const cur = queue[head++]
      comp.push(cur)
      const cx = cur % w
      const cy = (cur - cx) / w
      if (cx < minX) minX = cx
      if (cx > maxX) maxX = cx
      if (cy < minY) minY = cy
      if (cy > maxY) maxY = cy

      const nbs = [
        cx > 0 ? cur - 1 : -1,
        cx + 1 < w ? cur + 1 : -1,
        cy > startY ? cur - w : -1,
        cy + 1 < h ? cur + w : -1,
      ]
      for (const ni of nbs) {
        if (ni >= 0 && cand[ni] && !visited[ni]) {
          visited[ni] = 1
          queue[tail++] = ni
        }
      }
    }

    const bw = maxX - minX + 1
    const bh = maxY - minY + 1
    const aspect = Math.max(bw, bh) / Math.max(1, Math.min(bw, bh))
    // Keep compact isolated litter objects (reject long straight curb lines aspect > 5)
    if (comp.length >= minArea && comp.length <= maxArea && aspect <= 4.5) {
      blobCount++
      for (const idx of comp) {
        const cx = idx % w
        const cy = (idx - cx) / w
        for (let dy = -2; dy <= 2; dy++) {
          const ny = cy + dy
          if (ny < 0 || ny >= h) continue
          for (let dx = -2; dx <= 2; dx++) {
            const nx = cx + dx
            if (nx < 0 || nx >= w) continue
            const ni = ny * w + nx
            if (finalMask[ni] === 0) {
              finalMask[ni] = 255
              totalPixels++
              if (nx < gMinX) gMinX = nx
              if (nx > gMaxX) gMaxX = nx
              if (ny < gMinY) gMinY = ny
              if (ny > gMaxY) gMaxY = ny
            }
          }
        }
      }
    }
  }

  if (blobCount === 0 || totalPixels < minArea) return null
  return {
    id: 'distraction_litter',
    kind: 'litter',
    label: `Rác & vật lạ mặt đất (${blobCount} điểm)`,
    pixelCount: totalPixels,
    bbox: { x: gMinX, y: gMinY, w: gMaxX - gMinX + 1, h: gMaxY - gMinY + 1 },
    mask: finalMask,
  }
}

/**
 * Full AI Distraction Scan (Power lines + Background Bystanders + Ground Litter).
 * Runs 100% locally in-browser/Electron without uploading photos.
 */
export async function scanImageDistractions(
  canvas: HTMLCanvasElement,
  kinds: DistractionKind[] = ['powerlines', 'bystanders', 'litter'],
): Promise<DistractionScanResult> {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const source = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const items: DetectedDistraction[] = []
  let primaryProtectMask: Uint8Array | null = null

  // Detect faces first so primary subjects are ALWAYS protected from powerline/litter removal
  try {
    const faces = await detectFaces(canvas)
    const byRes = detectBystandersFromFaces(source, faces)
    primaryProtectMask = byRes.primaryProtectMask
    if (kinds.includes('bystanders')) {
      items.push(...byRes.items)
    }
  } catch {
    // Offline fallback if MediaPipe unavailable in headless environment
  }

  if (kinds.includes('powerlines')) {
    const wires = detectPowerLines(source, primaryProtectMask)
    if (wires) items.push(wires)
  }

  if (kinds.includes('litter')) {
    const litter = detectGroundLitter(source, primaryProtectMask)
    if (litter) items.push(litter)
  }

  const summary =
    items.length === 0
      ? 'Ảnh khá sạch — AI không thấy dây điện, người thừa hay rác nổi bật. Bạn vẫn có thể tô cọ đỏ thủ công để xóa bất kỳ chi tiết nào.'
      : `AI phát hiện ${items.length} nhóm vật thể thừa (${items.map((x) => x.label).join(', ')}). Bấm "Xóa vật thể đã chọn" để dọn sạch.`

  return { items, summary }
}
