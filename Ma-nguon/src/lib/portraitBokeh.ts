import type { NormalizedLandmark } from '@mediapipe/tasks-vision'

export interface BokehOptions {
  /** Blur strength 0..100 (simulates f/1.2 to f/5.6) */
  blurAmount: number
  /** Subject focus radius 20..85 (% of shorter edge) */
  focusSize: number
  /** Smooth transition width 10..100 */
  feather: number
  /** Center of focus in 0..1 coordinates */
  focusX: number
  focusY: number
  /** Specular bokeh highlight glow 0..100 */
  bokehLight: number
  /** Subtle warm/cool background atmosphere tint -50..50 */
  bgDim: number
}

export const DEFAULT_BOKEH: BokehOptions = {
  blurAmount: 55,
  focusSize: 44,
  feather: 58,
  focusX: 0.5,
  focusY: 0.42,
  bokehLight: 28,
  bgDim: 10,
}

/**
 * Computes a soft portrait depth mask protecting detected faces/torso
 * (when MediaPipe landmarks are available) plus an adjustable elliptical focus plane.
 */
export function renderPortraitBokeh(
  source: HTMLCanvasElement,
  target: HTMLCanvasElement,
  options: BokehOptions,
  faces: NormalizedLandmark[][] = [],
): void {
  const w = source.width
  const h = source.height
  target.width = w
  target.height = h
  const ctx = target.getContext('2d')!
  ctx.clearRect(0, 0, w, h)

  // 1. Render blurred background layer with subtle specular bokeh lift
  const bgCanvas = document.createElement('canvas')
  bgCanvas.width = w
  bgCanvas.height = h
  const bgCtx = bgCanvas.getContext('2d')!
  const blurPx = Math.max(1, (options.blurAmount / 100) * Math.min(w, h) * 0.045)
  const brightness = 1 - (options.bgDim / 100) * 0.22
  const saturate = 1 + (options.bokehLight / 100) * 0.14
  bgCtx.filter = `blur(${blurPx.toFixed(1)}px) brightness(${brightness.toFixed(3)}) saturate(${saturate.toFixed(3)})`
  // Slightly overscan draw so blur edges never fade to transparent at frame border
  const pad = Math.ceil(blurPx * 1.5)
  bgCtx.drawImage(source, -pad, -pad, w + pad * 2, h + pad * 2)
  bgCtx.filter = 'none'

  // Optional optical bokeh highlight bloom on the blurred background
  if (options.bokehLight > 0) {
    bgCtx.save()
    bgCtx.globalCompositeOperation = 'screen'
    bgCtx.globalAlpha = (options.bokehLight / 100) * 0.24
    bgCtx.drawImage(bgCanvas, 0, 0)
    bgCtx.restore()
  }

  // 2. Build subject-sharp alpha mask
  const maskCanvas = document.createElement('canvas')
  maskCanvas.width = w
  maskCanvas.height = h
  const mCtx = maskCanvas.getContext('2d')!
  mCtx.clearRect(0, 0, w, h)

  const shortEdge = Math.min(w, h)
  const cx = options.focusX * w
  const cy = options.focusY * h
  const rx = (options.focusSize / 100) * shortEdge * 0.62
  const ry = (options.focusSize / 100) * shortEdge * 0.92
  const featherPx = Math.max(8, (options.feather / 100) * shortEdge * 0.22)

  mCtx.filter = `blur(${featherPx.toFixed(1)}px)`
  mCtx.fillStyle = '#ffffff'

  if (faces.length > 0) {
    // Protect each detected face + upper torso silhouette
    for (const face of faces) {
      let minX = 1
      let maxX = 0
      let minY = 1
      let maxY = 0
      for (const pt of face) {
        if (pt.x < minX) minX = pt.x
        if (pt.x > maxX) maxX = pt.x
        if (pt.y < minY) minY = pt.y
        if (pt.y > maxY) maxY = pt.y
      }
      const fCx = ((minX + maxX) / 2) * w
      const fCy = ((minY + maxY) / 2) * h
      const fW = (maxX - minX) * w
      const fH = (maxY - minY) * h
      const scale = Math.max(0.75, options.focusSize / 44)
      // Head + hair ellipse
      mCtx.beginPath()
      mCtx.ellipse(fCx, fCy - fH * 0.08, fW * 0.85 * scale, fH * 0.82 * scale, 0, 0, Math.PI * 2)
      mCtx.fill()
      // Shoulders / torso cone below the head
      mCtx.beginPath()
      mCtx.ellipse(fCx, fCy + fH * 1.45, fW * 1.65 * scale, fH * 1.55 * scale, 0, 0, Math.PI * 2)
      mCtx.fill()
    }
  } else {
    // General portrait / product ellipse centered at (focusX, focusY)
    mCtx.beginPath()
    mCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
    mCtx.fill()
  }
  mCtx.filter = 'none'

  // 3. Cut sharp foreground using the feathered subject mask and composite over bokeh bg
  const fgCanvas = document.createElement('canvas')
  fgCanvas.width = w
  fgCanvas.height = h
  const fgCtx = fgCanvas.getContext('2d')!
  fgCtx.drawImage(source, 0, 0)
  fgCtx.globalCompositeOperation = 'destination-in'
  fgCtx.drawImage(maskCanvas, 0, 0)

  ctx.drawImage(bgCanvas, 0, 0)
  ctx.drawImage(fgCanvas, 0, 0)
}
