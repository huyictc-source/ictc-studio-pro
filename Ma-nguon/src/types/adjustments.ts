/**
 * The full, serializable description of an edit. Every tool in Iris writes into
 * this object and nothing else — that is what makes editing non-destructive and
 * makes history, presets and (later) batch copy/paste trivial.
 */
import { formatNumber } from '../i18n'

export interface Adjustments {
  exposure: number // EV stops, -5..5
  contrast: number // -100..100
  highlights: number // -100..100
  shadows: number // -100..100
  whites: number // -100..100
  blacks: number // -100..100
  dehaze: number // -100..100
  temperature: number // -100 (cool) .. 100 (warm)
  tint: number // -100 (green) .. 100 (magenta)
  vibrance: number // -100..100
  saturation: number // -100..100
  colorDensity: number // -50..100 (Subtractive film color density)
  filmPrint: number // 0..100 (Photochemical 2383 / AgX highlight roll-off)

  // Spatial work. Unlike everything above, these need neighbouring pixels, so
  // they run as separate passes over the already-framed image.
  texture: number // -100..100 (negative softens skin/surface, positive adds micro-contrast)
  clarity: number // -100..100 (midtone local contrast)
  sharpness: number // 0..100
  denoise: number // 0..100
  blur: number // 0..100

  glow: number // 0..100 (Orton / Dreamy Mystical glow)
  halation: number // 0..100 (Analog film warm highlight bloom)
  fade: number // 0..100 (Matte lifted black point)
  vignette: number // -100 (bright corners) .. 100 (dark corners)
  grain: number // 0..100

  // Portrait Studio (Evoto / Kumoo style GPU retouching, face-geometry safe)
  skinSmooth: number // 0..100 (Frequency Separation skin smoothing)
  skinEven: number // 0..100 (Skin tone redness/sallow evenness)
  skinUniformity: number // 0..100 (Capture One-style skin hue/sat uniformity)
  skinBrighten: number // -50..100 (Skin brighten & de-yellow)
  skinRosy: number // -50..100 (Natural rosy / porcelain peach skin glow)
  skinDeshine: number // 0..100 (Oily highlight suppression on skin)
  dodgeBurn: number // 0..100 (Neutral-gray 3D facial light sculpting)
}

export const DEFAULT_ADJUSTMENTS: Adjustments = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  dehaze: 0,
  temperature: 0,
  tint: 0,
  vibrance: 0,
  saturation: 0,
  colorDensity: 0,
  filmPrint: 0,
  texture: 0,
  clarity: 0,
  sharpness: 0,
  denoise: 0,
  blur: 0,
  glow: 0,
  halation: 0,
  fade: 0,
  vignette: 0,
  grain: 0,
  skinSmooth: 0,
  skinEven: 0,
  skinUniformity: 0,
  skinBrighten: 0,
  skinRosy: 0,
  skinDeshine: 0,
  dodgeBurn: 0,
}

export type AdjustmentKey = keyof Adjustments

/**
 * The numeric shape of a slider. No label: those live in the dictionaries, so a
 * control cannot end up hard-coded into one language.
 */
export interface SliderSpec {
  min: number
  max: number
  step: number
  /** Slider fill grows outward from this value. */
  origin: number
  decimals?: number
  suffix?: string
}

export type AdjustmentGroup = 'light' | 'color' | 'portrait' | 'detail' | 'effects'

export interface AdjustmentSpec extends SliderSpec {
  key: AdjustmentKey
  group: AdjustmentGroup
}

