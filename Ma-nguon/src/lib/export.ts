import { Renderer } from '../engine/Renderer'
import { dict } from '../i18n'
import { outputSize } from '../types/geometry'
import { workingSpace, type ColorSpace } from './colorSpace'
import { resolveRetouchedBitmap } from './retouchLayer'
import { encodeTiff16FromRgba8 } from './tiffEncode'
import type { Edit } from '../state/editorStore'

export type ExportFormat = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/tiff'
export type OutputSharpenMode = 'none' | 'screen' | 'print'

export interface WatermarkOptions {
  text: string
  position: 'bottom-right' | 'bottom-left' | 'bottom-center' | 'center'
  opacity: number // 0.1..1
  size: number // 1..5 relative scale
}

export interface ExportOptions {
  format: ExportFormat
  /** 0..1, ignored for PNG & TIFF. */
  quality: number
  /** Longest edge in pixels. Null keeps the original size. */
  maxEdge: number | null
  /** The space the file is tagged with. sRGB is the safe default everywhere. */
  colorSpace: ColorSpace
  /** Separate output sharpening calibrated for screen viewing vs 300 DPI print. */
  outputSharpen?: OutputSharpenMode
  /** Optional copyright watermark stamped cleanly at export time. */
  watermark?: WatermarkOptions
}

export const EXPORT_FORMATS: { value: ExportFormat; label: string; extension: string }[] = [
  { value: 'image/jpeg', label: 'JPEG', extension: 'jpg' },
  { value: 'image/png', label: 'PNG', extension: 'png' },
  { value: 'image/webp', label: 'WebP', extension: 'webp' },
  { value: 'image/tiff', label: 'TIFF 16-bit', extension: 'tif' },
]

export function extensionFor(format: ExportFormat): string {
  return EXPORT_FORMATS.find((f) => f.value === format)?.extension ?? 'jpg'
}

