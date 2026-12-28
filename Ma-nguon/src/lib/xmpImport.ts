import { DEFAULT_ADJUSTMENTS, type Adjustments } from '../types/adjustments'
import { defaultGrade, type Curve, type Grade } from '../types/grade'
import { defaultMixer, type MixColor } from '../types/mixer'
import { defaultCalibration } from '../types/calibration'
import { normaliseCurve } from './curve'

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

function readAttr(xml: string, key: string): number | null {
  const re = new RegExp(`crs:${key}="([^"]+)"`, 'i')
  const m = xml.match(re)
  if (!m) return null
  const num = Number(m[1])
  return Number.isFinite(num) ? num : null
}

function readCurve(xml: string, tag: string): Curve | null {
  const re = new RegExp(`<crs:${tag}>([\\s\\S]*?)<\\/crs:${tag}>`, 'i')
  const block = xml.match(re)
  if (!block) return null
  const items = [...block[1].matchAll(/<rdf:li>\s*([\d.]+)\s*,\s*([\d.]+)\s*<\/rdf:li>/gi)]
  if (items.length < 2) return null
  const pts = items
    .map((m) => ({
      x: clamp(Number(m[1]) / 255, 0, 1),
      y: clamp(Number(m[2]) / 255, 0, 1),
    }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
  return pts.length >= 2 ? normaliseCurve(pts) : null
}

/**
 * Parses standard XMP Camera Raw / Lightroom preset files (.xmp) into
 * ICTC Studio Pro's native Adjustments + Grade model.
 */
export function parseXmpPreset(text: string): { adjustments: Adjustments; grade: Grade; count: number } {
  if (text.length > 2_000_000) throw new Error('Tệp .xmp quá lớn (tối đa 2 MB).')
  if (!/crs:/i.test(text)) {
    throw new Error('Không tìm thấy thông số chỉnh màu Camera Raw (crs:) trong tệp .xmp.')
  }

  const adj: Adjustments = { ...DEFAULT_ADJUSTMENTS }
  const grade: Grade = defaultGrade()
  let count = 0

  const mapAdj = (xmpKey: string, target: keyof Adjustments, min: number, max: number, scale = 1) => {
    const val = readAttr(text, xmpKey)
    if (val !== null) {
      adj[target] = clamp(val * scale, min, max)
      count++
    }
  }

  mapAdj('Exposure2012', 'exposure', -5, 5, 0.5)
  mapAdj('Contrast2012', 'contrast', -100, 100, 0.6)
  mapAdj('Highlights2012', 'highlights', -100, 100, 0.35)
  mapAdj('Shadows2012', 'shadows', -100, 100, 0.35)
  mapAdj('Whites2012', 'whites', -100, 100, 0.25)
  mapAdj('Blacks2012', 'blacks', -100, 100, 0.25)
  mapAdj('Dehaze', 'dehaze', -100, 100)
  mapAdj('IncrementalTemperature', 'temperature', -100, 100)
  mapAdj('IncrementalTint', 'tint', -100, 100)
  mapAdj('Vibrance', 'vibrance', -100, 100)
  mapAdj('Saturation', 'saturation', -100, 100)
  const isGray = /crs:ConvertToGrayscale="True"/i.test(text)
  if (isGray) {
    adj.saturation = -100
    count++
  }
  mapAdj('Texture', 'texture', -35, 100)
  mapAdj('Clarity2012', 'clarity', -35, 100)
  mapAdj('Sharpness', 'sharpness', 0, 100, 0.7)
  mapAdj('LuminanceSmoothing', 'denoise', 0, 30, 0.35)
  mapAdj('GrainAmount', 'grain', 0, 100)
  const vig = readAttr(text, 'PostCropVignetteAmount')
  if (vig !== null) {
    adj.vignette = clamp(-vig, -100, 100)
    count++
  }

  // 8-channel HSL mixer
  const mixer = defaultMixer()
  const hslMap: [string, MixColor][] = [
    ['Red', 'red'],
    ['Orange', 'orange'],
    ['Yellow', 'yellow'],
    ['Green', 'green'],
    ['Aqua', 'aqua'],
    ['Blue', 'blue'],
    ['Purple', 'purple'],
    ['Magenta', 'magenta'],
  ]
  for (const [xmpColor, key] of hslMap) {
    const h = readAttr(text, `HueAdjustment${xmpColor}`)
    const s = readAttr(text, `SaturationAdjustment${xmpColor}`)
    const l = readAttr(text, `LuminanceAdjustment${xmpColor}`) ?? (isGray ? readAttr(text, `GrayMixer${xmpColor}`) : null)
    if (h !== null) {
      mixer[key].hue = clamp(h, -100, 100)
      count++
    }
    if (s !== null) {
      mixer[key].saturation = clamp(s, -100, 100)
      count++
    }
    if (l !== null) {
      mixer[key].luminance = clamp(l, -100, 100)
      count++
    }
  }
  grade.mixer = mixer

  // Camera Calibration RGB primaries
  const cal = defaultCalibration()
  const calMap: [string, keyof typeof cal][] = [
    ['RedHue', 'redHue'],
    ['RedSaturation', 'redSat'],
    ['GreenHue', 'greenHue'],
    ['GreenSaturation', 'greenSat'],
    ['BlueHue', 'blueHue'],
    ['BlueSaturation', 'blueSat'],
  ]
  for (const [xmpKey, key] of calMap) {
    const v = readAttr(text, xmpKey)
    if (v !== null) {
      cal[key] = clamp(v, -100, 100)
      count++
    }
  }
  grade.calibration = cal

  // Tone Curves
  const rgb = readCurve(text, 'ToneCurvePV2012')
  const r = readCurve(text, 'ToneCurvePV2012Red')
  const g = readCurve(text, 'ToneCurvePV2012Green')
  const b = readCurve(text, 'ToneCurvePV2012Blue')
  if (rgb) {
    grade.curves.rgb = rgb
    count++
  }
  if (r) {
    grade.curves.r = r
    count++
  }
  if (g) {
    grade.curves.g = g
    count++
  }
  if (b) {
    grade.curves.b = b
    count++
  }

  // 3-Way Color Grading / Split Toning (Shadows -> lift, Midtones -> gamma, Highlights -> gain)
  const mapWheel = (hueKey: string, satKey: string, target: 'lift' | 'gamma' | 'gain') => {
    const hue = readAttr(text, hueKey)
    const sat = readAttr(text, satKey)
    if (hue !== null && sat !== null && sat > 0) {
      const r = clamp((sat / 100) * 0.25, 0, 1)
      const rad = (hue * Math.PI) / 180
      grade.wheels[target] = {
        ...grade.wheels[target],
        x: Math.round(Math.cos(rad) * r * 1000) / 1000,
        y: Math.round(Math.sin(rad) * r * 1000) / 1000,
      }
      count++
    }
  }
  mapWheel('SplitToningShadowHue', 'SplitToningShadowSaturation', 'lift')
  mapWheel('ColorGradeMidtoneHue', 'ColorGradeMidtoneSat', 'gamma')
  mapWheel('SplitToningHighlightHue', 'SplitToningHighlightSaturation', 'gain')

  if (count === 0) {
    throw new Error('Tệp .xmp không chứa thông số điều chỉnh màu tương thích.')
  }

  return { adjustments: adj, grade, count }
}
