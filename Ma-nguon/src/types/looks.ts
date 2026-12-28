import { ADJUSTMENT_SPECS, DEFAULT_ADJUSTMENTS, type Adjustments } from './adjustments'
import { defaultGrade, WHEEL_KEYS, type Curve, type Grade } from './grade'
import { normaliseMixer, type Mixer } from './mixer'
import {
  CALIBRATION_KEYS,
  normaliseCalibration,
} from './calibration'

export type Look = {
  id: string
  name: string
  family: string
  description: string
  color: string
  adjustments: Adjustments
  grade: Grade
}

const NEUTRAL_LOOK: Look = {
  id: 'neutral',
  name: 'Nguyên bản',
  family: 'Cơ bản',
  description: 'Không áp dụng bộ màu.',
  color: '#a0a29d',
  adjustments: { ...DEFAULT_ADJUSTMENTS },
  grade: defaultGrade(),
}

/**
 * Clean preset catalog (v4.6.1):
 * Strictly Neutral only — all built-in/Drive/legacy presets removed per user request.
 * Users can import .xmp / .cube or save their own custom recipes.
 */
export const LOOKS: Look[] = [NEUTRAL_LOOK]

export interface BlendLookOptions {
  /** Only apply color grading (curves, HSL, calibration, wheels, sat/vibrance/temp/tint); keep user's lighting. */
  colorOnly?: boolean
  /** Keep user's white balance (temperature & tint) untouched. */
  lockWhiteBalance?: boolean
  /** Keep user's skin/retouch sliders untouched (default true when base is provided). */
  lockRetouch?: boolean
}

const LIGHT_KEYS = new Set<keyof Adjustments>(['exposure', 'contrast', 'highlights', 'shadows', 'whites', 'blacks', 'dehaze'])
const WB_KEYS = new Set<keyof Adjustments>(['temperature', 'tint'])
const RETOUCH_KEYS = new Set<keyof Adjustments>([
  'skinSmooth', 'skinEven', 'skinUniformity', 'skinBrighten', 'skinRosy', 'skinDeshine', 'dodgeBurn', 'denoise', 'sharpness',
])

function sampleCurveAt(pts: Curve, x: number): number {
  if (!pts.length) return x
  if (x <= pts[0].x) return pts[0].y
  const last = pts[pts.length - 1]
  if (x >= last.x) return last.y
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    if (x >= a.x && x <= b.x) {
      const span = Math.max(1e-6, b.x - a.x)
      const f = (x - a.x) / span
      return a.y + (b.y - a.y) * f
    }
  }
  return x
}

/**
 * Non-destructive preset blending:
 * - When `base` is provided, preserves the user's prior lighting, curves, secondaries
 *   and retouch layer so switching A -> B -> A never accumulates or wipes manual work.
 * - At `amount === 0`, returns exact `base` (or neutral defaults when omitted).
 */
export function blendLook(
  look: Look,
  amount: number,
  base?: { adjustments: Adjustments; grade: Grade },
  options: BlendLookOptions = {},
): { adjustments: Adjustments; grade: Grade } {
  const t = Math.max(0, Math.min(1.5, amount / 100))
  const baseAdj = base ? { ...base.adjustments } : { ...DEFAULT_ADJUSTMENTS }
  const baseGrade = base ? {
    ...base.grade,
    wheels: {
      offset: { ...base.grade.wheels.offset },
      lift: { ...base.grade.wheels.lift },
      gamma: { ...base.grade.wheels.gamma },
      gain: { ...base.grade.wheels.gain },
    },
    curves: {
      rgb: base.grade.curves.rgb.map((p) => ({ ...p })),
      r: base.grade.curves.r.map((p) => ({ ...p })),
      g: base.grade.curves.g.map((p) => ({ ...p })),
      b: base.grade.curves.b.map((p) => ({ ...p })),
    },
    mixer: normaliseMixer(base.grade.mixer),
    calibration: normaliseCalibration(base.grade.calibration),
    secondaries: base.grade.secondaries.map((s) => ({ ...s })),
  } : defaultGrade()

  if (t <= 0 || look.id === 'neutral') {
    return { adjustments: baseAdj, grade: baseGrade }
  }

  const specBounds = new Map(ADJUSTMENT_SPECS.map((s) => [s.key, s]))
  const lockRetouch = options.lockRetouch ?? Boolean(base)
  const a = { ...baseAdj }
  for (const k of Object.keys(a) as (keyof Adjustments)[]) {
    if (options.colorOnly && LIGHT_KEYS.has(k)) continue
    if (options.lockWhiteBalance && WB_KEYS.has(k)) continue
    if (lockRetouch && RETOUCH_KEYS.has(k)) continue
    const delta = (look.adjustments[k] - DEFAULT_ADJUSTMENTS[k]) * t
    if (delta === 0) continue
    const rawVal = base ? baseAdj[k] + delta : DEFAULT_ADJUSTMENTS[k] + delta
    const sp = specBounds.get(k)
    a[k] = sp ? Math.max(sp.min, Math.min(sp.max, rawVal)) : rawVal
  }

  const g = baseGrade
  for (const k of ['rgb', 'r', 'g', 'b'] as const) {
    if (options.colorOnly && k === 'rgb') continue
    if (!base) {
      g.curves[k] = look.grade.curves[k].map((p) => ({
        x: p.x,
        y: Math.max(0, Math.min(1, p.x + (p.y - p.x) * t)),
      }))
    } else {
      const xs = Array.from(
        new Set([...baseGrade.curves[k].map((p) => p.x), ...look.grade.curves[k].map((p) => p.x)]),
      ).sort((u, v) => u - v)
      g.curves[k] = xs.map((x) => {
        const baseY = sampleCurveAt(baseGrade.curves[k], x)
        const lookDelta = (sampleCurveAt(look.grade.curves[k], x) - x) * t
        return { x, y: Math.max(0, Math.min(1, baseY + lookDelta)) }
      })
    }
  }

  const lookMixer = normaliseMixer(look.grade.mixer)
  const m = normaliseMixer(g.mixer)
  for (const k of Object.keys(m) as (keyof Mixer)[]) {
    for (const n of ['hue', 'saturation', 'luminance'] as const) {
      m[k][n] = Math.max(-100, Math.min(100, m[k][n] + lookMixer[k][n] * t))
    }
  }
  g.mixer = m

  const lookCal = normaliseCalibration(look.grade.calibration)
  const cal = normaliseCalibration(g.calibration)
  for (const k of CALIBRATION_KEYS) {
    cal[k] = Math.max(-100, Math.min(100, cal[k] + lookCal[k] * t))
  }
  g.calibration = cal

  for (const key of WHEEL_KEYS) {
    const w = look.grade.wheels[key]
    g.wheels[key] = {
      x: Math.max(-1, Math.min(1, g.wheels[key].x + w.x * t)),
      y: Math.max(-1, Math.min(1, g.wheels[key].y + w.y * t)),
      master: Math.max(-1, Math.min(1, g.wheels[key].master + w.master * t)),
    }
  }
  if (look.grade.lut) {
    g.lut = {
      ...look.grade.lut,
      amount: Math.max(0, Math.min(1, look.grade.lut.amount * t)),
    }
  }
  return { adjustments: a, grade: g }
}