export function exportDimensions(
  width: number,
  height: number,
  maxEdge: number | null,
): { width: number; height: number } {
  if (!maxEdge) return { width, height }
  const largest = Math.max(width, height)
  if (largest <= maxEdge) return { width, height }
  const scale = maxEdge / largest
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

/**
 * Renders at full resolution on a throwaway offscreen context.
 *
 * Using a separate context rather than the preview one means the visible canvas
 * never has to resize mid-export (which would flash), and the export runs
 * through the exact same shader the user has been looking at.
 */
export async function renderToBlob(
  bitmap: ImageBitmap,
  edit: Edit,
  options: ExportOptions,
): Promise<Blob> {
  const cropped = outputSize(edit.geometry, bitmap.width, bitmap.height)
  const { width, height } = exportDimensions(cropped.width, cropped.height, options.maxEdge)

  const canvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement('canvas'), { width, height })

  // Apply optional output-specific sharpening (screen vs print) without mutating stored edit
  const effectiveEdit: Edit =
    options.outputSharpen && options.outputSharpen !== 'none'
      ? {
          ...edit,
          adjustments: {
            ...edit.adjustments,
            sharpness: Math.min(
              100,
              edit.adjustments.sharpness + (options.outputSharpen === 'print' ? 18 : 10),
            ),
          },
        }
      : edit

  // Always render in the working space, so the export runs the exact same shader
  // maths as the preview — including any non-destructive AI face retouch layer.
  // For >16MP exports without full-frame UV effects (vignette / power window),
  // render in overlapping RGBA16F tiles so half-float precision is preserved
  // without VRAM exhaustion or tile-border seams.
  const resolved = await resolveRetouchedBitmap(bitmap, effectiveEdit.faceRetouch)
  const hasFullFrameUvEffect =
    Math.abs(effectiveEdit.adjustments.vignette) > 1e-4 ||
    effectiveEdit.grade.secondaries.some((s) => s.enabled && s.window.shape !== 'none')
  const useTiled16F = width * height > 16_000_000 && !hasFullFrameUvEffect
  const renderer = new Renderer(canvas, workingSpace())
  try {
    let renderedCanvas: HTMLCanvasElement | OffscreenCanvas = canvas
    if (useTiled16F) {
      renderedCanvas = renderTiled16F(resolved.bitmap, effectiveEdit, width, height, workingSpace())
    } else {
      renderer.setImage(resolved.bitmap)
      renderer.render(effectiveEdit, width, height)
    }

    let encodable =
      options.colorSpace === workingSpace() ? renderedCanvas : convert(renderedCanvas, options.colorSpace)

    if (options.watermark?.text.trim()) {
      encodable = stampWatermark(encodable, options.watermark, options.colorSpace)
    }

    if (options.format === 'image/tiff') {
      const readCanvas = Object.assign(document.createElement('canvas'), { width, height })
      const rCtx = readCanvas.getContext('2d', { colorSpace: options.colorSpace })!
      rCtx.drawImage(encodable, 0, 0)
      const rgba = rCtx.getImageData(0, 0, width, height).data
      readCanvas.width = 0
      readCanvas.height = 0
      return encodeTiff16FromRgba8(rgba, width, height, 300)
    }

    if (encodable instanceof HTMLCanvasElement) {
      return await new Promise<Blob>((resolve, reject) => {
        encodable.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error(dict().notices.exportFailed))),
          options.format,
          options.quality,
        )
      })
    }
    return await encodable.convertToBlob({ type: options.format, quality: options.quality })
  } finally {
    renderer.dispose()
    if (resolved.isOwned) resolved.bitmap.close()
    // Export and preset thumbnails use throwaway contexts. Deleting GL objects
    // alone does not release the context slot; 18 thumbnails can otherwise evict
    // the visible editor's context on drivers limited to 16 active contexts.
    const gl = canvas.getContext('webgl2') as WebGL2RenderingContext | null
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

/**
 * Tiled 16-bit Half-Float Renderer for >16MP exports (24MP, 48MP+).
 * Renders overlapping 2048×2048 tiles inside the 16M-pixel RGBA16F budget with
 * a 64px halo margin so blur, denoise & sharpen remain seamless across tile borders.
 */
function renderTiled16F(
  bitmap: ImageBitmap,
  edit: Edit,
  width: number,
  height: number,
  colorSpace: ColorSpace,
): HTMLCanvasElement | OffscreenCanvas {
  const out =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement('canvas'), { width, height })
  const outCtx = out.getContext('2d', { colorSpace }) as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null
  if (!outCtx) return out

  const TILE = 2048
  const PAD = 64
  const tileCanvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(TILE + PAD * 2, TILE + PAD * 2)
      : Object.assign(document.createElement('canvas'), { width: TILE + PAD * 2, height: TILE + PAD * 2 })
  const tileRenderer = new Renderer(tileCanvas, colorSpace)
  try {
    tileRenderer.setImage(bitmap)
    const crop = edit.geometry.crop
    const baseLeft = crop.cx - crop.width / 2
    const baseTop = crop.cy - crop.height / 2

    for (let ty = 0; ty < height; ty += TILE) {
      const th = Math.min(TILE, height - ty)
      const py0 = Math.max(0, ty - PAD)
      const py1 = Math.min(height, ty + th + PAD)
      const ph = py1 - py0

      for (let tx = 0; tx < width; tx += TILE) {
        const tw = Math.min(TILE, width - tx)
        const px0 = Math.max(0, tx - PAD)
        const px1 = Math.min(width, tx + tw + PAD)
        const pw = px1 - px0

        const subCrop = {
          cx: baseLeft + ((px0 + pw / 2) / width) * crop.width,
          cy: baseTop + ((py0 + ph / 2) / height) * crop.height,
          width: (pw / width) * crop.width,
          height: (ph / height) * crop.height,
        }
        tileRenderer.render(edit, pw, ph, { cropOverride: subCrop })
        outCtx.drawImage(tileCanvas, tx - px0, ty - py0, tw, th, tx, ty, tw, th)
      }
    }
  } finally {
    tileRenderer.dispose()
    const gl = tileCanvas.getContext('webgl2') as WebGL2RenderingContext | null
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  return out
}

/**
 * Re-encodes a rendered canvas into another colour space.
 *
 * The browser owns the conversion, including how out-of-gamut colour is brought
 * back in. Doing the matrix by hand here would be a second, worse implementation
 * of something already sitting in the platform.
 */
function convert(source: HTMLCanvasElement | OffscreenCanvas, target: ColorSpace) {
  const { width, height } = source
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height)
    canvas.getContext('2d', { colorSpace: target })?.drawImage(source, 0, 0)
    return canvas
  }
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  canvas.getContext('2d', { colorSpace: target })?.drawImage(source, 0, 0)
  return canvas
}

function stampWatermark(
  source: HTMLCanvasElement | OffscreenCanvas,
  wm: WatermarkOptions,
  colorSpace: ColorSpace,
) {
  const { width, height } = source
  const out =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement('canvas'), { width, height })
  const ctx = out.getContext('2d', { colorSpace }) as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null
  if (!ctx) return source
  ctx.drawImage(source, 0, 0)

  const fontSize = Math.max(14, Math.round(Math.min(width, height) * (0.018 + wm.size * 0.008)))
  const pad = Math.round(fontSize * 1.1)
  ctx.save()
  ctx.font = `600 ${fontSize}px "Segoe UI", system-ui, sans-serif`
  ctx.globalAlpha = Math.max(0.1, Math.min(1, wm.opacity))
  ctx.fillStyle = '#ffffff'
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
  ctx.shadowBlur = Math.max(4, fontSize * 0.25)
  ctx.shadowOffsetY = 1

  const text = wm.text.trim()
  if (wm.position === 'bottom-right') {
    ctx.textAlign = 'right'
    ctx.textBaseline = 'bottom'
    ctx.fillText(text, width - pad, height - pad)
  } else if (wm.position === 'bottom-left') {
    ctx.textAlign = 'left'
    ctx.textBaseline = 'bottom'
    ctx.fillText(text, pad, height - pad)
  } else if (wm.position === 'bottom-center') {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.fillText(text, width / 2, height - pad)
  } else {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, width / 2, height / 2)
  }
  ctx.restore()
  return out
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Give the browser a moment to start the download before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
