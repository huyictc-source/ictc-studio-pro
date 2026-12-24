/**
 * 3D Relight AI & Atmosphere AI Engine (Luminar Neo-inspired, 100% local).
 *
 * Computes a smooth pseudo-3D depth map (0 = Near/Subject, 1 = Far/Background)
 * combining subject foreground centrality, warm/skin presence and vertical
 * perspective depth, then applies independent Near/Far lighting, color temperature
 * and volumetric 3D atmospheric mist that wraps naturally around subjects.
 */

export type StudioLightPresetId =
  | 'window'
  | 'softbox'
  | 'rembrandt'
  | 'butterfly'
  | 'rim'
  | 'golden_hour'
  | 'high_key'
  | 'low_key'

export interface RelightOptions {
  nearBrightness: number // -50..100
  farBrightness: number // -80..50
  depthSplit: number // 15..85 (where near transitions to far)
  nearWarmth: number // -50..50
  farWarmth: number // -50..50
  atmosphereMist: number // 0..100 (volumetric 3D fog/haze)
  mistWarmth: number // -50..50 (cool morning mist <-> golden sunset haze)
  /** Directional studio key-light angle in degrees (0 = left, 90 = top, 180 = right). */
  lightAngle?: number
  /** Soften harsh contrast shadows on face/subject (0..100). */
  softenHarsh?: number
  /** Rim-light edge highlight strength (0..100). */
  rimStrength?: number
  showDepthMap: boolean
}

export const STUDIO_LIGHTING_PRESETS: { id: StudioLightPresetId; name: string; opts: Partial<RelightOptions> }[] = [
  { id: 'window', name: 'Ánh sáng cửa sổ', opts: { nearBrightness: 28, farBrightness: -14, depthSplit: 52, nearWarmth: 6, farWarmth: -6, lightAngle: 25, softenHarsh: 22, rimStrength: 0 } },
  { id: 'softbox', name: 'Softbox Studio', opts: { nearBrightness: 32, farBrightness: -22, depthSplit: 48, nearWarmth: 2, farWarmth: -4, lightAngle: 65, softenHarsh: 35, rimStrength: 10 } },
  { id: 'rembrandt', name: 'Rembrandt 45°', opts: { nearBrightness: 26, farBrightness: -36, depthSplit: 44, nearWarmth: 10, farWarmth: -10, lightAngle: 38, softenHarsh: 10, rimStrength: 18 } },
  { id: 'butterfly', name: 'Butterfly Beauty', opts: { nearBrightness: 30, farBrightness: -18, depthSplit: 50, nearWarmth: 4, farWarmth: 0, lightAngle: 90, softenHarsh: 28, rimStrength: 12 } },
  { id: 'rim', name: 'Rim Light Viền Tóc', opts: { nearBrightness: 14, farBrightness: -30, depthSplit: 46, nearWarmth: 6, farWarmth: -12, lightAngle: 155, softenHarsh: 8, rimStrength: 45 } },
  { id: 'golden_hour', name: 'Golden Hour', opts: { nearBrightness: 22, farBrightness: -8, depthSplit: 55, nearWarmth: 24, farWarmth: 18, atmosphereMist: 18, mistWarmth: 36, lightAngle: 20, rimStrength: 24 } },
  { id: 'high_key', name: 'High Key Sáng Trong', opts: { nearBrightness: 38, farBrightness: 22, depthSplit: 56, nearWarmth: 0, farWarmth: 0, softenHarsh: 40, rimStrength: 0 } },
  { id: 'low_key', name: 'Low Key Tạp Chí', opts: { nearBrightness: 12, farBrightness: -54, depthSplit: 42, nearWarmth: 4, farWarmth: -12, softenHarsh: 6, rimStrength: 28 } },
]

export const DEFAULT_RELIGHT: RelightOptions = {
  nearBrightness: 26,
  farBrightness: -18,
  depthSplit: 50,
  nearWarmth: 8,
  farWarmth: -8,
  atmosphereMist: 0,
  mistWarmth: 12,
  showDepthMap: false,
}

export function renderRelight3D(
  source: HTMLCanvasElement,
  target: HTMLCanvasElement,
  opts: RelightOptions,
): void {
  const w = source.width
  const h = source.height
  target.width = w
  target.height = h
  const ctx = target.getContext('2d')!
  ctx.drawImage(source, 0, 0)

  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data

  const split = opts.depthSplit / 100
  const nearEv = (opts.nearBrightness / 100) * 0.55
  const farEv = (opts.farBrightness / 100) * 0.6
  const nearW = (opts.nearWarmth / 100) * 0.16
  const farW = (opts.farWarmth / 100) * 0.16
  const mist = (opts.atmosphereMist / 100) * 0.72
  const mw = opts.mistWarmth / 100
  const mistR = Math.round(220 + mw * 32)
  const mistG = Math.round(226 + mw * 14)
  const mistB = Math.round(238 - mw * 36)

  for (let y = 0; y < h; y++) {
    const ny = y / Math.max(1, h - 1) // 0 top (far sky) -> 1 bottom (near ground)
    for (let x = 0; x < w; x++) {
      const nx = x / Math.max(1, w - 1)
      const i = (y * w + x) * 4
      const r = d[i], g = d[i + 1], b = d[i + 2]

      // Pseudo-3D depth heuristic:
      // - Upper frame tends further (sky/horizon); lower center tends closer (subject)
      const dx = (nx - 0.5) * 1.45
      const dy = (ny - 0.58) * 1.15
      const radialFar = Math.min(1, Math.hypot(dx, dy))
      const verticalFar = 1 - ny * 0.75
      // Skin / foreground warm subject cue pulls depth closer
      const isSkin = r > 75 && r > g + 8 && g > b - 6 && r - b > 14 ? 0.28 : 0
      const rawDepth = Math.max(0, Math.min(1, radialFar * 0.58 + verticalFar * 0.42 - isSkin))

      // Smooth transition around depthSplit
      const t = Math.max(0, Math.min(1, (rawDepth - (split - 0.28)) / 0.56))
      const farMask = t * t * (3 - 2 * t)
      const nearMask = 1 - farMask

      if (opts.showDepthMap) {
        const v = Math.round((1 - farMask) * 255)
        d[i] = v
        d[i + 1] = Math.round(v * 0.85)
        d[i + 2] = Math.min(255, v + 30)
        continue
      }

      // Apply Near / Far exposure & color temperature
      const ev = nearEv * nearMask + farEv * farMask
      const gain = Math.pow(2, ev)
      const warm = nearW * nearMask + farW * farMask

      let nr = r * gain * (1 + warm)
      let ng = g * gain * (1 + warm * 0.2)
      let nb = b * gain * (1 - warm)

      // Volumetric 3D Atmospheric Mist (wraps behind subject into far plane)
      if (mist > 0.001) {
        const fogAmt = mist * Math.pow(farMask, 1.35) * (0.45 + 0.55 * (1 - ny * 0.4))
        nr = nr * (1 - fogAmt) + mistR * fogAmt
        ng = ng * (1 - fogAmt) + mistG * fogAmt
        nb = nb * (1 - fogAmt) + mistB * fogAmt
      }

      d[i] = Math.max(0, Math.min(255, Math.round(nr)))
      d[i + 1] = Math.max(0, Math.min(255, Math.round(ng)))
      d[i + 2] = Math.max(0, Math.min(255, Math.round(nb)))
    }
  }

  ctx.putImageData(img, 0, 0)
}
