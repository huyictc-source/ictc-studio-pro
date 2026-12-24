import { DEFAULT_ADJUSTMENTS, type Adjustments } from './adjustments'
import { defaultGrade, WHEEL_KEYS, type Curve, type Wheels } from './grade'
import { normaliseMixer, type Mixer } from './mixer'
import { normaliseCalibration, type Calibration } from './calibration'
import type { Look } from './looks'

type LookChannels = Partial<Record<'r' | 'g' | 'b', number[][]>>
type LookWheels = Partial<Record<keyof Wheels, Partial<Wheels[keyof Wheels]>>>

interface MasterExtra {
  rgb?: number[][]
  channels?: LookChannels
  mixer?: Partial<Mixer>
  calibration?: Partial<Calibration>
  wheels?: LookWheels
}

const c = (pairs: number[][]): Curve => pairs.map(([x, y]) => ({ x, y }))

function mLook(
  id: string,
  name: string,
  description: string,
  color: string,
  a: Partial<Adjustments>,
  extra: MasterExtra = {},
): Look {
  const grade = defaultGrade()
  if (extra.rgb) grade.curves.rgb = c(extra.rgb)
  if (extra.channels) {
    for (const k of ['r', 'g', 'b'] as const) {
      if (extra.channels[k]) grade.curves[k] = c(extra.channels[k]!)
    }
  }
  grade.mixer = normaliseMixer(extra.mixer)
  grade.calibration = normaliseCalibration(extra.calibration)
  if (extra.wheels) {
    for (const key of WHEEL_KEYS) {
      if (extra.wheels[key]) {
        grade.wheels[key] = { ...grade.wheels[key], ...extra.wheels[key] }
      }
    }
  }
  return {
    id,
    name,
    family: 'Studio Master v4',
    description,
    color,
    adjustments: { ...DEFAULT_ADJUSTMENTS, ...a },
    grade,
  }
}

// Calibrated studio curve primitives (WebGL2 16-bit safe: zero black crush, smooth highlight roll-off)
const C_CLEAN = [[0, 0], [0.22, 0.21], [0.5, 0.51], [0.8, 0.82], [1, 1]]
const C_AIRY = [[0, 0.025], [0.22, 0.24], [0.52, 0.56], [0.82, 0.85], [1, 0.99]]
const C_IVORY = [[0, 0.02], [0.24, 0.24], [0.52, 0.54], [0.82, 0.835], [1, 0.98]]
const C_EDITORIAL = [[0, 0.015], [0.2, 0.165], [0.5, 0.5], [0.8, 0.84], [1, 0.985]]
const C_MATTE = [[0, 0.045], [0.2, 0.195], [0.5, 0.51], [0.82, 0.82], [1, 0.965]]
const C_FILM2383 = [[0, 0.02], [0.2, 0.17], [0.5, 0.505], [0.78, 0.83], [1, 0.965]]
const C_BW = [[0, 0.01], [0.18, 0.14], [0.5, 0.51], [0.82, 0.87], [1, 0.99]]

/**
 * 40 Master Studio v4.0 Signature Color Formulas.
 * Designed strictly for WebGL2 16-bit non-destructive layering:
 * - Zero extreme highlight/white compression (-30..+12)
 * - Skin-safe orange/red luminance & chroma balance
 * - Distinct curves, HSL, Camera Calibration, 3-Way Wheels & Film Print 2383.
 */