export const ADJUSTMENT_SPECS: AdjustmentSpec[] = [
  { key: 'exposure', min: -5, max: 5, step: 0.01, origin: 0, decimals: 2, group: 'light' },
  { key: 'contrast', min: -100, max: 100, step: 1, origin: 0, group: 'light' },
  { key: 'highlights', min: -100, max: 100, step: 1, origin: 0, group: 'light' },
  { key: 'shadows', min: -100, max: 100, step: 1, origin: 0, group: 'light' },
  { key: 'whites', min: -100, max: 100, step: 1, origin: 0, group: 'light' },
  { key: 'blacks', min: -100, max: 100, step: 1, origin: 0, group: 'light' },
  { key: 'dehaze', min: -100, max: 100, step: 1, origin: 0, group: 'light' },
  { key: 'temperature', min: -100, max: 100, step: 1, origin: 0, group: 'color' },
  { key: 'tint', min: -100, max: 100, step: 1, origin: 0, group: 'color' },
  { key: 'vibrance', min: -100, max: 100, step: 1, origin: 0, group: 'color' },
  { key: 'saturation', min: -100, max: 100, step: 1, origin: 0, group: 'color' },
  { key: 'colorDensity', min: -50, max: 100, step: 1, origin: 0, group: 'color' },
  { key: 'filmPrint', min: 0, max: 100, step: 1, origin: 0, group: 'color' },
  { key: 'skinSmooth', min: 0, max: 100, step: 1, origin: 0, group: 'portrait' },
  { key: 'skinEven', min: 0, max: 100, step: 1, origin: 0, group: 'portrait' },
  { key: 'skinUniformity', min: 0, max: 100, step: 1, origin: 0, group: 'portrait' },
  { key: 'skinBrighten', min: -50, max: 100, step: 1, origin: 0, group: 'portrait' },
  { key: 'skinRosy', min: -50, max: 100, step: 1, origin: 0, group: 'portrait' },
  { key: 'skinDeshine', min: 0, max: 100, step: 1, origin: 0, group: 'portrait' },
  { key: 'dodgeBurn', min: 0, max: 100, step: 1, origin: 0, group: 'portrait' },
  { key: 'texture', min: -100, max: 100, step: 1, origin: 0, group: 'detail' },
  { key: 'clarity', min: -100, max: 100, step: 1, origin: 0, group: 'detail' },
  { key: 'sharpness', min: 0, max: 100, step: 1, origin: 0, group: 'detail' },
  { key: 'denoise', min: 0, max: 100, step: 1, origin: 0, group: 'detail' },
  { key: 'blur', min: 0, max: 100, step: 1, origin: 0, group: 'detail' },
  { key: 'glow', min: 0, max: 100, step: 1, origin: 0, group: 'effects' },
  { key: 'halation', min: 0, max: 100, step: 1, origin: 0, group: 'effects' },
  { key: 'fade', min: 0, max: 100, step: 1, origin: 0, group: 'effects' },
  { key: 'vignette', min: -100, max: 100, step: 1, origin: 0, group: 'effects' },
  { key: 'grain', min: 0, max: 100, step: 1, origin: 0, group: 'effects' },
]

export const ADJUSTMENT_GROUPS: AdjustmentGroup[] = ['light', 'color', 'portrait', 'detail', 'effects']

/** True when no pass beyond the base colour pass has anything to do. */
export function needsEffectPasses(a: Adjustments): boolean {
  return (
    a.texture !== 0 ||
    a.clarity !== 0 ||
    a.sharpness > 0 ||
    a.denoise > 0 ||
    a.blur > 0 ||
    a.glow > 0 ||
    a.halation > 0 ||
    a.vignette !== 0 ||
    a.grain > 0 ||
    a.skinSmooth > 0 ||
    a.skinEven > 0 ||
    a.skinUniformity > 0 ||
    a.skinBrighten !== 0 ||
    a.skinRosy !== 0 ||
    a.skinDeshine > 0 ||
    a.dodgeBurn > 0
  )
}

export function isDefault(a: Adjustments): boolean {
  return (Object.keys(DEFAULT_ADJUSTMENTS) as AdjustmentKey[]).every(
    (k) => a[k] === DEFAULT_ADJUSTMENTS[k],
  )
}

/**
 * Formats a value the way it is shown next to a slider.
 *
 * The locale is a parameter, not a global read: history steps are rendered
 * against a dictionary handed in by the caller, and the number has to agree with
 * the words around it rather than with whatever the app happens to be set to.
 */
export function formatValue(spec: SliderSpec, value: number, locale?: string): string {
  const text = formatNumber(value, spec.decimals ?? 0, locale)
  return spec.suffix ? `${text}${spec.suffix}` : text
}
