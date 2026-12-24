/**
 * Procedural Optical & Atmospheric Overlays Engine (100% copyright-free math/Canvas2D).
 *
 * Generates high-resolution, studio-grade optical light overlays with Screen/Add blending:
 *  - sun_rays: Warm volumetric God Rays with draggable sun origin
 *  - lens_flare: Anamorphic & optical prism flare along axis through image center
 *  - floating_bokeh: Multi-depth dreamy golden/cream bokeh orbs
 *  - sakura_petals: Drifting translucent cherry blossom petals
 *  - snowfall: Multi-layer soft bokeh winter snowflakes
 *  - gentle_rain: Angled cinematic rain streaks
 *  - fireworks: Radiant night festival starburst trails
 */

export type OverlayType =
  | 'sun_rays'
  | 'light_leak'
  | 'lens_flare'
  | 'floating_bokeh'
  | 'sakura_petals'
  | 'snowfall'
  | 'gentle_rain'
  | 'fireworks'

export interface OverlayOptions {
  type: OverlayType
  originX: number // 0..1 (draggable light source / burst center)
  originY: number // 0..1
  intensity: number // 0..100
  scale: number // 50..180 (%)
  warmth: number // -50..50
  seed: number // 1..99
}

export const OVERLAY_ITEMS: { id: OverlayType; name: string; desc: string }[] = [
  { id: 'sun_rays', name: 'Tia Nắng Xiên', desc: 'Ánh nắng xuyên mây/tán lá (kéo thả tâm nắng)' },
  { id: 'light_leak', name: 'Lọt Sáng Phim 35mm', desc: 'Vệt lọt sáng cam đỏ hoài cổ (kéo thả cạnh sáng)' },
  { id: 'lens_flare', name: 'Lóa Ống Kính', desc: 'Vệt flare điện ảnh & cầu vồng quang học' },
  { id: 'floating_bokeh', name: 'Hạt Nắng Bokeh', desc: 'Đốm sáng bokeh tròn lung linh đa tầng' },
  { id: 'sakura_petals', name: 'Cánh Hoa Anh Đào', desc: 'Cánh hoa hồng phấn bay nhẹ lãng mạn' },
  { id: 'snowfall', name: 'Tuyết Rơi Mùa Đông', desc: 'Bông tuyết mờ đa chiều có chiều sâu' },
  { id: 'gentle_rain', name: 'Mưa Nhẹ Điện Ảnh', desc: 'Hạt mưa chéo tinh tế cho ảnh phố đêm/cảm xúc' },
  { id: 'fireworks', name: 'Pháo Hoa Đêm', desc: 'Chùm tia pháo hoa rực rỡ hòa sáng tự nhiên' },
]

export const DEFAULT_OVERLAY: OverlayOptions = {
  type: 'sun_rays',
  originX: 0.78,
  originY: 0.16,
  intensity: 68,
  scale: 100,
  warmth: 18,
  seed: 7,
}

