import { DEFAULT_ADJUSTMENTS, ADJUSTMENT_SPECS, type Adjustments } from '../types/adjustments'
import { defaultGrade, type Grade, type WheelKey } from '../types/grade'
import { MIX_COLORS, normaliseMixer } from '../types/mixer'
import { CALIBRATION_KEYS, normaliseCalibration } from '../types/calibration'
import { parseCube, validateLut, type Lut } from '../types/lut'
import type { Look } from '../types/looks'
import { normaliseCurve } from './curve'
import { parseXmpPreset } from './xmpImport'
import { loadUserLooks, parseUserPack, saveUserLooks } from './userPresets'

const PRESET_EXT_RE = /\.(xmp|cube|json|lrtemplate)$/i

export function isPresetFile(file: Pick<File, 'name'>): boolean {
  return PRESET_EXT_RE.test(file.name.trim())
}

function clamp(x: unknown, min: number, max: number, fallback = 0): number {
  return typeof x === 'number' && Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : fallback
}

function cleanPresetName(fileName: string): string {
  return (
    fileName
      .replace(/\.(ictc-pack|ictc|sac)\.json$/i, '')
      .replace(/\.(xmp|cube|json|lrtemplate)$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim() || 'Bộ màu ngoài'
  )
}

/**
 * Parses classic Adobe Lightroom `.lrtemplate` files (Lua table syntax) into
 * Adjustments + Grade.
 */
export function parseLrTemplate(text: string): { adjustments: Adjustments; grade: Grade; count: number } {
  if (text.length > 2_000_000) throw new Error('Tệp .lrtemplate quá lớn (tối đa 2 MB).')
  const adj: Adjustments = { ...DEFAULT_ADJUSTMENTS }
  const grade: Grade = defaultGrade()
  let count = 0

  const readNum = (key: string): number | null => {
    const m = text.match(new RegExp(`\\b${key}\\s*=\\s*([-+]?\\d+(?:\\.\\d+)?)`, 'i'))
    if (!m) return null
    const v = Number(m[1])
    return Number.isFinite(v) ? v : null
  }

  const mapAdj = (lrKey: string, target: keyof Adjustments, min: number, max: number, scale = 1) => {
    const v = readNum(lrKey)
    if (v !== null) {
      adj[target] = clamp(v * scale, min, max)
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
  mapAdj('Texture', 'texture', -35, 100)
  mapAdj('Clarity2012', 'clarity', -35, 100)
  mapAdj('Sharpness', 'sharpness', 0, 100, 0.7)
  mapAdj('LuminanceSmoothing', 'denoise', 0, 30, 0.35)
  mapAdj('GrainAmount', 'grain', 0, 100)

  if (/\bConvertToGrayscale\s*=\s*true\b/i.test(text)) {
    adj.saturation = -100
    count++
  }

  const vig = readNum('PostCropVignetteAmount')
  if (vig !== null) {
    adj.vignette = clamp(-vig, -100, 100)
    count++
  }

  const mixer = normaliseMixer()
  const hslMap: [string, (typeof MIX_COLORS)[number]][] = [
    ['Red', 'red'],
    ['Orange', 'orange'],
    ['Yellow', 'yellow'],
    ['Green', 'green'],
    ['Aqua', 'aqua'],
    ['Blue', 'blue'],
    ['Purple', 'purple'],
    ['Magenta', 'magenta'],
  ]
  for (const [lrColor, key] of hslMap) {
    const h = readNum(`HueAdjustment${lrColor}`)
    const s = readNum(`SaturationAdjustment${lrColor}`)
    const l = readNum(`LuminanceAdjustment${lrColor}`)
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

  const cal = normaliseCalibration()
  const calMap: [string, keyof typeof cal][] = [
    ['RedHue', 'redHue'],
    ['RedSaturation', 'redSat'],
    ['GreenHue', 'greenHue'],
    ['GreenSaturation', 'greenSat'],
    ['BlueHue', 'blueHue'],
    ['BlueSaturation', 'blueSat'],
  ]
  for (const [lrKey, key] of calMap) {
    const v = readNum(lrKey)
    if (v !== null) {
      cal[key] = clamp(v, -100, 100)
      count++
    }
  }
  grade.calibration = cal

  if (count === 0) {
    throw new Error('Tệp .lrtemplate không chứa thông số chỉnh màu tương thích.')
  }

  return { adjustments: adj, grade, count }
}

/**
 * Downsamples a large 3D LUT (e.g. 33³ or 65³) to a compact 17³ grid using
 * trilinear interpolation so it fits cleanly inside browser localStorage.
 */
function compactLutForStorage(lut: Lut, targetSize = 17): Lut {
  if (lut.size <= targetSize) return lut
  const srcSize = lut.size
  const src = lut.data
  const dst: number[] = new Array(targetSize * targetSize * targetSize * 3)

  const sample = (r: number, g: number, b: number, c: number) =>
    src[((b * srcSize + g) * srcSize + r) * 3 + c]

  let outIdx = 0
  for (let bz = 0; bz < targetSize; bz++) {
    const fz = (bz / (targetSize - 1)) * (srcSize - 1)
    const z0 = Math.min(srcSize - 1, Math.floor(fz))
    const z1 = Math.min(srcSize - 1, z0 + 1)
    const tz = fz - z0

    for (let gy = 0; gy < targetSize; gy++) {
      const fy = (gy / (targetSize - 1)) * (srcSize - 1)
      const y0 = Math.min(srcSize - 1, Math.floor(fy))
      const y1 = Math.min(srcSize - 1, y0 + 1)
      const ty = fy - y0

      for (let rx = 0; rx < targetSize; rx++) {
        const fx = (rx / (targetSize - 1)) * (srcSize - 1)
        const x0 = Math.min(srcSize - 1, Math.floor(fx))
        const x1 = Math.min(srcSize - 1, x0 + 1)
        const tx = fx - x0

        for (let c = 0; c < 3; c++) {
          const c000 = sample(x0, y0, z0, c)
          const c100 = sample(x1, y0, z0, c)
          const c010 = sample(x0, y1, z0, c)
          const c110 = sample(x1, y1, z0, c)
          const c001 = sample(x0, y0, z1, c)
          const c101 = sample(x1, y0, z1, c)
          const c011 = sample(x0, y1, z1, c)
          const c111 = sample(x1, y1, z1, c)

          const c00 = c000 + (c100 - c000) * tx
          const c10 = c010 + (c110 - c010) * tx
          const c01 = c001 + (c101 - c001) * tx
          const c11 = c011 + (c111 - c011) * tx
          const c0 = c00 + (c10 - c00) * ty
          const c1 = c01 + (c11 - c01) * ty
          dst[outIdx++] = Math.round((c0 + (c1 - c0) * tz) * 10000) / 10000
        }
      }
    }
  }

  return {
    ...lut,
    size: targetSize,
    data: dst,
  }
}

function parseSingleJsonRecipe(text: string, fileName: string): Look {
  const data = JSON.parse(text)
  if (!data || typeof data !== 'object' || !data.adjustments) {
    throw new Error('Không phải tệp công thức màu ICTC / SẮC Studio hợp lệ.')
  }
  const adj: Adjustments = { ...DEFAULT_ADJUSTMENTS }
  for (const spec of ADJUSTMENT_SPECS) {
    adj[spec.key] = clamp(data.adjustments[spec.key], spec.min, spec.max)
  }
  const grade: Grade = defaultGrade()
  for (const k of ['offset', 'lift', 'gamma', 'gain'] as WheelKey[]) {
    for (const axis of ['x', 'y', 'master'] as const) {
      grade.wheels[k][axis] = clamp(data.grade?.wheels?.[k]?.[axis], -1, 1)
    }
  }
  for (const ch of ['rgb', 'r', 'g', 'b'] as const) {
    const c = data.grade?.curves?.[ch]
    if (
      Array.isArray(c) &&
      c.length >= 2 &&
      c.length <= 64 &&
      c.every((p: unknown) => p && typeof (p as { x: unknown }).x === 'number' && typeof (p as { y: unknown }).y === 'number')
    ) {
      grade.curves[ch] = normaliseCurve(
        c.map((p: { x: number; y: number }) => ({ x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) })),
      )
    }
  }
  const mixer = normaliseMixer()
  for (const k of MIX_COLORS) {
    for (const n of ['hue', 'saturation', 'luminance'] as const) {
      mixer[k][n] = clamp(data.grade?.mixer?.[k]?.[n], -100, 100)
    }
  }
  grade.mixer = mixer

  const cal = normaliseCalibration()
  for (const k of CALIBRATION_KEYS) {
    cal[k] = clamp(data.grade?.calibration?.[k], -100, 100)
  }
  grade.calibration = cal

  if (data.grade?.lut) {
    grade.lut = compactLutForStorage(validateLut(data.grade.lut))
  }

  return {
    id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : cleanPresetName(fileName),
    family: 'Của tôi',
    description: `Nhập từ ${fileName}`,
    color: '#7c3aed',
    adjustments: adj,
    grade,
  }
}

/**
 * Parses a single external preset file (`.xmp`, `.cube`, `.lrtemplate`, or `.json`
 * single recipe / preset pack) into one or more `Look` objects ready for the library.
 */
export function parseExternalPresetText(fileName: string, text: string): Look[] {
  const lower = fileName.toLowerCase()

  if (lower.endsWith('.xmp')) {
    const res = parseXmpPreset(text)
    return [
      {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanPresetName(fileName),
        family: 'Của tôi',
        description: `Preset XMP (${res.count} thông số)`,
        color: '#2563eb',
        adjustments: res.adjustments,
        grade: res.grade,
      },
    ]
  }

  if (lower.endsWith('.lrtemplate')) {
    const res = parseLrTemplate(text)
    return [
      {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanPresetName(fileName),
        family: 'Của tôi',
        description: `Lightroom Template (${res.count} thông số)`,
        color: '#0284c7',
        adjustments: res.adjustments,
        grade: res.grade,
      },
    ]
  }

  if (lower.endsWith('.cube')) {
    const lut = compactLutForStorage(parseCube(text, cleanPresetName(fileName)))
    const grade = defaultGrade()
    grade.lut = lut
    return [
      {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: lut.title || cleanPresetName(fileName),
        family: 'Của tôi',
        description: `3D LUT .cube (${lut.size}³)`,
        color: '#0d9488',
        adjustments: { ...DEFAULT_ADJUSTMENTS },
        grade,
      },
    ]
  }

  if (lower.endsWith('.json')) {
    const parsed = JSON.parse(text)
    if (Array.isArray(parsed) || Array.isArray(parsed?.presets)) {
      return parseUserPack(text)
    }
    return [parseSingleJsonRecipe(text, fileName)]
  }

  throw new Error(`Định dạng "${fileName}" chưa được hỗ trợ. Hỗ trợ .xmp, .cube, .lrtemplate, .json.`)
}

export interface ImportedPresetBatch {
  imported: Look[]
  allUserLooks: Look[]
  errors: string[]
}

/**
 * Reads, parses, deduplicates by name, and saves dropped external preset files
 * into the persistent "Của tôi" library.
 */
export async function importExternalPresetFiles(files: File[]): Promise<ImportedPresetBatch> {
  const imported: Look[] = []
  const errors: string[] = []

  for (const file of files) {
    try {
      const text = await file.text()
      const looks = parseExternalPresetText(file.name, text)
      imported.push(...looks)
    } catch (err) {
      errors.push(`${file.name}: ${err instanceof Error ? err.message : 'Không đọc được tệp preset.'}`)
    }
  }

  const existing = loadUserLooks()
  const importedNames = new Set(imported.map((l) => l.name.toLowerCase()))
  const merged = [...imported, ...existing.filter((l) => !importedNames.has(l.name.toLowerCase()))]

  if (imported.length > 0) {
    saveUserLooks(merged)
  }

  return { imported, allUserLooks: merged, errors }
}