export const LOOKS_MASTER_V4: Look[] = [
  mLook('v4_01_natural_dslr', '01. Natural DSLR', 'Màu chuẩn máy ảnh DSLR/Mirrorless: giữ trắng trung thực, da tự nhiên và chuyển sáng mượt.', '#d6dce2',
    { contrast: 6, highlights: -14, shadows: 10, whites: 6, blacks: -4, vibrance: 8, colorDensity: 8, sharpness: 10 },
    { rgb: C_CLEAN, mixer: { orange: { hue: 0, saturation: -4, luminance: 6 }, green: { hue: 4, saturation: -8, luminance: 0 } } }),

  mLook('v4_02_natural_premium', '02. Natural Premium', 'Trong trẻo cao cấp cho chân dung & ngoại cảnh, giữ kết cấu vải và chiều sâu ánh sáng.', '#c9d6df',
    { exposure: 0.08, contrast: 8, highlights: -18, shadows: 14, whites: 8, blacks: -4, dehaze: 4, vibrance: 10, colorDensity: 12 },
    { rgb: C_CLEAN, calibration: { redHue: 4, blueHue: -6, blueSat: 8 }, mixer: { orange: { hue: 2, saturation: -5, luminance: 8 }, blue: { hue: -6, saturation: -6, luminance: -4 } }, wheels: { gain: { x: 0.01, y: 0.008 } } }),

  mLook('v4_03_korean_luxury', '03. Korean Luxury', 'Trong trẻo sang trọng kiểu studio Seoul: da sáng hồng thanh tao, nền sạch tinh khiết.', '#f0dce2',
    { exposure: 0.14, temperature: -4, tint: 4, contrast: -2, highlights: -20, shadows: 18, whites: 6, vibrance: 10, saturation: -4, glow: 8 },
    { rgb: C_AIRY, mixer: { red: { hue: 2, saturation: -6, luminance: 6 }, orange: { hue: 3, saturation: -8, luminance: 12 }, yellow: { hue: -6, saturation: -18, luminance: 6 }, green: { hue: 12, saturation: -24, luminance: 4 }, blue: { hue: -8, saturation: -10, luminance: 4 } }, wheels: { lift: { x: -0.01, y: -0.006 }, gain: { x: 0.014, y: 0.004 } } }),

  mLook('v4_04_korean_wedding', '04. Korean Wedding', 'Cưới Hàn Quốc bảo vệ chi tiết ren váy trắng, da sáng mịn trong trẻo và lá xanh dịu.', '#efe7df',
    { exposure: 0.12, temperature: -2, tint: 3, contrast: -4, highlights: -26, shadows: 18, whites: 4, vibrance: 8, saturation: -6, glow: 10 },
    { rgb: C_IVORY, mixer: { orange: { hue: 2, saturation: -7, luminance: 14 }, yellow: { hue: 4, saturation: -24, luminance: 4 }, green: { hue: 16, saturation: -28, luminance: 4 }, blue: { hue: -6, saturation: -12, luminance: 2 } }, wheels: { lift: { x: -0.008, y: -0.004 }, gain: { x: 0.012, y: 0.008 } } }),

  mLook('v4_05_korean_pastel', '05. Korean Pastel', 'Phấn dịu nhẹ nhàng, màu trời và hoa pastel trong veo, không bệt sáng.', '#e8d5e5',
    { exposure: 0.15, temperature: -5, tint: 5, contrast: -6, highlights: -18, shadows: 20, whites: 4, vibrance: 12, saturation: -8, glow: 12 },
    { rgb: C_AIRY, mixer: { red: { hue: 6, saturation: -10, luminance: 8 }, orange: { hue: 4, saturation: -10, luminance: 12 }, yellow: { hue: 6, saturation: -20, luminance: 8 }, green: { hue: 18, saturation: -26, luminance: 8 }, aqua: { hue: -8, saturation: 8, luminance: 10 }, blue: { hue: -10, saturation: -8, luminance: 8 } }, wheels: { lift: { x: -0.012, y: 0.004 }, gain: { x: 0.014, y: -0.004 } } }),

  mLook('v4_06_japanese_airy', '06. Japanese Airy', 'Ảnh Nhật thanh xuân: xanh ngọc thanh mát, nền sáng thoáng, giữ chi tiết mây trời.', '#cfe6ee',
    { exposure: 0.14, temperature: -8, tint: 2, contrast: -4, highlights: -20, shadows: 18, whites: 6, vibrance: 8, saturation: -8, glow: 8 },
    { rgb: C_AIRY, calibration: { blueHue: -14, blueSat: 10, greenHue: 12 }, mixer: { orange: { hue: 2, saturation: -8, luminance: 10 }, green: { hue: 22, saturation: -18, luminance: 6 }, aqua: { hue: -6, saturation: 12, luminance: 8 }, blue: { hue: -16, saturation: -4, luminance: 8 } }, wheels: { lift: { x: -0.018, y: 0.006 }, gain: { x: 0.006, y: 0.01 } } }),

  mLook('v4_07_japanese_film', '07. Japanese Film', 'Phim nhựa Nhật 35mm: vùng tối xanh nhẹ, vùng sáng ngà ấm và hạt phim tinh tế.', '#b9d4d2',
    { exposure: 0.06, temperature: -4, tint: 3, contrast: 4, highlights: -22, shadows: 14, fade: 8, vibrance: 6, saturation: -10, filmPrint: 24, grain: 12 },
    { rgb: C_MATTE, calibration: { greenHue: 18, blueHue: -14 }, mixer: { orange: { hue: 0, saturation: -8, luminance: 8 }, yellow: { hue: 6, saturation: -16, luminance: 2 }, green: { hue: 24, saturation: -24, luminance: -4 }, blue: { hue: -14, saturation: -10, luminance: 4 } }, wheels: { lift: { x: -0.022, y: 0.008 }, gain: { x: 0.014, y: 0.012 } } }),

  mLook('v4_08_wedding_fine_art', '08. Wedding Fine Art', 'Ảnh cưới Fine Art quốc tế: lá xanh ô-liu nhẹ, da sáng tự nhiên, vùng sáng êm như lụa.', '#e3dfd3',
    { exposure: 0.1, temperature: 2, tint: 2, contrast: 2, highlights: -26, shadows: 16, whites: 4, vibrance: 8, saturation: -8, filmPrint: 18 },
    { rgb: C_IVORY, calibration: { redHue: 6, greenHue: 14, blueHue: -8 }, mixer: { orange: { hue: 2, saturation: -6, luminance: 12 }, yellow: { hue: -6, saturation: -22, luminance: 4 }, green: { hue: 14, saturation: -30, luminance: 4 }, blue: { hue: -6, saturation: -14, luminance: 0 } }, wheels: { lift: { x: -0.008, y: 0.004 }, gain: { x: 0.016, y: 0.012 } } }),

  mLook('v4_09_wedding_ivory', '09. Wedding Ivory', 'Cưới trắng ngà cổ điển: giữ ren váy trắng không cháy, tông trung tính ấm sang trọng.', '#ede3d4',
    { exposure: 0.08, temperature: 4, tint: 1, contrast: -2, highlights: -26, shadows: 14, whites: 2, vibrance: 6, saturation: -6, glow: 6 },
    { rgb: C_IVORY, mixer: { orange: { hue: 0, saturation: -6, luminance: 10 }, yellow: { hue: -4, saturation: -20, luminance: 0 }, green: { hue: 10, saturation: -26, luminance: 0 }, blue: { hue: -4, saturation: -14, luminance: -2 } }, wheels: { gamma: { x: 0.008, y: 0.006 }, gain: { x: 0.018, y: 0.014 } } }),

  mLook('v4_10_wedding_luxury', '10. Wedding Luxury', 'Tiệc cưới khách sạn 5 sao: tương phản sâu sang trọng, khử ám đèn vàng, nổi bật trang phục.', '#d4c2a8',
    { exposure: 0.04, temperature: -4, contrast: 12, highlights: -24, shadows: 12, blacks: -6, dehaze: 6, colorDensity: 18, filmPrint: 22 },
    { rgb: C_EDITORIAL, mixer: { orange: { hue: 2, saturation: -6, luminance: 8 }, yellow: { hue: -8, saturation: -28, luminance: -4 }, green: { hue: -10, saturation: -30, luminance: -6 }, blue: { hue: -6, saturation: -12, luminance: -6 } }, wheels: { lift: { x: -0.012, y: -0.008 }, gain: { x: 0.018, y: 0.014 } } }),

  mLook('v4_11_european_editorial', '11. European Editorial', 'Tạp chí thời trang châu Âu: độ đậm màu sâu, xanh lá trầm tinh tế, làn da có khối.', '#a8b0a6',
    { contrast: 14, highlights: -18, shadows: 8, blacks: -6, dehaze: 6, saturation: -10, colorDensity: 22, filmPrint: 28, clarity: 6 },
    { rgb: C_EDITORIAL, calibration: { redHue: 8, greenHue: 16, blueHue: -12, blueSat: 12 }, mixer: { red: { hue: 4, saturation: -8, luminance: -6 }, orange: { hue: 2, saturation: -6, luminance: 4 }, yellow: { hue: -12, saturation: -26, luminance: -6 }, green: { hue: -18, saturation: -38, luminance: -12 }, blue: { hue: -10, saturation: -18, luminance: -10 } }, wheels: { lift: { x: -0.016, y: -0.006 }, gain: { x: 0.016, y: 0.01 } } }),

  mLook('v4_12_fashion_magazine', '12. Fashion Magazine', 'Bìa tạp chí Vogue/Harper: tương phản sắc sảo, vi chi tiết vải và ánh mắt nổi bật.', '#c5b8b0',
    { contrast: 16, highlights: -16, shadows: 6, whites: 8, blacks: -8, dehaze: 6, vibrance: 10, colorDensity: 20, clarity: 10, dodgeBurn: 16, sharpness: 14 },
    { rgb: C_EDITORIAL, calibration: { redHue: 6, blueHue: -8, blueSat: 14 }, mixer: { orange: { hue: 0, saturation: -4, luminance: 6 }, yellow: { hue: -10, saturation: -22, luminance: -4 }, green: { hue: -14, saturation: -32, luminance: -10 } }, wheels: { lift: { x: -0.01, y: -0.008 }, gain: { x: 0.014, y: 0.01 } } }),

  mLook('v4_13_luxury_black', '13. Luxury Black', 'Nền tối sang trọng: màu đen sâu nhung, da và kim loại nổi bật có chiều sâu.', '#474c54',
    { exposure: -0.06, contrast: 18, highlights: -14, shadows: -4, blacks: -10, dehaze: 8, saturation: -12, colorDensity: 24, filmPrint: 32, dodgeBurn: 18, vignette: 14 },
    { rgb: C_EDITORIAL, mixer: { orange: { hue: 0, saturation: -4, luminance: 8 }, yellow: { hue: -10, saturation: -24, luminance: -8 }, green: { hue: -16, saturation: -44, luminance: -18 }, blue: { hue: -10, saturation: -24, luminance: -14 } }, wheels: { lift: { x: -0.01, y: -0.008 }, gain: { x: 0.014, y: 0.012 } } }),

  mLook('v4_14_luxury_white', '14. Luxury White', 'Studio phông trắng cao cấp: trắng sạch tinh khiết, da sáng mịn giữ chi tiết gờ sáng.', '#edf0f2',
    { exposure: 0.14, contrast: 4, highlights: -12, shadows: 14, whites: 10, dehaze: 4, vibrance: 8, saturation: -4, sharpness: 10 },
    { rgb: C_CLEAN, mixer: { orange: { hue: 0, saturation: -6, luminance: 10 }, yellow: { hue: -4, saturation: -20, luminance: 4 }, blue: { hue: -4, saturation: -14, luminance: 4 } }, wheels: { gain: { x: 0.004, y: 0.004 } } }),

  mLook('v4_15_cinematic_portrait', '15. Cinematic Portrait', 'Chân dung điện ảnh 2383: vùng tối xanh trầm, da ấm nổi khối, ánh sáng mềm.', '#6f8c96',
    { contrast: 12, highlights: -20, shadows: 10, blacks: -6, colorDensity: 24, filmPrint: 42, glow: 8, vignette: 10 },
    { rgb: C_FILM2383, calibration: { redHue: 10, greenHue: 18, blueHue: -18, blueSat: 16 }, mixer: { orange: { hue: -2, saturation: 4, luminance: 6 }, yellow: { hue: -14, saturation: -22, luminance: -4 }, green: { hue: -20, saturation: -34, luminance: -10 }, blue: { hue: -16, saturation: -8, luminance: -8 } }, wheels: { lift: { x: -0.024, y: 0.006 }, gain: { x: 0.022, y: 0.016 } } }),

  mLook('v4_16_cinematic_teal_orange', '16. Cinematic Teal Orange', 'Điện ảnh Xanh lam - Cam ấm chuẩn Hollywood nhưng giữ da tự nhiên không quá gắt.', '#4e8a9c',
    { contrast: 14, highlights: -22, shadows: 10, blacks: -6, colorDensity: 26, filmPrint: 46, vignette: 12 },
    { rgb: C_FILM2383, calibration: { redHue: 14, redSat: 8, greenHue: 22, blueHue: -26, blueSat: 24 }, mixer: { orange: { hue: -4, saturation: 8, luminance: 4 }, aqua: { hue: -8, saturation: 14, luminance: -6 }, blue: { hue: -22, saturation: 6, luminance: -10 } }, wheels: { lift: { x: -0.032, y: 0.012 }, gain: { x: 0.026, y: 0.018 } } }),

  mLook('v4_17_hollywood_cinema', '17. Hollywood Cinema', 'Phim nhựa chiếu rạp 35mm: nén vùng sáng 2383 sâu, quầng halation nhẹ & hạt mịn.', '#5c6b78',
    { contrast: 14, highlights: -24, shadows: 8, blacks: -8, colorDensity: 30, filmPrint: 56, halation: 14, grain: 10, vignette: 14 },
    { rgb: C_FILM2383, calibration: { redHue: 12, greenHue: 14, blueHue: -20, blueSat: 18 }, mixer: { yellow: { hue: -16, saturation: -24, luminance: -6 }, green: { hue: -22, saturation: -36, luminance: -12 }, blue: { hue: -14, saturation: -12, luminance: -10 } }, wheels: { lift: { x: -0.026, y: 0.004 }, gamma: { x: 0.006, y: 0.004 }, gain: { x: 0.024, y: 0.014 } } }),

  mLook('v4_18_warm_film', '18. Warm Film', 'Phim Kodak Portra ấm áp: da mật ong khỏe khoắn, ánh nắng dịu và hạt phim tinh tế.', '#d9b58e',
    { exposure: 0.06, temperature: 10, tint: 2, contrast: 6, highlights: -22, shadows: 14, fade: 6, colorDensity: 16, filmPrint: 26, grain: 10 },
    { rgb: C_FILM2383, calibration: { redHue: 8, greenHue: 10, blueHue: -10 }, mixer: { orange: { hue: -2, saturation: 4, luminance: 8 }, yellow: { hue: -8, saturation: -12, luminance: 2 }, green: { hue: -14, saturation: -22, luminance: -4 } }, wheels: { lift: { x: 0.01, y: 0.008 }, gain: { x: 0.024, y: 0.018 } } }),

  mLook('v4_19_vintage_film', '19. Vintage Film', 'Hoài cổ thập niên 90: vùng tối nâng nhẹ màu xanh rêu, vùng sáng ngả kem ấm.', '#b8a88a',
    { temperature: 8, contrast: 4, highlights: -20, shadows: 14, fade: 14, saturation: -12, filmPrint: 30, grain: 16, vignette: 12 },
    { rgb: C_MATTE, calibration: { redHue: 12, greenHue: 18, blueHue: -14 }, mixer: { red: { hue: 6, saturation: -12, luminance: -4 }, orange: { hue: -4, saturation: -8, luminance: 4 }, yellow: { hue: -12, saturation: -20, luminance: -4 }, green: { hue: -22, saturation: -32, luminance: -8 }, blue: { hue: -16, saturation: -22, luminance: -4 } }, wheels: { lift: { x: -0.018, y: 0.014 }, gain: { x: 0.024, y: 0.02 } } }),

  mLook('v4_20_analog_classic', '20. Analog Classic', 'Phim nhựa 35mm cổ điển cân bằng: độ sâu màu tự nhiên, nén sáng êm, hạt chuẩn 400 ISO.', '#a89f91',
    { contrast: 10, highlights: -20, shadows: 12, fade: 10, saturation: -8, colorDensity: 18, filmPrint: 34, grain: 14 },
    { rgb: C_FILM2383, calibration: { redHue: 8, greenHue: 10, blueHue: -12 }, mixer: { yellow: { hue: -10, saturation: -18, luminance: -4 }, green: { hue: -14, saturation: -26, luminance: -8 }, blue: { hue: -10, saturation: -14, luminance: -6 } }, wheels: { lift: { x: -0.014, y: 0.006 }, gain: { x: 0.018, y: 0.014 } } }),

  mLook('v4_21_golden_hour', '21. Golden Hour', 'Giờ vàng nắng xiên: nắng mật ong óng ả, hào quang ngược sáng nhẹ, giữ màu da sạch.', '#e0b070',
    { exposure: 0.06, temperature: 14, tint: 4, contrast: 8, highlights: -24, shadows: 16, vibrance: 14, colorDensity: 18, glow: 14, halation: 12 },
    { rgb: C_CLEAN, mixer: { red: { hue: 4, saturation: 8, luminance: 2 }, orange: { hue: -4, saturation: 10, luminance: 8 }, yellow: { hue: -12, saturation: 8, luminance: 4 }, blue: { hue: -10, saturation: -14, luminance: -6 } }, wheels: { gamma: { x: 0.014, y: 0.01 }, gain: { x: 0.03, y: 0.022 } } }),

  mLook('v4_22_sunset_romance', '22. Sunset Romance', 'Hoàng hôn lãng mạn: sắc cam hồng đào quyến rũ, vùng tối tím trầm nhẹ, ánh sáng mơ màng.', '#d98c84',
    { exposure: 0.04, temperature: 12, tint: 10, contrast: 6, highlights: -24, shadows: 16, vibrance: 14, glow: 16, halation: 14 },
    { rgb: C_IVORY, mixer: { red: { hue: 8, saturation: 10, luminance: 4 }, orange: { hue: -4, saturation: 8, luminance: 6 }, magenta: { hue: -6, saturation: 14, luminance: 4 }, blue: { hue: 8, saturation: -10, luminance: -8 } }, wheels: { lift: { x: 0.014, y: -0.016 }, gain: { x: 0.028, y: 0.01 } } }),

  mLook('v4_23_outdoor_premium', '23. Outdoor Premium', 'Ngoại cảnh cao cấp: trời xanh trong, lá xanh dịu không gắt, da nổi bật tự nhiên.', '#8cb59e',
    { exposure: 0.06, contrast: 8, highlights: -20, shadows: 14, dehaze: 6, vibrance: 12, colorDensity: 14 },
    { rgb: C_CLEAN, calibration: { greenHue: 10, blueHue: -10, blueSat: 10 }, mixer: { orange: { hue: 2, saturation: -4, luminance: 8 }, yellow: { hue: -6, saturation: -14, luminance: 0 }, green: { hue: 12, saturation: -18, luminance: -4 }, blue: { hue: -8, saturation: 4, luminance: -6 } } }),

  mLook('v4_24_forest_green', '24. Forest Green', 'Rừng thông & thiên nhiên xanh trầm: lá xanh ngọc lục bảo sâu, ánh nắng lọc qua tán cây.', '#4d7a5e',
    { contrast: 12, highlights: -22, shadows: 12, blacks: -6, dehaze: 8, colorDensity: 24, filmPrint: 26 },
    { rgb: C_EDITORIAL, calibration: { greenHue: 16, greenSat: 10, blueHue: -14 }, mixer: { yellow: { hue: 14, saturation: -14, luminance: -8 }, green: { hue: 18, saturation: -8, luminance: -14 }, aqua: { hue: -10, saturation: 10, luminance: -6 } }, wheels: { lift: { x: -0.018, y: 0.012 }, gain: { x: 0.012, y: 0.014 } } }),

  mLook('v4_25_tropical_travel', '25. Tropical Travel', 'Du lịch nhiệt đới rực rỡ: nước biển xanh ngọc, cát vàng ấm, trời trong vắt.', '#4eb8b0',
    { exposure: 0.06, temperature: 4, contrast: 10, highlights: -22, shadows: 14, dehaze: 8, vibrance: 18, colorDensity: 18, clarity: 6 },
    { rgb: C_CLEAN, calibration: { blueHue: -16, blueSat: 14 }, mixer: { orange: { hue: -2, saturation: 6, luminance: 4 }, green: { hue: -6, saturation: 4, luminance: -4 }, aqua: { hue: -6, saturation: 22, luminance: 8 }, blue: { hue: -16, saturation: 12, luminance: -4 } } }),

  mLook('v4_26_ocean_blue', '26. Ocean Blue', 'Biển xanh sâu & du thuyền: sắc lam đại dương tinh khiết, trắng mây sạch, da rám nắng khỏe.', '#4c88b8',
    { temperature: -6, contrast: 12, highlights: -22, shadows: 12, dehaze: 10, vibrance: 14, colorDensity: 20 },
    { rgb: C_CLEAN, calibration: { blueHue: -10, blueSat: 16 }, mixer: { orange: { hue: 0, saturation: 6, luminance: 4 }, aqua: { hue: 4, saturation: 18, luminance: 6 }, blue: { hue: -6, saturation: 18, luminance: -8 } }, wheels: { lift: { x: -0.016, y: -0.004 }, gain: { x: 0.008, y: 0.008 } } }),

  mLook('v4_27_night_luxury', '27. Night Luxury', 'Phố đêm sang trọng: giữ nguồn đèn vàng ấm, khử nhiễu sạch, xanh đêm sâu lắng.', '#3d4f6e',
    { temperature: -6, contrast: 12, highlights: -26, shadows: 12, blacks: -6, dehaze: 6, colorDensity: 22, filmPrint: 28, denoise: 18, halation: 12 },
    { rgb: C_FILM2383, calibration: { blueHue: -14, blueSat: 18 }, mixer: { orange: { hue: -4, saturation: 8, luminance: 4 }, yellow: { hue: -10, saturation: -10, luminance: 0 }, blue: { hue: -12, saturation: 14, luminance: -8 } }, wheels: { lift: { x: -0.024, y: -0.006 }, gain: { x: 0.02, y: 0.014 } } }),

  mLook('v4_28_urban_street', '28. Urban Street', 'Đường phố hiện đại: tương phản gãy gọn, kiến trúc sắc nét, tông xám thép & điểm nhấn ấm.', '#6c757d',
    { temperature: -4, contrast: 16, highlights: -18, shadows: 10, blacks: -8, dehaze: 8, saturation: -12, clarity: 14, colorDensity: 18, sharpness: 14 },
    { rgb: C_EDITORIAL, mixer: { red: { hue: 0, saturation: 12, luminance: -4 }, orange: { hue: -2, saturation: 6, luminance: 2 }, yellow: { hue: -12, saturation: -24, luminance: -6 }, green: { hue: -16, saturation: -42, luminance: -12 }, blue: { hue: -10, saturation: -12, luminance: -10 } }, wheels: { lift: { x: -0.014, y: 0.002 } } }),

  mLook('v4_29_vietnamese_portrait', '29. Vietnamese Portrait', 'Chân dung người Việt: khử ám vàng xỉn, giữ sắc da trắng hồng khỏe tự nhiên, hợp áo dài & ngoại cảnh.', '#e8c4b8',
    { exposure: 0.1, temperature: -3, tint: 4, contrast: 4, highlights: -20, shadows: 16, whites: 6, vibrance: 10, saturation: -4, colorDensity: 8 },
    { rgb: C_CLEAN, mixer: { red: { hue: 2, saturation: 4, luminance: 6 }, orange: { hue: 2, saturation: -6, luminance: 12 }, yellow: { hue: -8, saturation: -20, luminance: 4 }, green: { hue: 10, saturation: -18, luminance: 0 } }, wheels: { gain: { x: 0.012, y: 0.004 } } }),

  mLook('v4_30_family_natural', '30. Family Natural', 'Ảnh gia đình ấm áp: màu trung thực tươi tắn, mở nhẹ vùng tối giữ rõ gương mặt mọi thành viên.', '#e0ccb8',
    { exposure: 0.1, temperature: 3, tint: 2, contrast: 4, highlights: -18, shadows: 18, whites: 6, vibrance: 10, colorDensity: 6 },
    { rgb: C_CLEAN, mixer: { orange: { hue: 0, saturation: -4, luminance: 10 }, yellow: { hue: -4, saturation: -10, luminance: 2 }, green: { hue: 6, saturation: -10, luminance: 0 } } }),

  mLook('v4_31_baby_soft', '31. Baby Soft', 'Trẻ em & Newborn: ánh sáng mềm mịn, tông kem sữa dịu mắt, không đẩy tương phản gắt.', '#f2e4dc',
    { exposure: 0.14, temperature: 2, tint: 3, contrast: -6, highlights: -18, shadows: 20, whites: 4, vibrance: 6, saturation: -6, clarity: -6, glow: 10 },
    { rgb: C_AIRY, mixer: { red: { hue: 2, saturation: -8, luminance: 8 }, orange: { hue: 2, saturation: -8, luminance: 12 }, yellow: { hue: 0, saturation: -16, luminance: 6 } }, wheels: { gain: { x: 0.012, y: 0.008 } } }),

  mLook('v4_32_studio_beauty', '32. Studio Beauty', 'Beauty & Mỹ phẩm Studio: da đều màu sắc nét từng sợi mi, tương phản tinh sạch.', '#e5cfc8',
    { exposure: 0.08, contrast: 8, highlights: -14, shadows: 10, whites: 8, vibrance: 8, colorDensity: 10, dodgeBurn: 14, sharpness: 14 },
    { rgb: C_CLEAN, mixer: { red: { hue: 2, saturation: 4, luminance: 4 }, orange: { hue: 2, saturation: -5, luminance: 10 }, yellow: { hue: -6, saturation: -16, luminance: 2 } }, wheels: { gain: { x: 0.008, y: 0.004 } } }),

  mLook('v4_33_commercial_clean', '33. Commercial Clean', 'Thương mại & Sản phẩm chuẩn màu: không ám màu, sắc nét sạch sẽ, đối chứng trung thực.', '#dce2e8',
    { contrast: 8, highlights: -10, shadows: 8, whites: 8, blacks: -4, dehaze: 4, vibrance: 6, clarity: 6, sharpness: 14 },
    { rgb: C_CLEAN }),

  mLook('v4_34_food_premium', '34. Food Premium', 'Ẩm thực cao cấp: làm nổi sắc đỏ/cam ngon miệng, giữ độ bóng món ăn & tương phản sạch.', '#d99668',
    { exposure: 0.06, temperature: 6, contrast: 12, highlights: -16, shadows: 12, dehaze: 4, vibrance: 14, colorDensity: 16, clarity: 10, sharpness: 14 },
    { rgb: C_CLEAN, mixer: { red: { hue: -2, saturation: 12, luminance: 4 }, orange: { hue: -2, saturation: 12, luminance: 6 }, yellow: { hue: -6, saturation: 8, luminance: 4 }, green: { hue: 8, saturation: 10, luminance: 2 }, blue: { hue: 0, saturation: -24, luminance: -4 } } }),

  mLook('v4_35_landscape_hdr_natural', '35. Landscape HDR Natural', 'Phong cảnh HDR tự nhiên: dải động rộng, mây trời nổi khối không giả, lá cây chân thực.', '#6ca6c1',
    { contrast: 12, highlights: -28, shadows: 22, whites: 8, blacks: -6, dehaze: 10, vibrance: 16, colorDensity: 18, clarity: 10, sharpness: 14 },
    { rgb: C_CLEAN, mixer: { green: { hue: 6, saturation: 4, luminance: -4 }, aqua: { hue: -4, saturation: 12, luminance: 2 }, blue: { hue: -6, saturation: 12, luminance: -8 } } }),

  mLook('v4_36_bw_fine_art', '36. Black & White Fine Art', 'Đen trắng nghệ thuật Leica/Silver Gelatin: tương phản giàu sắc độ xám, giữ chi tiết vùng tối.', '#63686e',
    { contrast: 18, highlights: -18, shadows: 12, whites: 8, blacks: -10, saturation: -100, clarity: 10, grain: 10, sharpness: 12 },
    { rgb: C_BW, mixer: { red: { hue: 0, saturation: 0, luminance: 14 }, orange: { hue: 0, saturation: 0, luminance: 18 }, yellow: { hue: 0, saturation: 0, luminance: 8 }, green: { hue: 0, saturation: 0, luminance: -8 }, blue: { hue: 0, saturation: 0, luminance: -26 } } }),

  mLook('v4_37_matte_luxury', '37. Matte Luxury', 'Phim mờ sang trọng: nâng nhẹ điểm đen tinh tế (không bạc), tông trung tính thời thượng.', '#8d8780',
    { contrast: 6, highlights: -20, shadows: 12, fade: 14, saturation: -10, colorDensity: 16, filmPrint: 26 },
    { rgb: C_MATTE, mixer: { orange: { hue: 0, saturation: -6, luminance: 6 }, yellow: { hue: -10, saturation: -24, luminance: -4 }, green: { hue: -16, saturation: -34, luminance: -10 }, blue: { hue: -10, saturation: -18, luminance: -6 } }, wheels: { lift: { x: -0.01, y: 0.004 }, gain: { x: 0.014, y: 0.012 } } }),

  mLook('v4_38_moody_brown', '38. Moody Brown', 'Nâu trầm nghệ thuật: lá cây chuyển nâu đồng dịu, làn da nổi khối ấm áp trên nền tối.', '#8a6d56',
    { exposure: -0.04, temperature: 10, contrast: 12, highlights: -22, shadows: 10, blacks: -6, saturation: -12, colorDensity: 20, filmPrint: 32, vignette: 12 },
    { rgb: C_FILM2383, calibration: { redHue: 10, greenHue: -14, blueHue: -12 }, mixer: { orange: { hue: -2, saturation: -4, luminance: 6 }, yellow: { hue: -26, saturation: -28, luminance: -10 }, green: { hue: -42, saturation: -48, luminance: -18 }, blue: { hue: -10, saturation: -28, luminance: -12 } }, wheels: { lift: { x: 0.014, y: 0.006 }, gain: { x: 0.018, y: 0.014 } } }),

  mLook('v4_39_chocolate_portrait', '39. Chocolate Portrait', 'Chân dung nâu sô-cô-la sang trọng: tương phản ấm sâu, giữ da mịn có khối, hợp ảnh thời trang thu đông.', '#755343',
    { temperature: 8, tint: 2, contrast: 14, highlights: -20, shadows: 10, blacks: -8, saturation: -10, colorDensity: 22, filmPrint: 34, dodgeBurn: 14 },
    { rgb: C_EDITORIAL, mixer: { red: { hue: 4, saturation: -8, luminance: -4 }, orange: { hue: -2, saturation: -4, luminance: 6 }, yellow: { hue: -22, saturation: -32, luminance: -10 }, green: { hue: -36, saturation: -52, luminance: -20 }, blue: { hue: -8, saturation: -30, luminance: -14 } }, wheels: { lift: { x: 0.016, y: 0.004 }, gamma: { x: 0.01, y: 0.006 }, gain: { x: 0.016, y: 0.012 } } }),

  mLook('v4_40_champagne_gold', '40. Champagne Gold', 'Vàng sâm-panh tiệc cưới & sự kiện: ánh sáng lung linh ấm sang, da trắng sáng rạng rỡ.', '#dec8a4',
    { exposure: 0.08, temperature: 6, tint: 2, contrast: 6, highlights: -24, shadows: 16, vibrance: 10, saturation: -6, colorDensity: 12, glow: 10 },
    { rgb: C_IVORY, mixer: { orange: { hue: 0, saturation: -5, luminance: 10 }, yellow: { hue: -6, saturation: -14, luminance: 6 }, green: { hue: -10, saturation: -28, luminance: -4 }, blue: { hue: -8, saturation: -18, luminance: -4 } }, wheels: { gamma: { x: 0.01, y: 0.008 }, gain: { x: 0.024, y: 0.018 } } }),
]