function mulberry32(seed: number) {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function renderOverlay(
  source: HTMLCanvasElement,
  target: HTMLCanvasElement,
  opts: OverlayOptions,
): void {
  const w = source.width
  const h = source.height
  target.width = w
  target.height = h
  const ctx = target.getContext('2d')!
  ctx.drawImage(source, 0, 0)

  const alpha = opts.intensity / 100
  if (alpha <= 0.005) return

  const ox = opts.originX * w
  const oy = opts.originY * h
  const diag = Math.hypot(w, h)
  const sc = opts.scale / 100
  const rand = mulberry32(opts.seed * 7919 + 13)
  const wm = opts.warmth / 50 // -1..1
  const rCol = Math.min(255, Math.round(255))
  const gCol = Math.min(255, Math.max(170, Math.round(228 + wm * 16)))
  const bCol = Math.min(255, Math.max(110, Math.round(186 - wm * 64)))

  ctx.save()

  if (opts.type === 'sun_rays') {
    ctx.globalCompositeOperation = 'screen'
    // 1. Warm sun core bloom
    const sunR = diag * 0.42 * sc
    const core = ctx.createRadialGradient(ox, oy, 0, ox, oy, sunR)
    core.addColorStop(0, `rgba(255, 250, 235, ${0.85 * alpha})`)
    core.addColorStop(0.22, `rgba(${rCol}, ${gCol}, ${bCol}, ${0.52 * alpha})`)
    core.addColorStop(0.65, `rgba(${rCol}, ${gCol}, ${bCol}, ${0.14 * alpha})`)
    core.addColorStop(1, 'rgba(255, 220, 170, 0)')
    ctx.fillStyle = core
    ctx.fillRect(0, 0, w, h)

    // 2. Volumetric angled God Rays fanning from sun origin
    const rayCount = 16
    for (let i = 0; i < rayCount; i++) {
      const baseAngle = Math.atan2(h * 0.65 - oy, w * 0.5 - ox)
      const spread = (rand() - 0.5) * 1.35
      const angle = baseAngle + spread
      const len = diag * (0.55 + rand() * 0.55) * sc
      const widthDeg = (0.025 + rand() * 0.055) * sc
      const rayAlpha = (0.09 + rand() * 0.14) * alpha

      const x2 = ox + Math.cos(angle) * len
      const y2 = oy + Math.sin(angle) * len
      const grad = ctx.createLinearGradient(ox, oy, x2, y2)
      grad.addColorStop(0, `rgba(${rCol}, ${gCol}, ${bCol}, ${rayAlpha})`)
      grad.addColorStop(0.55, `rgba(${rCol}, ${gCol}, ${bCol}, ${rayAlpha * 0.45})`)
      grad.addColorStop(1, 'rgba(255, 220, 170, 0)')

      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.moveTo(ox, oy)
      ctx.lineTo(ox + Math.cos(angle - widthDeg) * len, oy + Math.sin(angle - widthDeg) * len)
      ctx.lineTo(ox + Math.cos(angle + widthDeg) * len, oy + Math.sin(angle + widthDeg) * len)
      ctx.closePath()
      ctx.fill()
    }
  } else if (opts.type === 'light_leak') {
    ctx.globalCompositeOperation = 'screen'
    // Analog 35mm film edge light leak: fiery amber-crimson soft bloom from origin edge
    const leakR = diag * 0.62 * sc
    const g1 = ctx.createRadialGradient(ox, oy, 0, ox, oy, leakR)
    g1.addColorStop(0, `rgba(255, 224, 150, ${0.88 * alpha})`)
    g1.addColorStop(0.28, `rgba(255, 118, 52, ${0.65 * alpha})`)
    g1.addColorStop(0.62, `rgba(218, 48, 68, ${0.32 * alpha})`)
    g1.addColorStop(1, 'rgba(180, 20, 40, 0)')
    ctx.fillStyle = g1
    ctx.fillRect(0, 0, w, h)

    // Secondary soft vertical film burn band
    const bandW = w * 0.24 * sc
    const g2 = ctx.createLinearGradient(ox - bandW, 0, ox + bandW, 0)
    g2.addColorStop(0, 'rgba(255, 100, 40, 0)')
    g2.addColorStop(0.5, `rgba(255, 148, 68, ${0.36 * alpha})`)
    g2.addColorStop(1, 'rgba(255, 100, 40, 0)')
    ctx.fillStyle = g2
    ctx.fillRect(ox - bandW, 0, bandW * 2, h)
  } else if (opts.type === 'lens_flare') {
    ctx.globalCompositeOperation = 'screen'
    const cx = w * 0.5
    const cy = h * 0.5
    const vx = cx - ox
    const vy = cy - oy

    // Primary star glow
    const g0 = ctx.createRadialGradient(ox, oy, 0, ox, oy, diag * 0.28 * sc)
    g0.addColorStop(0, `rgba(255,255,255,${0.9 * alpha})`)
    g0.addColorStop(0.2, `rgba(${rCol},${gCol},${bCol},${0.48 * alpha})`)
    g0.addColorStop(1, 'rgba(255,220,180,0)')
    ctx.fillStyle = g0
    ctx.fillRect(0, 0, w, h)

    // Anamorphic horizontal streak
    const streakW = w * 0.72 * sc
    const streakH = Math.max(4, h * 0.018 * sc)
    const stGrad = ctx.createLinearGradient(ox - streakW, oy, ox + streakW, oy)
    stGrad.addColorStop(0, 'rgba(130, 210, 255, 0)')
    stGrad.addColorStop(0.5, `rgba(180, 230, 255, ${0.48 * alpha})`)
    stGrad.addColorStop(1, 'rgba(130, 210, 255, 0)')
    ctx.fillStyle = stGrad
    ctx.fillRect(ox - streakW, oy - streakH * 0.5, streakW * 2, streakH)

    // Optical ghost rings along center axis
    const ghosts = [
      { t: 0.45, r: 0.045, col: '255, 196, 140' },
      { t: 0.85, r: 0.075, col: '130, 210, 255' },
      { t: 1.32, r: 0.032, col: '210, 160, 255' },
      { t: 1.75, r: 0.095, col: '255, 224, 170' },
    ]
    for (const gh of ghosts) {
      const gx = ox + vx * gh.t
      const gy = oy + vy * gh.t
      const gr = diag * gh.r * sc
      const gg = ctx.createRadialGradient(gx, gy, gr * 0.55, gx, gy, gr)
      gg.addColorStop(0, `rgba(${gh.col}, ${0.08 * alpha})`)
      gg.addColorStop(0.82, `rgba(${gh.col}, ${0.24 * alpha})`)
      gg.addColorStop(1, `rgba(${gh.col}, 0)`)
      ctx.fillStyle = gg
      ctx.beginPath()
      ctx.arc(gx, gy, gr, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (opts.type === 'floating_bokeh') {
    ctx.globalCompositeOperation = 'screen'
    const count = 42
    for (let i = 0; i < count; i++) {
      const bx = rand() * w
      const by = rand() * h
      const br = diag * (0.012 + rand() * 0.048) * sc
      const a = (0.12 + rand() * 0.28) * alpha
      const warmShift = rand() > 0.35 ? `${rCol}, ${gCol}, ${bCol}` : '255, 245, 232'
      const g = ctx.createRadialGradient(bx, by, br * 0.25, bx, by, br)
      g.addColorStop(0, `rgba(${warmShift}, ${a * 0.7})`)
      g.addColorStop(0.78, `rgba(${warmShift}, ${a})`)
      g.addColorStop(1, `rgba(${warmShift}, 0)`)
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(bx, by, br, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (opts.type === 'sakura_petals') {
    const count = 34
    for (let i = 0; i < count; i++) {
      const px = rand() * w
      const py = rand() * h
      const pr = diag * (0.008 + rand() * 0.018) * sc
      const rot = rand() * Math.PI * 2
      const a = (0.45 + rand() * 0.42) * alpha
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(rot)
      const g = ctx.createRadialGradient(0, 0, pr * 0.1, 0, 0, pr)
      g.addColorStop(0, `rgba(255, 230, 238, ${a})`)
      g.addColorStop(0.7, `rgba(250, 182, 206, ${a * 0.85})`)
      g.addColorStop(1, `rgba(244, 148, 182, ${a * 0.25})`)
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.ellipse(0, 0, pr, pr * 0.56, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  } else if (opts.type === 'snowfall') {
    ctx.globalCompositeOperation = 'screen'
    const count = 95
    for (let i = 0; i < count; i++) {
      const sx = rand() * w
      const sy = rand() * h
      const sr = diag * (0.002 + rand() * 0.009) * sc
      const a = (0.28 + rand() * 0.62) * alpha
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr)
      g.addColorStop(0, `rgba(255, 255, 255, ${a})`)
      g.addColorStop(0.6, `rgba(235, 245, 255, ${a * 0.55})`)
      g.addColorStop(1, 'rgba(235, 245, 255, 0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(sx, sy, sr, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (opts.type === 'gentle_rain') {
    ctx.globalCompositeOperation = 'screen'
    const count = 130
    ctx.lineCap = 'round'
    for (let i = 0; i < count; i++) {
      const rx = rand() * w
      const ry = rand() * h
      const len = diag * (0.025 + rand() * 0.055) * sc
      const angle = Math.PI * 0.56 + (rand() - 0.5) * 0.04
      const a = (0.14 + rand() * 0.28) * alpha
      ctx.strokeStyle = `rgba(220, 236, 255, ${a})`
      ctx.lineWidth = Math.max(1, diag * 0.0011 * sc)
      ctx.beginPath()
      ctx.moveTo(rx, ry)
      ctx.lineTo(rx + Math.cos(angle) * len, ry + Math.sin(angle) * len)
      ctx.stroke()
    }
  } else if (opts.type === 'fireworks') {
    ctx.globalCompositeOperation = 'screen'
    const bursts = [
      { x: ox, y: oy, r: diag * 0.22 * sc, col: '255, 212, 130' },
      { x: ox - w * 0.22, y: oy + h * 0.08, r: diag * 0.14 * sc, col: '255, 148, 198' },
      { x: ox + w * 0.18, y: oy + h * 0.12, r: diag * 0.12 * sc, col: '140, 222, 255' },
    ]
    for (const b of bursts) {
      const halo = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 0.8)
      halo.addColorStop(0, `rgba(${b.col}, ${0.42 * alpha})`)
      halo.addColorStop(1, `rgba(${b.col}, 0)`)
      ctx.fillStyle = halo
      ctx.beginPath()
      ctx.arc(b.x, b.y, b.r * 0.8, 0, Math.PI * 2)
      ctx.fill()

      const rays = 34
      ctx.lineCap = 'round'
      for (let i = 0; i < rays; i++) {
        const ang = (i / rays) * Math.PI * 2 + (rand() - 0.5) * 0.12
        const len = b.r * (0.45 + rand() * 0.65)
        const ex = b.x + Math.cos(ang) * len
        const ey = b.y + Math.sin(ang) * len + len * 0.14
        const lg = ctx.createLinearGradient(b.x, b.y, ex, ey)
        lg.addColorStop(0, `rgba(255, 255, 255, ${0.15 * alpha})`)
        lg.addColorStop(0.75, `rgba(${b.col}, ${0.72 * alpha})`)
        lg.addColorStop(1, `rgba(255, 255, 255, ${0.95 * alpha})`)
        ctx.strokeStyle = lg
        ctx.lineWidth = Math.max(1.2, diag * 0.0018 * sc)
        ctx.beginPath()
        ctx.moveTo(b.x, b.y)
        ctx.quadraticCurveTo((b.x + ex) * 0.5, (b.y + ey) * 0.5 - len * 0.06, ex, ey)
        ctx.stroke()
      }
    }
  }

  ctx.restore()
}
