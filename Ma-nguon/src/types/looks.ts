import { ADJUSTMENT_SPECS, DEFAULT_ADJUSTMENTS, type Adjustments } from './adjustments'
import { defaultGrade, WHEEL_KEYS, type Curve, type Grade, type Wheels } from './grade'
import { normaliseMixer, type Mixer } from './mixer'
import {
  CALIBRATION_KEYS,
  normaliseCalibration,
  type Calibration,
} from './calibration'
import { LOOKS_PRO } from './looksPro'
import { LOOKS_LANDSCAPE_PRO } from './looksLandscapePro'
import { LOOKS_FILM_ART } from './looksFilmArt'
import { LOOKS_MASTER_V4 } from './looksMasterV4'
import { LOOKS_USER_PACK } from './looksUserPack'
import { LOOKS_DRIVE_PACK } from './looksDrivePack'

export type Look = {
  id: string
  name: string
  family: string
  description: string
  color: string
  adjustments: Adjustments
  grade: Grade
}

type LookChannels = Partial<Record<'r' | 'g' | 'b', number[][]>>
type LookWheels = Partial<Record<keyof Wheels, Partial<Wheels[keyof Wheels]>>>

interface LookExtra {
  rgb?: number[][]
  channels?: LookChannels
  mixer?: Partial<Mixer>
  calibration?: Partial<Calibration>
  wheels?: LookWheels
}

const curve = (pairs: number[][]): Curve => pairs.map(([x, y]) => ({ x, y }))

function look(
  id: string,
  name: string,
  family: string,
  description: string,
  color: string,
  a: Partial<Adjustments>,
  extra: LookExtra = {},
): Look {
  const grade = defaultGrade()
  if (extra.rgb) grade.curves.rgb = curve(extra.rgb)
  if (extra.channels) {
    for (const k of ['r', 'g', 'b'] as const) {
      if (extra.channels[k]) grade.curves[k] = curve(extra.channels[k]!)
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
    family,
    description,
    color,
    adjustments: { ...DEFAULT_ADJUSTMENTS, ...a },
    grade,
  }
}

// Reusable master tone curve templates
const S = [
  [0, 0],
  [0.22, 0.17],
  [0.5, 0.51],
  [0.8, 0.85],
  [1, 1],
]
const S_DEEP = [
  [0, 0],
  [0.18, 0.11],
  [0.5, 0.5],
  [0.82, 0.89],
  [1, 1],
]
const M = [
  [0, 0.055],
  [0.2, 0.19],
  [0.5, 0.51],
  [0.8, 0.82],
  [1, 0.97],
]
const AIRY = [
  [0, 0.03],
  [0.25, 0.28],
  [0.55, 0.6],
  [0.82, 0.86],
  [1, 0.985],
]
const PRINT = [
  [0, 0.02],
  [0.22, 0.16],
  [0.5, 0.5],
  [0.78, 0.84],
  [1, 0.96],
]

export const LOOKS: Look[] = [
  // =========================================================================
  // 1. CƠ BẢN (3)
  // =========================================================================
  look('neutral', 'Nguyên bản', 'Cơ bản', 'Không áp dụng bộ màu.', '#a0a29d', {}),
  ...LOOKS_MASTER_V4,
  ...LOOKS_USER_PACK,
  look(
    'clean',
    'Sự kiện trong trẻo',
    'Cơ bản',
    'Màu trung thực, mở nhẹ vùng tối và giữ chi tiết vùng sáng.',
    '#b4c4c1',
    { highlights: -18, shadows: 16, vibrance: 9, clarity: 8, sharpness: 15 },
  ),
  look(
    'true_balance',
    'Cân bằng tự nhiên',
    'Cơ bản',
    'Tối ưu dải động nhẹ nhàng, giữ màu gốc sắc nét cho mọi thể loại.',
    '#9db8b2',
    { contrast: 6, highlights: -14, shadows: 12, dehaze: 6, vibrance: 10, clarity: 6, sharpness: 12 },
  ),

  // =========================================================================
  // 2. TRONG TRẺO & THANH XUÂN (16)
  // =========================================================================
  look(
    'clear_morning',
    'Trong Trẻo Ban Mai',
    'Trong trẻo',
    'Sáng trong tinh khiết, mở vùng tối thoáng, khử ám vàng và giữ da hồng tự nhiên.',
    '#dbeaf2',
    { exposure: 0.2, temperature: -4, tint: 3, contrast: -4, highlights: -22, shadows: 24, whites: 8, vibrance: 10, saturation: -4, clarity: 4, sharpness: 10 },
    {
      rgb: AIRY,
      calibration: { blueHue: -8, greenHue: 6 },
      mixer: {
        orange: { hue: -2, saturation: -8, luminance: 14 },
        yellow: { hue: -6, saturation: -18, luminance: 10 },
        blue: { hue: -6, saturation: 8, luminance: 8 },
      },
    },
  ),
  look(
    'youth_breeze',
    'Thanh Xuân Vườn Trường',
    'Trong trẻo',
    'Xanh trời trong vắt, lá xanh mướt nhẹ, gương mặt sáng rạng rỡ tràn đầy sức sống.',
    '#a8d8eb',
    { exposure: 0.18, temperature: -6, tint: 2, contrast: 2, highlights: -20, shadows: 22, vibrance: 14, saturation: -2, texture: -6, glow: 10 },
    {
      rgb: AIRY,
      calibration: { blueHue: -10, greenHue: 10, redHue: 2 },
      mixer: {
        orange: { hue: -2, saturation: -8, luminance: 12 },
        green: { hue: 8, saturation: -6, luminance: 10 },
        blue: { hue: -8, saturation: 12, luminance: 6 },
      },
    },
  ),
  look(
    'dalat_morning',
    'Nắng Sớm Đà Lạt',
    'Trong trẻo',
    'Nắng mai ấm dịu hòa làn sương trong trẻo, cực đẹp cho chân dung ngoại cảnh.',
    '#e8dec8',
    { exposure: 0.16, temperature: 6, tint: 2, contrast: -6, highlights: -22, shadows: 24, vibrance: 8, saturation: -5, glow: 16 },
    {
      rgb: AIRY,
      calibration: { redHue: 6, blueHue: -8 },
      mixer: {
        orange: { hue: -2, saturation: -6, luminance: 12 },
        yellow: { hue: -8, saturation: -10, luminance: 8 },
        green: { hue: 4, saturation: -12, luminance: 8 },
      },
    },
  ),
  look(
    'crystal_dew',
    'Sương Mai Tinh Khiết',
    'Trong trẻo',
    'Tông trắng xanh mát mắt, sắc độ sạch sẽ và độ trong suốt chuẩn studio.',
    '#d2e7ed',
    { exposure: 0.22, temperature: -10, tint: 1, contrast: -2, highlights: -18, shadows: 22, whites: 10, vibrance: 8, saturation: -8, clarity: 6, sharpness: 12 },
    {
      rgb: AIRY,
      mixer: {
        orange: { hue: -2, saturation: -10, luminance: 14 },
        yellow: { hue: -4, saturation: -24, luminance: 10 },
        aqua: { hue: -4, saturation: 10, luminance: 8 },
      },
    },
  ),
  look(
    'summer_soda',
    'Mùa Hè Xanh Biếc',
    'Trong trẻo',
    'Xanh ngọc-lam tươi mát kiểu phim mùa hè thanh xuân, nổi bật nụ cười rạng rỡ.',
    '#7bc9e3',
    { exposure: 0.14, temperature: -8, tint: -2, contrast: 6, highlights: -20, shadows: 20, dehaze: 6, vibrance: 18, clarity: 6 },
    {
      rgb: AIRY,
      calibration: { blueHue: -14, greenHue: 12, blueSat: 10 },
      mixer: {
        aqua: { hue: -6, saturation: 16, luminance: 8 },
        blue: { hue: -10, saturation: 14, luminance: 6 },
        orange: { hue: -2, saturation: -6, luminance: 10 },
      },
    },
  ),
  look(
    'clear_honey',
    'Nắng Vàng Trong Veo',
    'Trong trẻo',
    'Nắng vàng nhẹ trong trẻo không gắt, vùng sáng mềm mại và làn da tươi tắn.',
    '#f0d9b5',
    { exposure: 0.16, temperature: 10, tint: 3, contrast: -4, highlights: -24, shadows: 22, vibrance: 12, saturation: -4, glow: 14 },
    {
      rgb: AIRY,
      mixer: {
        orange: { hue: -3, saturation: -6, luminance: 12 },
        yellow: { hue: -6, saturation: -6, luminance: 10 },
      },
    },
  ),
  look(
    'peach_bloom',
    'Hồng Đào Tươi Tắn',
    'Trong trẻo',
    'Làn da ửng hồng đào tự nhiên, ánh sáng mượt mà căng tràn sức sống thanh xuân.',
    '#f2ccd0',
    { exposure: 0.2, temperature: 2, tint: 8, contrast: -8, highlights: -18, shadows: 22, saturation: -6, skinSmooth: 18, skinBrighten: 10, glow: 14 },
    {
      rgb: AIRY,
      mixer: {
        red: { hue: 6, saturation: 10, luminance: 8 },
        orange: { hue: -4, saturation: -8, luminance: 14 },
        yellow: { hue: -6, saturation: -18, luminance: 8 },
      },
    },
  ),
  look(
    'mint_fresh',
    'Trà Xanh Thanh Mát',
    'Trong trẻo',
    'Xanh lá non dịu mắt kết hợp tông trắng sạch cho ảnh công viên, café và dã ngoại.',
    '#b5dec8',
    { exposure: 0.16, temperature: -4, tint: -4, contrast: -4, highlights: -20, shadows: 22, vibrance: 10, saturation: -6 },
    {
      rgb: AIRY,
      calibration: { greenHue: 12, blueHue: -6 },
      mixer: {
        green: { hue: 10, saturation: -4, luminance: 12 },
        yellow: { hue: 6, saturation: -14, luminance: 8 },
        orange: { hue: -2, saturation: -8, luminance: 12 },
      },
    },
  ),
  look(
    'azure_coast',
    'Biển Xanh Nắng Trắng',
    'Trong trẻo',
    'Sắc biển xanh ngọc sáng trong, mây trắng tinh khôi, bảo vệ tông da tự nhiên.',
    '#82c7e0',
    { exposure: 0.14, temperature: -4, contrast: 6, highlights: -22, shadows: 20, dehaze: 8, vibrance: 16, clarity: 6 },
    {
      rgb: AIRY,
      mixer: {
        blue: { hue: -8, saturation: 14, luminance: 8 },
        aqua: { hue: -4, saturation: 18, luminance: 8 },
        orange: { hue: -2, saturation: -6, luminance: 10 },
      },
    },
  ),
  look(
    'spring_meadow',
    'Cỏ Hoa Mùa Xuân',
    'Trong trẻo',
    'Sắc hoa tươi tắn hòa cỏ xanh dịu nhẹ, chuyển sáng êm cho ảnh ngoại cảnh.',
    '#c6dfb8',
    { exposure: 0.15, temperature: 4, tint: 3, contrast: -2, highlights: -18, shadows: 20, vibrance: 14, saturation: -2, glow: 10 },
    {
      rgb: AIRY,
      mixer: {
        green: { hue: 4, saturation: -4, luminance: 8 },
        magenta: { hue: -4, saturation: 12, luminance: 6 },
        orange: { hue: -2, saturation: -6, luminance: 10 },
      },
    },
  ),
  look(
    'bright_city',
    'Phố Sáng Cuối Tuần',
    'Trong trẻo',
    'Trong trẻo hiện đại, sạch ám màu đường phố cho ảnh dạo phố & thời trang trẻ.',
    '#cfd8e0',
    { exposure: 0.16, temperature: -4, contrast: 8, highlights: -18, shadows: 20, whites: 8, vibrance: 10, saturation: -6, clarity: 10, sharpness: 14 },
    {
      rgb: AIRY,
      mixer: {
        orange: { hue: -2, saturation: -6, luminance: 10 },
        blue: { hue: -4, saturation: 6, luminance: 6 },
      },
    },
  ),
  look(
    'airy_muse',
    'Nàng Thơ Ánh Sáng',
    'Trong trẻo',
    'Sáng bồng bềnh nhẹ nhàng với lớp Orton Glow tinh tế, đậm chất thơ.',
    '#ece3e6',
    { exposure: 0.24, temperature: 3, tint: 5, contrast: -12, highlights: -20, shadows: 26, saturation: -10, texture: -12, glow: 24 },
    {
      rgb: AIRY,
      mixer: {
        orange: { hue: -3, saturation: -10, luminance: 14 },
        green: { hue: -8, saturation: -22, luminance: 8 },
      },
    },
  ),
  look(
    'cloud_nine',
    'Mây Trắng Trời Cao',
    'Trong trẻo',
    'Nâng sáng vùng tối thoáng đạt, bầu trời xanh phấn dịu mang cảm giác bay bổng.',
    '#bdd8f0',
    { exposure: 0.2, temperature: -6, contrast: -6, highlights: -24, shadows: 26, whites: 10, vibrance: 12, saturation: -6 },
    {
      rgb: AIRY,
      mixer: {
        blue: { hue: -6, saturation: 10, luminance: 12 },
        aqua: { hue: 0, saturation: 8, luminance: 10 },
        orange: { hue: -2, saturation: -8, luminance: 12 },
      },
    },
  ),
  look(
    'citrus_fresh',
    'Sắc Cam Tươi Mát',
    'Trong trẻo',
    'Tươi tắn năng động, sắc cam-vàng sáng trong kết hợp nền xanh dương sạch.',
    '#f2c58a',
    { exposure: 0.12, temperature: 6, contrast: 8, highlights: -18, shadows: 18, vibrance: 18, clarity: 8, sharpness: 12 },
    {
      rgb: AIRY,
      calibration: { redHue: 6, blueHue: -10 },
      mixer: {
        yellow: { hue: -4, saturation: 12, luminance: 8 },
        blue: { hue: -8, saturation: 10, luminance: 4 },
      },
    },
  ),
  look(
    'clean_pro_studio',
    'Studio Sáng Tự Nhiên',
    'Trong trẻo',
    'Màu sắc chuẩn thương mại, sáng trong sắc nét, khử ám màu cho ảnh dịch vụ cao cấp.',
    '#e4e8ec',
    { exposure: 0.14, temperature: -2, contrast: 6, highlights: -18, shadows: 20, whites: 10, dehaze: 6, vibrance: 10, clarity: 8, sharpness: 16 },
    {
      rgb: AIRY,
      mixer: {
        orange: { hue: -2, saturation: -6, luminance: 10 },
        yellow: { hue: -4, saturation: -14, luminance: 8 },
      },
    },
  ),
  look(
    'golden_youth',
    'Thanh Xuân Chiều Nắng',
    'Trong trẻo',
    'Ánh nắng chiều trong trẻo ấm áp, giữ bầu trời thoáng và màu da rạng rỡ.',
    '#ebd0a7',
    { exposure: 0.16, temperature: 12, tint: 4, contrast: 2, highlights: -24, shadows: 22, vibrance: 12, glow: 18 },
    {
      rgb: AIRY,
      wheels: { gain: { x: 0.1, y: 0.05, master: 0.02 } },
      mixer: {
        orange: { hue: -3, saturation: -4, luminance: 12 },
        blue: { hue: -6, saturation: 6, luminance: 6 },
      },
    },
  ),

  // =========================================================================
  // 2. PHIM NHỰA — ANALOG FILM (10)
  // =========================================================================
  look(
    'portra400',
    'Phim Chân Dung 400 Ấm',
    'Phim Nhựa',
    'Màu da ấm ngọt, vùng sáng mềm và xanh lá trầm đặc trưng phim chân dung.',
    '#d9b596',
    { exposure: 0.08, temperature: 9, tint: 3, highlights: -20, shadows: 18, vibrance: 8, saturation: -5, fade: 8, grain: 14 },
    {
      rgb: AIRY,
      calibration: { redHue: 8, redSat: -4, blueHue: -8, blueSat: 6 },
      mixer: {
        orange: { hue: -2, saturation: -6, luminance: 8 },
        green: { hue: -14, saturation: -22, luminance: -6 },
        yellow: { hue: -8, saturation: -10, luminance: 4 },
      },
    },
  ),
  look(
    'portra160',
    'Phim Chân Dung 160 Mềm',
    'Phim Nhựa',
    'Tương phản dịu, sắc phấn pastel sáng mịn cho ảnh ngoài trời nắng gắt.',
    '#e0c7b4',
    { exposure: 0.12, temperature: 5, contrast: -10, highlights: -24, shadows: 22, saturation: -9, fade: 12, grain: 9 },
    {
      rgb: M,
      mixer: {
        orange: { hue: 0, saturation: -8, luminance: 10 },
        green: { hue: -10, saturation: -25, luminance: 6 },
        blue: { hue: -6, saturation: -12, luminance: 8 },
      },
    },
  ),
  look(
    'gold200',
    'Phim Nắng Vàng 200',
    'Phim Nhựa',
    'Ánh nắng vàng rực rỡ, hoài niệm mùa hè với hạt phim cổ điển.',
    '#dfb46f',
    { temperature: 18, tint: -2, contrast: 8, highlights: -18, shadows: 12, vibrance: 14, saturation: -3, fade: 6, grain: 18 },
    {
      rgb: PRINT,
      channels: { b: [[0, 0.03], [0.5, 0.46], [1, 0.91]] },
      calibration: { redHue: 10, greenHue: 6, blueHue: -12 },
      mixer: {
        yellow: { hue: -6, saturation: 12, luminance: 4 },
        blue: { hue: -12, saturation: -10, luminance: -4 },
      },
    },
  ),
  look(
    'ektar100',
    'Phim Sắc Rực 100',
    'Phim Nhựa',
    'Bão hòa sống động, đỏ sâu và tương phản cao cho du lịch, phong cảnh.',
    '#cc6f58',
    { contrast: 18, highlights: -16, shadows: 8, dehaze: 10, vibrance: 24, saturation: 10, clarity: 10, grain: 8 },
    {
      rgb: S,
      calibration: { redSat: 14, blueSat: 12, greenHue: -6 },
      mixer: {
        red: { hue: -4, saturation: 14, luminance: -4 },
        blue: { hue: -6, saturation: 14, luminance: -8 },
      },
    },
  ),
  look(
    'cinestill800t',
    'Phim Đêm Tungsten 800T',
    'Phim Nhựa',
    'Phim đêm tungsten xanh lạnh kèm quầng sáng đỏ (Halation) quanh đèn đường.',
    '#4f8c9c',
    { temperature: -22, tint: -6, contrast: 14, highlights: -15, shadows: 12, halation: 52, glow: 14, fade: 10, grain: 22 },
    {
      rgb: PRINT,
      channels: {
        r: [[0, 0], [0.3, 0.25], [0.75, 0.79], [1, 1]],
        b: [[0, 0.06], [0.35, 0.39], [0.75, 0.72], [1, 0.95]],
      },
      calibration: { redHue: 10, blueHue: -18, blueSat: 14 },
      mixer: {
        aqua: { hue: -8, saturation: 16, luminance: 4 },
        orange: { hue: -6, saturation: 12, luminance: 6 },
      },
    },
  ),
  look(
    'pro400h',
    'Phim Ngọc Nhật 400H',
    'Phim Nhựa',
    'Tông xanh ngọc đặc trưng phim Nhật, sáng thoáng và chuyển vùng cực êm.',
    '#8db8ad',
    { exposure: 0.1, temperature: -4, tint: -5, contrast: -6, highlights: -22, shadows: 20, saturation: -8, fade: 10, grain: 12 },
    {
      rgb: AIRY,
      calibration: { greenHue: 14, greenSat: -10, blueHue: -10 },
      mixer: {
        green: { hue: 14, saturation: -18, luminance: 8 },
        aqua: { hue: -6, saturation: 10, luminance: 6 },
        orange: { hue: -2, saturation: -8, luminance: 8 },
      },
    },
  ),
  look(
    'chrome',
    'Chrome Mộc',
    'Phim Nhựa',
    'Bão hòa tiết chế, bóng đổ lạnh, sắc ấm dịu. Cảm hứng phim Nhật.',
    '#b6bca2',
    { contrast: 9, highlights: -20, shadows: 8, saturation: -16, grain: 9 },
    {
      rgb: M,
      channels: {
        b: [[0, 0.025], [0.5, 0.49], [1, 0.96]],
        r: [[0, 0.01], [0.5, 0.51], [1, 1]],
      },
      mixer: {
        green: { hue: -12, saturation: -18, luminance: -4 },
        blue: { hue: -7, saturation: -15, luminance: -7 },
      },
    },
  ),
  look(
    'velvet',
    'Velvet Xanh',
    'Phim Nhựa',
    'Màu thiên nhiên đậm, tương phản rõ; phù hợp ảnh phong cảnh.',
    '#78ac83',
    { contrast: 15, highlights: -16, vibrance: 23, saturation: 7 },
    {
      rgb: S,
      mixer: {
        green: { hue: -9, saturation: 14, luminance: -8 },
        blue: { hue: -3, saturation: 14, luminance: -10 },
      },
    },
  ),
  look(
    'softneg',
    'Âm bản mềm',
    'Phim Nhựa',
    'Chân dung sáng, chuyển vùng mềm, xanh lá dịu.',
    '#b8c6b1',
    { temperature: 4, contrast: -8, highlights: -12, shadows: 14, saturation: -8 },
    {
      rgb: M,
      mixer: {
        green: { hue: -10, saturation: -20, luminance: 5 },
        orange: { hue: 0, saturation: -6, luminance: 6 },
      },
    },
  ),
  look(
    'amber',
    'Amber Ký ức',
    'Phim Nhựa',
    'Sắc vàng mật, đen nâng nhẹ và hạt phim mịn.',
    '#d7b17a',
    { temperature: 15, tint: -3, highlights: -18, saturation: -9, grain: 19 },
    {
      rgb: M,
      channels: { b: [[0, 0.02], [0.5, 0.47], [1, 0.92]] },
    },
  ),

  // =========================================================================
  // 3. CHÂN DUNG & LÀM ĐẸP — PORTRAIT / MEITU STYLE (9)
  // =========================================================================
  look(
    'portrait',
    'Da tự nhiên',
    'Chân dung',
    'Da ấm vừa, tương phản mềm; không thay đổi hình dáng khuôn mặt.',
    '#dab8a6',
    { temperature: 3, highlights: -14, shadows: 10, vibrance: 4, saturation: -3 },
    {
      rgb: [[0, 0.015], [0.25, 0.25], [0.6, 0.63], [1, 0.98]],
      mixer: { orange: { hue: -2, saturation: -5, luminance: 5 } },
    },
  ),
  look(
    'korean_milk',
    'Da Sứ Hàn Quốc',
    'Chân dung',
    'Sáng trong kiểu Hàn Quốc: mịn da tự nhiên, khử ám vàng, ánh sáng mơ màng.',
    '#f0ddd5',
    { exposure: 0.22, temperature: -4, tint: 5, contrast: -12, highlights: -16, shadows: 22, saturation: -10, texture: -24, glow: 18 },
    {
      rgb: AIRY,
      mixer: {
        orange: { hue: -4, saturation: -14, luminance: 16 },
        yellow: { hue: -6, saturation: -22, luminance: 10 },
        red: { hue: 4, saturation: 6, luminance: 4 },
      },
    },
  ),
  look(
    'japanese_airy',
    'Nhật Bản Thanh Xuân',
    'Chân dung',
    'Ánh sáng trong trẻo pha xanh dịu, da sáng mịn đầy sức sống.',
    '#c9dce0',
    { exposure: 0.2, temperature: -8, tint: -2, contrast: -10, highlights: -22, shadows: 24, vibrance: 6, saturation: -8, texture: -12, glow: 14 },
    {
      rgb: AIRY,
      calibration: { blueHue: -10, greenHue: 8 },
      mixer: {
        orange: { hue: -2, saturation: -10, luminance: 14 },
        blue: { hue: -8, saturation: 8, luminance: 10 },
        green: { hue: 10, saturation: -16, luminance: 6 },
      },
    },
  ),
  look(
    'softwarm',
    'Nắng trên da',
    'Chân dung',
    'Ánh sáng ấm, màu da tươi nhẹ, bóng đổ mềm.',
    '#d3a07d',
    { exposure: 0.1, temperature: 8, highlights: -18, shadows: 12, saturation: -5, glow: 12 },
    {
      mixer: { orange: { hue: -3, saturation: -7, luminance: 7 } },
    },
  ),
  look(
    'editorial',
    'Chân dung tạp chí',
    'Chân dung',
    'Độ tương phản có chiều sâu, màu nền tiết chế chuẩn tạp chí thời trang.',
    '#a49895',
    { contrast: 15, highlights: -15, shadows: 6, vibrance: -4, saturation: -9, clarity: 8, sharpness: 12 },
    {
      rgb: S,
      mixer: {
        green: { hue: 0, saturation: -24, luminance: -6 },
        blue: { hue: 0, saturation: -16, luminance: -4 },
      },
    },
  ),
  look(
    'rosy_glow',
    'Hồng Hào Tự Nhiên',
    'Chân dung',
    'Thêm sắc ửng hồng nhẹ trên má, làm mịn bề mặt da và dịu vùng tối.',
    '#e3b2b2',
    { exposure: 0.12, temperature: 4, tint: 9, contrast: -6, highlights: -14, shadows: 16, texture: -18, glow: 16 },
    {
      rgb: AIRY,
      mixer: {
        red: { hue: 4, saturation: 10, luminance: 6 },
        orange: { hue: -5, saturation: -6, luminance: 10 },
      },
    },
  ),
  look(
    'studio_beauty',
    'Studio Ánh Mềm',
    'Chân dung',
    'Tối ưu ảnh chụp đèn studio: da đều màu, mắt nét, chuyển sáng mượt.',
    '#cfb7a8',
    { contrast: 8, highlights: -18, shadows: 14, vibrance: 5, saturation: -4, texture: -16, sharpness: 18 },
    {
      calibration: { redHue: 4, blueHue: -4 },
      mixer: {
        orange: { hue: -2, saturation: -8, luminance: 8 },
        yellow: { hue: -8, saturation: -14, luminance: 4 },
      },
    },
  ),
  look(
    'golden_portrait',
    'Nắng Mật Hoàng Hôn',
    'Chân dung',
    'Tông vàng mật ong lãng mạn kèm quầng sáng mềm ngược nắng.',
    '#e0a96d',
    { temperature: 22, tint: 4, highlights: -24, shadows: 16, saturation: -4, glow: 28, halation: 14 },
    {
      rgb: M,
      wheels: { gain: { x: 0.18, y: 0.08, master: 0.02 } },
      mixer: {
        orange: { hue: -3, saturation: 6, luminance: 8 },
        yellow: { hue: -10, saturation: 10, luminance: 6 },
      },
    },
  ),
  look(
    'grad_clean',
    'Kỷ Yếu Trong Trẻo',
    'Chân dung',
    'Sáng mặt, xanh lá tươi mát, màu áo dài/đồng phục sạch tinh khôi.',
    '#b8d1c5',
    { exposure: 0.14, temperature: 2, highlights: -16, shadows: 18, vibrance: 12, texture: -10, clarity: 4 },
    {
      rgb: AIRY,
      mixer: {
        orange: { hue: -2, saturation: -6, luminance: 12 },
        green: { hue: 6, saturation: -8, luminance: 8 },
        blue: { hue: -4, saturation: 6, luminance: 6 },
      },
    },
  ),

  // =========================================================================
  // 4. ĐIỆN ẢNH — CINEMATIC (9)
  // =========================================================================
  look(
    'teal',
    'Lam & Hổ phách Pro',
    'Điện ảnh',
    'Đối lập Teal & Orange chuẩn Hollywood nhờ hiệu chuẩn kênh xanh-đỏ.',
    '#7dbab1',
    { contrast: 14, temperature: 5, highlights: -18, shadows: 8, saturation: -6, clarity: 8 },
    {
      rgb: S,
      calibration: { redHue: 18, redSat: 10, blueHue: -34, blueSat: 18 },
      channels: {
        r: [[0, 0], [0.25, 0.21], [0.7, 0.75], [1, 1]],
        b: [[0, 0.04], [0.25, 0.29], [0.7, 0.67], [1, 0.96]],
      },
    },
  ),
  look(
    'wong_kar_wai',
    'Hồng Kông Cổ Điển 90s',
    'Điện ảnh',
    'Cảm hứng điện ảnh châu Á 90s: bóng xanh lục trầm, đèn vàng-đỏ rực kèm Halation.',
    '#5e8f75',
    { temperature: 8, tint: -18, contrast: 18, highlights: -22, shadows: 10, halation: 44, glow: 20, fade: 14, grain: 24, vignette: 18 },
    {
      rgb: PRINT,
      calibration: { redHue: 12, greenHue: 18, greenSat: 14, blueHue: -20 },
      wheels: {
        lift: { x: -0.18, y: 0.14, master: -0.02 },
        gain: { x: 0.16, y: 0.08, master: 0 },
      },
    },
  ),
  look(
    'blade_neon',
    'Neon Phố Đêm',
    'Điện ảnh',
    'Xanh lam sâu và sắc hồng tím neon tương phản mạnh cho phố đêm.',
    '#7b5ea7',
    { temperature: -16, tint: 16, contrast: 22, highlights: -16, shadows: 10, dehaze: 12, halation: 35, glow: 22, grain: 14 },
    {
      rgb: S_DEEP,
      calibration: { redHue: -14, blueHue: -22, blueSat: 22 },
      mixer: {
        magenta: { hue: -6, saturation: 26, luminance: 8 },
        aqua: { hue: 8, saturation: 24, luminance: 6 },
      },
    },
  ),
  look(
    'dune_sand',
    'Cát Vàng Sa Mạc',
    'Điện ảnh',
    'Tông cát vàng đất trầm, bầu trời khử bão hòa mang khí chất sử thi.',
    '#c49a6c',
    { temperature: 24, tint: -4, contrast: 14, highlights: -20, blacks: -8, dehaze: 10, saturation: -18, fade: 12, grain: 12 },
    {
      rgb: PRINT,
      calibration: { redHue: 16, greenHue: -16, blueHue: -24, blueSat: -18 },
      mixer: {
        blue: { hue: -18, saturation: -42, luminance: -8 },
        orange: { hue: 4, saturation: 10, luminance: -2 },
      },
    },
  ),
  look(
    'moody_nordic',
    'Moody Nordic Lạnh',
    'Điện ảnh',
    'Xám xanh Bắc Âu tối giản, giữ chiều sâu vùng tối đầy cảm xúc.',
    '#5e727d',
    { temperature: -14, contrast: 16, highlights: -24, shadows: -6, dehaze: 10, saturation: -26, clarity: 14, fade: 10, vignette: 18 },
    {
      rgb: S,
      wheels: { lift: { x: -0.14, y: -0.08, master: -0.03 } },
      mixer: {
        green: { hue: -16, saturation: -38, luminance: -14 },
        orange: { hue: -4, saturation: -16, luminance: 4 },
      },
    },
  ),
  look(
    'a24_indie',
    'Phim Độc Lập Indie',
    'Điện ảnh',
    'Bóng đổ xanh rêu nhẹ, vùng sáng ấm kem, đen mờ dịu kiểu phim độc lập.',
    '#8f9c88',
    { temperature: 6, tint: -6, contrast: 6, highlights: -22, shadows: 14, saturation: -14, fade: 18, halation: 18, grain: 18 },
    {
      rgb: M,
      wheels: {
        lift: { x: -0.1, y: 0.1, master: 0.02 },
        gain: { x: 0.1, y: 0.06, master: 0 },
      },
      calibration: { greenHue: -10, blueHue: -14 },
    },
  ),
  look(
    'kodak2383',
    'Bản In Chiếu Rạp 2383',
    'Điện ảnh',
    'Mô phỏng bản in phim chiếu rạp: đen chắc, đỏ đậm sang và vùng sáng tròn.',
    '#8c7a6b',
    { contrast: 20, highlights: -20, shadows: 6, blacks: -6, vibrance: 8, saturation: -8, halation: 16, grain: 14 },
    {
      rgb: PRINT,
      calibration: { redHue: 10, redSat: 8, greenHue: 8, blueHue: -22, blueSat: 10 },
      wheels: {
        lift: { x: -0.08, y: -0.06, master: -0.02 },
        gain: { x: 0.08, y: 0.04, master: 0 },
      },
    },
  ),
  look(
    'cinema',
    'Cinema Trầm',
    'Điện ảnh',
    'Xanh ngọc ở vùng tối, sắc ấm ở vùng sáng; tông điện ảnh tiết chế.',
    '#7faaa8',
    { highlights: -23, shadows: 9, saturation: -11, grain: 14 },
    {
      rgb: M,
      channels: {
        r: [[0, 0], [0.25, 0.22], [0.7, 0.73], [1, 1]],
        b: [[0, 0.035], [0.3, 0.32], [0.7, 0.68], [1, 0.95]],
      },
    },
  ),
  look(
    'dusk',
    'Chiều tím',
    'Điện ảnh',
    'Bóng đổ phớt tím, ánh sáng hoàng hôn ấm.',
    '#b69aa6',
    { temperature: 7, tint: 5, highlights: -20, saturation: -7, grain: 10 },
    {
      rgb: M,
      channels: { b: [[0, 0.035], [0.45, 0.47], [1, 0.96]] },
    },
  ),

  // =========================================================================
  // 5. CCD / RETRO / Y2K — MEITU TRENDY (6)
  // =========================================================================
  look(
    'ccd_flash',
    'CCD 2005 Flash',
    'CCD & Retro',
    'Chất ảnh máy ảnh số 2000s đánh flash: sáng gắt nhẹ, tông lạnh xanh dương đặc trưng.',
    '#9bb5cc',
    { exposure: 0.14, temperature: -12, tint: -4, contrast: 18, highlights: 12, shadows: -8, saturation: -6, glow: 22, grain: 18, vignette: 24 },
    {
      rgb: S,
      calibration: { blueHue: -14, blueSat: 16, redHue: 6 },
      mixer: {
        blue: { hue: -6, saturation: 14, luminance: 4 },
        orange: { hue: -4, saturation: -12, luminance: 10 },
      },
    },
  ),
  look(
    'digicam_cool',
    'Digicam Xanh Lạnh',
    'CCD & Retro',
    'Sắc xanh lơ hoài cổ, vùng sáng hơi nở mềm kiểu máy compact Nhật.',
    '#85a9b5',
    { temperature: -18, tint: -8, contrast: 6, highlights: -8, shadows: 14, saturation: -12, fade: 14, glow: 16, grain: 20 },
    {
      rgb: M,
      wheels: { lift: { x: -0.14, y: 0.04, master: 0.02 } },
    },
  ),
  look(
    'polaroid600',
    'Ảnh Lấy Liền 600 Phai',
    'CCD & Retro',
    'Màu ảnh lấy liền phai nhẹ, ám xanh-vàng ấm cổ điển và đen nâng cao.',
    '#c7bfa8',
    { temperature: 10, tint: -8, contrast: -12, highlights: -14, shadows: 18, saturation: -20, fade: 34, glow: 14, grain: 22, vignette: 16 },
    {
      rgb: M,
      channels: {
        g: [[0, 0.04], [0.5, 0.51], [1, 0.96]],
        b: [[0, 0.06], [0.5, 0.48], [1, 0.9]],
      },
    },
  ),
  look(
    'retro',
    'Retro 90',
    'CCD & Retro',
    'Màu bạc nhẹ và độ rực thấp, hạt phim rõ.',
    '#c7b499',
    { temperature: 6, contrast: -8, saturation: -17, fade: 14, grain: 25, vignette: 10 },
    { rgb: M },
  ),
  look(
    'vhs_lofi',
    'VHS Lo-Fi',
    'CCD & Retro',
    'Sắc băng từ cổ thập niên 80–90 với quầng sáng mềm và hạt rõ.',
    '#a38c9e',
    { temperature: 4, tint: 10, contrast: -6, highlights: -12, saturation: -14, fade: 26, glow: 24, halation: 24, grain: 32, vignette: 20 },
    {
      rgb: M,
      calibration: { redHue: -12, blueHue: 14 },
    },
  ),
  look(
    'disposable',
    'Máy Phim Dùng 1 Lần',
    'CCD & Retro',
    'Tông xanh lá-vàng mộc mạc, độ nét mềm và tối góc đặc trưng máy nhựa.',
    '#a7b396',
    { temperature: 8, tint: -10, contrast: 10, highlights: -10, shadows: 10, saturation: -8, fade: 16, grain: 28, vignette: 26 },
    {
      rgb: PRINT,
      calibration: { greenHue: 10, blueHue: -14 },
    },
  ),

  // =========================================================================
  // 6. PHONG CẢNH & THIÊN NHIÊN — LUMINAR STYLE (7)
  // =========================================================================
  look(
    'golden_hour',
    'Bình Minh Vàng',
    'Phong cảnh',
    'Ánh nắng vàng rực ấm áp kèm hiệu ứng Orton Glow mơ màng.',
    '#e3b268',
    { temperature: 22, contrast: 12, highlights: -24, shadows: 18, dehaze: 10, vibrance: 18, clarity: 10, glow: 26 },
    {
      rgb: S,
      calibration: { redHue: 10, blueHue: -14 },
      mixer: {
        yellow: { hue: -8, saturation: 14, luminance: 6 },
        orange: { hue: -4, saturation: 12, luminance: 4 },
      },
    },
  ),
  look(
    'forest',
    'Rừng dịu',
    'Phong cảnh',
    'Xanh rêu trầm, nâu ấm, sắc trời dịu sâu lắng.',
    '#8d9b7b',
    { temperature: 5, highlights: -18, dehaze: 8, saturation: -10, clarity: 8 },
    {
      rgb: M,
      mixer: {
        green: { hue: -20, saturation: -15, luminance: -12 },
        yellow: { hue: -10, saturation: -9, luminance: -2 },
      },
    },
  ),
  look(
    'coastal',
    'Biển sáng',
    'Phong cảnh',
    'Sắc biển trong ngọc, vùng sáng thoáng và màu trời rõ nét.',
    '#87b7cc',
    { highlights: -14, shadows: 12, dehaze: 10, vibrance: 16, clarity: 8 },
    {
      mixer: {
        blue: { hue: -10, saturation: 9, luminance: 6 },
        aqua: { hue: 0, saturation: 12, luminance: 6 },
      },
    },
  ),
  look(
    'mystical_mist',
    'Sương Mù Núi (Orton)',
    'Phong cảnh',
    'Hiệu ứng sương mờ Orton nghệ thuật: bóng sâu, vùng sáng tỏa dịu huyền ảo.',
    '#9bb0b8',
    { temperature: -6, contrast: 14, highlights: -18, shadows: 8, dehaze: -10, saturation: -12, clarity: 10, glow: 42 },
    {
      rgb: S,
      wheels: { lift: { x: -0.1, y: -0.04, master: -0.02 } },
    },
  ),
  look(
    'sunset_fire',
    'Hoàng Hôn Rực Lửa',
    'Phong cảnh',
    'Đẩy sắc cam đỏ và tím mây hoàng hôn kịch tính nhưng không cháy sáng.',
    '#d97855',
    { temperature: 20, tint: 10, contrast: 16, highlights: -32, shadows: 14, dehaze: 14, vibrance: 22, clarity: 12 },
    {
      rgb: S,
      calibration: { redHue: -6, redSat: 16, blueHue: -14 },
      mixer: {
        orange: { hue: -8, saturation: 18, luminance: -4 },
        purple: { hue: 8, saturation: 16, luminance: -4 },
      },
    },
  ),
  look(
    'autumn_maple',
    'Mùa Thu Lá Đỏ',
    'Phong cảnh',
    'Chuyển lá xanh vàng sang sắc cam đồng và đỏ phong ấm áp.',
    '#c76b42',
    { temperature: 16, contrast: 12, highlights: -18, shadows: 10, saturation: -4, clarity: 10 },
    {
      rgb: S,
      calibration: { redHue: 10, greenHue: -28 },
      mixer: {
        yellow: { hue: -28, saturation: 16, luminance: -4 },
        green: { hue: -35, saturation: -24, luminance: -10 },
        orange: { hue: -6, saturation: 18, luminance: 2 },
      },
    },
  ),
  look(
    'dramatic_sky',
    'Trời Xanh Mây Nổi',
    'Phong cảnh',
    'Khử sương mù và tăng độ nổi khối mạnh mẽ cho mây và núi non.',
    '#5c8eb8',
    { contrast: 16, highlights: -30, shadows: 16, dehaze: 26, vibrance: 18, clarity: 22, sharpness: 18 },
    {
      rgb: S,
      mixer: {
        blue: { hue: -6, saturation: 14, luminance: -14 },
        aqua: { hue: -4, saturation: 8, luminance: -6 },
      },
    },
  ),

  // =========================================================================
  // 7. ĐƯỜNG PHỐ & KIẾN TRÚC — STREET / ARCHITECTURE (6)
  // =========================================================================
  look(
    'street',
    'Phố tương phản',
    'Đường phố',
    'Tông trung tính đậm, tăng chiều sâu và độ nét sắc sảo.',
    '#8b9d99',
    { contrast: 22, highlights: -17, blacks: -6, saturation: -8, clarity: 16, sharpness: 18 },
    { rgb: S },
  ),
  look(
    'tokyo_rain',
    'Tokyo Đêm Mưa',
    'Đường phố',
    'Mặt đường ướt xanh lam sâu, biển hiệu đỏ cam nổi bật với quầng sáng.',
    '#4c6e82',
    { temperature: -18, contrast: 18, highlights: -14, shadows: 10, dehaze: 12, clarity: 14, halation: 34, glow: 14 },
    {
      rgb: S_DEEP,
      calibration: { redHue: 8, blueHue: -20, blueSat: 16 },
      mixer: {
        red: { hue: 4, saturation: 20, luminance: 4 },
        blue: { hue: -10, saturation: 14, luminance: -8 },
      },
    },
  ),
  look(
    'paris_classic',
    'Paris Cổ Điển',
    'Đường phố',
    'Tông kem đá vôi thanh lịch, xanh dịu và tương phản mượt.',
    '#cfc5b4',
    { temperature: 8, contrast: 6, highlights: -20, shadows: 14, saturation: -18, fade: 8, clarity: 6 },
    {
      rgb: M,
      mixer: {
        blue: { hue: -12, saturation: -24, luminance: -4 },
        green: { hue: -14, saturation: -26, luminance: -6 },
        yellow: { hue: -6, saturation: -10, luminance: 4 },
      },
    },
  ),
  look(
    'urban_concrete',
    'Bê Tông Tối Giản',
    'Đường phố',
    'Giảm bão hòa tối đa, giữ lại sắc cam-đồng nhẹ cho kiến trúc hiện đại.',
    '#8d9194',
    { temperature: -6, contrast: 20, highlights: -20, blacks: -8, saturation: -42, clarity: 22, sharpness: 20 },
    {
      rgb: S,
      mixer: {
        orange: { hue: 0, saturation: 16, luminance: 4 },
        green: { hue: 0, saturation: -45, luminance: -8 },
        blue: { hue: 0, saturation: -30, luminance: -6 },
      },
    },
  ),
  look(
    'arch_highkey',
    'Kiến Trúc Trắng Sáng',
    'Đường phố',
    'Sáng sạch, bóng đổ thoáng và đường nét thẳng tắp cho nội thất/kiến trúc.',
    '#dfe3e3',
    { exposure: 0.25, contrast: 6, highlights: -12, shadows: 26, whites: 12, saturation: -14, clarity: 12, sharpness: 16 },
    { rgb: AIRY },
  ),
  look(
    'cyber_street',
    'Cyberpunk Phố Đêm',
    'Đường phố',
    'Tím magenta và xanh cyan rực rỡ mang phong cách tương lai.',
    '#b5579f',
    { temperature: -14, tint: 22, contrast: 22, highlights: -12, dehaze: 14, vibrance: 24, halation: 28, glow: 20 },
    {
      rgb: S_DEEP,
      calibration: { redHue: -18, greenHue: 18, blueHue: -26, blueSat: 24 },
    },
  ),

  // =========================================================================
  // 8. ẨM THỰC & CAFÉ — FOOD & LIFESTYLE (5)
  // =========================================================================
  look(
    'cafe_warm',
    'Café Sáng Ấm',
    'Ẩm thực',
    'Nâu cà phê sâu, ánh nắng gỗ ấm áp và sắc kem mịn mắt.',
    '#b88c63',
    { temperature: 16, contrast: 10, highlights: -16, shadows: 14, vibrance: 8, saturation: -6, fade: 8, clarity: 8 },
    {
      rgb: M,
      mixer: {
        orange: { hue: -4, saturation: 8, luminance: 4 },
        yellow: { hue: -8, saturation: -6, luminance: 4 },
        blue: { hue: -10, saturation: -24, luminance: -6 },
      },
    },
  ),
  look(
    'pastry_pastel',
    'Bánh Ngọt Pastel',
    'Ẩm thực',
    'Tươi sáng, ngọt ngào, giữ màu kem trắng tinh và trái cây bắt mắt.',
    '#ebd1c5',
    { exposure: 0.18, temperature: 6, tint: 4, contrast: -6, highlights: -14, shadows: 20, vibrance: 14, glow: 12 },
    {
      rgb: AIRY,
      mixer: {
        red: { hue: 4, saturation: 12, luminance: 6 },
        yellow: { hue: -4, saturation: -8, luminance: 8 },
      },
    },
  ),
  look(
    'fine_dining',
    'Fine Dining Tối Sang',
    'Ẩm thực',
    'Nền tối sang trọng, làm nổi bật độ bóng và kết cấu món ăn.',
    '#6b5a4d',
    { exposure: -0.15, temperature: 10, contrast: 20, highlights: -12, shadows: -12, blacks: -10, clarity: 18, sharpness: 18, vignette: 26 },
    {
      rgb: S_DEEP,
      mixer: {
        orange: { hue: -4, saturation: 12, luminance: 4 },
        red: { hue: 0, saturation: 10, luminance: -4 },
      },
    },
  ),
  look(
    'matcha_fresh',
    'Matcha Tươi',
    'Ẩm thực',
    'Tôn sắc xanh lá mướt mắt của đồ uống, rau quả và bàn ăn sáng.',
    '#8db37a',
    { exposure: 0.1, temperature: 2, contrast: 8, highlights: -14, shadows: 14, vibrance: 16, clarity: 10, sharpness: 12 },
    {
      mixer: {
        green: { hue: 4, saturation: 16, luminance: 4 },
        yellow: { hue: 6, saturation: 8, luminance: 4 },
      },
    },
  ),
  look(
    'food_natural',
    'Bàn Ăn Tự Nhiên',
    'Ẩm thực',
    'Màu đồ ăn chân thực, sắc nét từng thớ thực phẩm mà không bị gắt.',
    '#c9a27b',
    { temperature: 6, contrast: 8, highlights: -16, shadows: 12, vibrance: 12, texture: 14, clarity: 8, sharpness: 14 },
  ),

  // =========================================================================
  // 9. TIỆC CƯỚI & SỰ KIỆN — WEDDING & EVENT (5)
  // =========================================================================
  look(
    'wedding_airy',
    'Cưới Trong Trẻo',
    'Tiệc cưới',
    'Váy trắng tinh khôi, da sáng mịn, nền xanh dịu kiểu phóng sự cưới cao cấp.',
    '#e8e4dc',
    { exposure: 0.18, temperature: 4, contrast: -6, highlights: -24, shadows: 24, saturation: -8, texture: -8, glow: 14 },
    {
      rgb: AIRY,
      mixer: {
        orange: { hue: -2, saturation: -8, luminance: 12 },
        green: { hue: -12, saturation: -26, luminance: 6 },
        yellow: { hue: -10, saturation: -18, luminance: 6 },
      },
    },
  ),
  look(
    'wedding_film',
    'Film Cưới Cổ Điển',
    'Tiệc cưới',
    'Tông phim cưới cổ điển vượt thời gian, ấm dịu và giữ chi tiết váy ren.',
    '#d9cbb8',
    { exposure: 0.1, temperature: 8, contrast: 4, highlights: -26, shadows: 18, saturation: -10, fade: 10, grain: 10 },
    {
      rgb: M,
      calibration: { redHue: 6, greenHue: 8, blueHue: -10 },
      mixer: {
        green: { hue: -8, saturation: -22, luminance: 4 },
        orange: { hue: -2, saturation: -8, luminance: 8 },
      },
    },
  ),
  look(
    'wedding_candle',
    'Ánh Nến Tiệc Tối',
    'Tiệc cưới',
    'Cân bằng ánh đèn tiệc vàng ấm, giữ da đẹp và giảm cảm giác gắt.',
    '#c79a71',
    { temperature: -6, tint: 4, contrast: 10, highlights: -22, shadows: 16, saturation: -8, glow: 18, denoise: 12 },
    {
      rgb: PRINT,
      mixer: {
        yellow: { hue: -8, saturation: -16, luminance: 4 },
        orange: { hue: -4, saturation: -10, luminance: 6 },
      },
    },
  ),
  look(
    'event_doc',
    'Phóng Sự Chân Thực',
    'Tiệc cưới',
    'Màu sắc chính xác, tương phản vững, phù hợp sự kiện hội nghị và tiệc.',
    '#a3b3b5',
    { contrast: 10, highlights: -18, shadows: 14, vibrance: 8, clarity: 10, sharpness: 14 },
  ),
  look(
    'wedding_pastel',
    'Pastel Lãng Mạn',
    'Tiệc cưới',
    'Ánh hồng phấn nhẹ nhàng, mềm mại cho ảnh pre-wedding ngoại cảnh.',
    '#e3c8cc',
    { exposure: 0.16, temperature: 5, tint: 8, contrast: -10, highlights: -20, shadows: 22, saturation: -12, fade: 12, glow: 22 },
    {
      rgb: AIRY,
      mixer: {
        green: { hue: -14, saturation: -28, luminance: 8 },
        orange: { hue: -4, saturation: -10, luminance: 12 },
      },
    },
  ),

  // =========================================================================
  // 10. ĐEN TRẮNG NGHỆ THUẬT — MONOCHROME (5)
  // =========================================================================
  look(
    'noir',
    'Noir M',
    'Đen trắng',
    'Đen trắng tương phản sâu, cảm hứng ảnh tài liệu châu Âu.',
    '#a0a0a0',
    { saturation: -100, contrast: 24, highlights: -18, shadows: 8, clarity: 14, sharpness: 22, grain: 12 },
    { rgb: S },
  ),
  look(
    'silver',
    'Silver Mềm',
    'Đen trắng',
    'Sắc bạc dịu, giữ chuyển sắc trên da và vùng sáng.',
    '#c2c2be',
    { saturation: -100, contrast: -5, highlights: -12, shadows: 12, fade: 8, grain: 12 },
    { rgb: M },
  ),
  look(
    'trix400',
    'Hạt Đậm Đường Phố 400',
    'Đen trắng',
    'Phim đen trắng đường phố kinh điển: đen sâu, tương phản mạnh và hạt rõ.',
    '#7d7d7d',
    { saturation: -100, contrast: 32, highlights: -12, blacks: -14, clarity: 20, sharpness: 18, grain: 32, vignette: 16 },
    { rgb: S_DEEP },
  ),
  look(
    'acros',
    'Đen Trắng Mịn Sâu',
    'Đen trắng',
    'Chuyển sắc trung gian mượt mà, độ nét cao, phù hợp chân dung và kiến trúc.',
    '#94989c',
    { saturation: -100, contrast: 18, highlights: -20, shadows: 10, clarity: 14, sharpness: 20, grain: 6 },
    { rgb: PRINT },
  ),
  look(
    'selenium',
    'Selenium Cổ Điển',
    'Đen trắng',
    'Ảnh rửa buồng tối ánh nâu-tím lạnh sang trọng, cảm giác trưng bày bảo tàng.',
    '#9e948f',
    { saturation: -88, temperature: 10, tint: 6, contrast: 16, highlights: -16, shadows: 8, fade: 12, grain: 14 },
    {
      rgb: PRINT,
      wheels: {
        lift: { x: 0.06, y: -0.06, master: 0 },
        gain: { x: 0.08, y: 0.04, master: 0 },
      },
    },
  ),

  // =========================================================================
  // 11. THƯƠNG MẠI & SẢN PHẨM — COMMERCIAL / PRODUCT (5)
  // =========================================================================
  look(
    'product_white',
    'Sản Phẩm Trắng Sạch',
    'Sản phẩm',
    'Nền trắng sáng sạch, màu sản phẩm chuẩn xác, nét căng cho bán hàng online.',
    '#e3e6e8',
    { exposure: 0.14, contrast: 10, highlights: -10, shadows: 16, whites: 14, vibrance: 10, texture: 10, clarity: 10, sharpness: 22 },
  ),
  look(
    'tech_modern',
    'Công Nghệ Hiện Đại',
    'Sản phẩm',
    'Tông xanh thép lạnh, nổi khối mạnh cho thiết bị điện tử và đồng hồ.',
    '#6a8194',
    { temperature: -10, contrast: 20, highlights: -14, blacks: -10, dehaze: 12, saturation: -10, clarity: 22, sharpness: 24 },
    { rgb: S },
  ),
  look(
    'fashion_lookbook',
    'Lookbook Thời Trang',
    'Sản phẩm',
    'Màu nền trung tính dịu, tôn chất liệu vải và giữ da mẫu chuẩn.',
    '#b5aba0',
    { temperature: 4, contrast: 10, highlights: -18, shadows: 12, saturation: -12, texture: 8, clarity: 8 },
    {
      rgb: PRINT,
      mixer: {
        green: { hue: -12, saturation: -28, luminance: -6 },
        orange: { hue: -2, saturation: -6, luminance: 6 },
      },
    },
  ),
  look(
    'cosmetic_lux',
    'Mỹ Phẩm Sang Trọng',
    'Sản phẩm',
    'Ánh sáng mềm mượt kèm chút glow tinh tế cho chai lọ thủy tinh và nước hoa.',
    '#d9c3b8',
    { exposure: 0.1, temperature: 6, contrast: 8, highlights: -16, shadows: 14, vibrance: 6, glow: 16, sharpness: 16 },
    { rgb: AIRY },
  ),
  look(
    'auto_metal',
    'Xe Cộ Kim Loại',
    'Sản phẩm',
    'Tương phản cao, nổi phản chiếu thân xe và khử mù mạnh mẽ.',
    '#667078',
    { temperature: -6, contrast: 24, highlights: -22, shadows: 10, blacks: -10, dehaze: 18, saturation: -8, clarity: 26, sharpness: 22, vignette: 16 },
    {
      rgb: S_DEEP,
      calibration: { blueHue: -14, redSat: 10 },
    },
  ),

  // =========================================================================
  // 12. ÁO DÀI & TẾT TRUYỀN THỐNG (8)
  // =========================================================================
  look(
    'aodai_pure',
    'Áo Dài Trắng Tinh Khôi',
    'Áo Dài & Tết',
    'Vải lụa trắng sáng sạch không ám vàng, da hồng hào mịn màng, nền dịu.',
    '#eceae6',
    { exposure: 0.18, temperature: -2, tint: 4, contrast: -6, highlights: -20, shadows: 22, saturation: -8, texture: -12, glow: 16 },
    {
      rgb: AIRY,
      mixer: {
        orange: { hue: -3, saturation: -8, luminance: 12 },
        yellow: { hue: -6, saturation: -24, luminance: 10 },
        green: { hue: -10, saturation: -20, luminance: 4 },
      },
    },
  ),
  look(
    'tet_crimson',
    'Đỏ Son May Mắn',
    'Áo Dài & Tết',
    'Tôn sắc đỏ son rực rỡ của áo dài Tết, đèn lồng và hoa mai mà không bệt da.',
    '#c74642',
    { temperature: 10, contrast: 12, highlights: -18, shadows: 14, vibrance: 14, clarity: 8 },
    {
      rgb: PRINT,
      calibration: { redHue: 4, redSat: 14, blueHue: -10 },
      mixer: {
        red: { hue: -4, saturation: 18, luminance: -2 },
        orange: { hue: -2, saturation: -6, luminance: 8 },
        yellow: { hue: -6, saturation: 12, luminance: 4 },
      },
    },
  ),
  look(
    'hoian_sunset',
    'Nắng Chiều Hội An',
    'Áo Dài & Tết',
    'Tường vàng rêu phong, nắng mật ngọt cổ kính đầy chất thơ Việt Nam.',
    '#d9a95b',
    { temperature: 18, tint: -2, contrast: 8, highlights: -20, shadows: 14, saturation: -6, fade: 12, glow: 18, grain: 12 },
    {
      rgb: M,
      calibration: { redHue: 10, greenHue: -12, blueHue: -14 },
      mixer: {
        yellow: { hue: -10, saturation: 12, luminance: 2 },
        green: { hue: -18, saturation: -22, luminance: -8 },
      },
    },
  ),
  look(
    'spring_blossom',
    'Hoa Đào Hồng Phấn',
    'Áo Dài & Tết',
    'Sắc hồng đào mềm mại, sáng trong lãng mạn cho ảnh chụp vườn hoa xuân.',
    '#e6b8c4',
    { exposure: 0.16, temperature: 2, tint: 10, contrast: -8, highlights: -16, shadows: 20, saturation: -6, glow: 20 },
    {
      rgb: AIRY,
      mixer: {
        red: { hue: 8, saturation: 10, luminance: 8 },
        magenta: { hue: -6, saturation: 12, luminance: 8 },
        green: { hue: -12, saturation: -24, luminance: 6 },
      },
    },
  ),
  look(
    'imperial_gold',
    'Lụa Vàng Hoàng Cung',
    'Áo Dài & Tết',
    'Tông vàng đồng quyền quý, bóng sâu trầm mặc cho kiến trúc cổ & cung đình.',
    '#b89254',
    { temperature: 14, contrast: 16, highlights: -22, shadows: 8, blacks: -6, saturation: -12, clarity: 10, fade: 8, vignette: 16 },
    {
      rgb: PRINT,
      wheels: { lift: { x: 0.05, y: 0.04, master: -0.02 } },
      mixer: {
        yellow: { hue: -12, saturation: 10, luminance: -6 },
        blue: { hue: -10, saturation: -28, luminance: -8 },
      },
    },
  ),
  look(
    'old_quarter_spring',
    'Sắc Xuân Phố Cổ',
    'Áo Dài & Tết',
    'Chất phim hoài niệm nhẹ, giữ sắc xanh rêu mái ngói và da tươi tắn.',
    '#9eb09b',
    { temperature: 6, tint: -4, contrast: 6, highlights: -18, shadows: 14, saturation: -10, fade: 14, grain: 14 },
    {
      rgb: M,
      mixer: {
        green: { hue: -10, saturation: -14, luminance: -4 },
        orange: { hue: -2, saturation: -6, luminance: 8 },
      },
    },
  ),
  look(
    'ceramic_deep',
    'Gốm Cổ Trầm',
    'Áo Dài & Tết',
    'Nâu đất, xanh lam gốm sứ và ánh sáng dịu tạo chiều sâu nghệ thuật.',
    '#697d8c',
    { temperature: -4, contrast: 14, highlights: -22, shadows: 6, saturation: -20, fade: 12, clarity: 12 },
    {
      rgb: PRINT,
      calibration: { blueHue: -14, redHue: 8 },
      mixer: { blue: { hue: -6, saturation: 8, luminance: -10 } },
    },
  ),
  look(
    'tet_market',
    'Chợ Tết Rực Rỡ',
    'Áo Dài & Tết',
    'Màu sắc sống động, rộn ràng lễ hội nhưng vẫn kiểm soát vùng sáng tốt.',
    '#d97b48',
    { temperature: 8, contrast: 14, highlights: -22, shadows: 14, dehaze: 8, vibrance: 20, clarity: 10, sharpness: 14 },
    { rgb: S },
  ),

  // =========================================================================
  // 13. KỶ YẾU & HỌC ĐƯỜNG (7)
  // =========================================================================
  look(
    'yearbook_morning',
    'Kỷ Yếu Nắng Sớm',
    'Kỷ yếu',
    'Ánh nắng sớm trong trẻo, da sáng đều và đồng phục sạch tinh khôi.',
    '#d9e3d5',
    { exposure: 0.16, temperature: 6, contrast: -4, highlights: -18, shadows: 20, vibrance: 10, glow: 14 },
    {
      rgb: AIRY,
      mixer: {
        orange: { hue: -2, saturation: -6, luminance: 12 },
        green: { hue: 8, saturation: -10, luminance: 8 },
      },
    },
  ),
  look(
    'campus_youth',
    'Sân Trường Thanh Xuân',
    'Kỷ yếu',
    'Tông xanh dương tươi mát kiểu phim học đường châu Á, tràn đầy năng lượng.',
    '#8cbcd9',
    { exposure: 0.14, temperature: -6, contrast: 4, highlights: -20, shadows: 18, vibrance: 14, clarity: 6 },
    {
      rgb: AIRY,
      calibration: { blueHue: -10, greenHue: 10 },
      mixer: {
        blue: { hue: -8, saturation: 14, luminance: 6 },
        orange: { hue: -2, saturation: -8, luminance: 10 },
      },
    },
  ),
  look(
    'highschool_film',
    'Phim Ký Ức Cấp 3',
    'Kỷ yếu',
    'Màu phim ấm dịu pha chút đen mờ hoài niệm những ngày cuối cấp.',
    '#ccb89b',
    { temperature: 10, contrast: -4, highlights: -18, shadows: 16, saturation: -12, fade: 16, grain: 16 },
    {
      rgb: M,
      calibration: { redHue: 8, blueHue: -10 },
    },
  ),
  look(
    'campus_aodai',
    'Áo Dài Sân Trường',
    'Kỷ yếu',
    'Chống cháy sáng tà áo dài trắng dưới nắng trưa, giữ màu lá phượng đỏ rực.',
    '#d9b6b0',
    { exposure: 0.1, temperature: 2, highlights: -28, shadows: 20, vibrance: 10, texture: -8 },
    {
      rgb: AIRY,
      mixer: {
        red: { hue: -2, saturation: 14, luminance: 0 },
        orange: { hue: -2, saturation: -8, luminance: 10 },
      },
    },
  ),
  look(
    'rooftop_sunset',
    'Hoàng Hôn Sân Thượng',
    'Kỷ yếu',
    'Ánh cam tím chiều tà rực rỡ kèm quầng sáng nhẹ cho ảnh tập thể cuối ngày.',
    '#d99573',
    { temperature: 18, tint: 6, contrast: 10, highlights: -22, shadows: 14, glow: 24, halation: 14 },
    { rgb: PRINT },
  ),
  look(
    'yearbook_y2k',
    'Kỷ Yếu Retro 2000s',
    'Kỷ yếu',
    'Chất ảnh máy số cổ điển đầu 2000s, sắc xanh lạnh cá tính cho ảnh nhóm.',
    '#8ba3b8',
    { temperature: -12, tint: -4, contrast: 12, highlights: -10, saturation: -8, fade: 12, glow: 14, grain: 20 },
    { rgb: S },
  ),
  look(
    'summer_clear',
    'Trong Veo Mùa Hè',
    'Kỷ yếu',
    'Trời xanh mây trắng trong vắt, sắc độ tươi sáng rạng rỡ ngoài trời.',
    '#7cc4de',
    { exposure: 0.1, contrast: 8, highlights: -18, shadows: 16, dehaze: 8, vibrance: 18, clarity: 8 },
    {
      mixer: {
        blue: { hue: -6, saturation: 12, luminance: 4 },
        aqua: { hue: -4, saturation: 14, luminance: 6 },
      },
    },
  ),

  // =========================================================================
  // 14. NỘI THẤT & BẤT ĐỘNG SẢN (6)
  // =========================================================================
  look(
    'interior_nordic',
    'Căn Hộ Bắc Âu Sáng',
    'Nội thất',
    'Tường trắng sạch không ám màu, mở tối góc phòng, nét thẳng kiến trúc.',
    '#e3e6e8',
    { exposure: 0.22, temperature: -4, contrast: 8, highlights: -18, shadows: 28, whites: 10, saturation: -12, clarity: 14, sharpness: 18 },
    {
      rgb: AIRY,
      mixer: { yellow: { hue: 0, saturation: -26, luminance: 8 } },
    },
  ),
  look(
    'villa_warm',
    'Biệt Thự Ấm Sang',
    'Nội thất',
    'Tôn vân gỗ tự nhiên và ánh đèn vàng ấm áp, tương phản sang trọng.',
    '#c7a887',
    { temperature: 10, contrast: 14, highlights: -22, shadows: 18, dehaze: 6, clarity: 14, sharpness: 16 },
    {
      rgb: S,
      mixer: { orange: { hue: -4, saturation: 8, luminance: 2 } },
    },
  ),
  look(
    'hotel_5star',
    'Khách Sạn 5 Sao',
    'Nội thất',
    'Cân bằng hoàn hảo giữa đèn trong phòng và cảnh cửa sổ ngoài trời.',
    '#b5bcc2',
    { exposure: 0.12, contrast: 12, highlights: -32, shadows: 26, dehaze: 8, vibrance: 10, clarity: 16, sharpness: 20 },
    { rgb: PRINT },
  ),
  look(
    'wood_minimal',
    'Nội Thất Gỗ Tối Giản',
    'Nội thất',
    'Sắc gỗ mộc trung tính, giảm bão hòa màu thừa tạo không gian tinh tế.',
    '#baa893',
    { temperature: 4, contrast: 6, highlights: -16, shadows: 16, saturation: -18, clarity: 10 },
    {
      rgb: M,
      mixer: {
        blue: { hue: 0, saturation: -24, luminance: 0 },
        green: { hue: -10, saturation: -24, luminance: -4 },
      },
    },
  ),
  look(
    'arch_night_glow',
    'Kiến Trúc Đêm Đèn Vàng',
    'Nội thất',
    'Nổi bật ánh đèn nội thất vàng ấm trên nền trời xanh thẫm hoàng hôn.',
    '#526c8c',
    { temperature: -8, contrast: 18, highlights: -20, shadows: 14, dehaze: 12, clarity: 16, glow: 14, sharpness: 18 },
    {
      rgb: S,
      calibration: { blueHue: -14, redHue: 8 },
    },
  ),
  look(
    'resort_green',
    'Không Gian Xanh Resort',
    'Nội thất',
    'Tôn màu hồ bơi xanh ngọc và cây nhiệt đới tươi mát cho ảnh nghỉ dưỡng.',
    '#6eb3a6',
    { exposure: 0.08, contrast: 10, highlights: -20, shadows: 18, dehaze: 8, vibrance: 18, clarity: 10 },
    {
      mixer: {
        aqua: { hue: -4, saturation: 18, luminance: 6 },
        green: { hue: -6, saturation: 10, luminance: -4 },
      },
    },
  ),

  // =========================================================================
  // 15. MỞ RỘNG CAO CẤP (10)
  // =========================================================================
  look(
    'wedding_warm_film',
    'Phóng Sự Cưới Phim Ấm',
    'Tiệc cưới',
    'Tông phim cưới ấm nhẹ, giữ chi tiết váy trắng và cảm xúc chân thực.',
    '#d9c3a9',
    { exposure: 0.1, temperature: 10, contrast: 6, highlights: -24, shadows: 18, saturation: -8, fade: 8, grain: 10 },
    { rgb: M, calibration: { redHue: 6, blueHue: -8 } },
  ),
  look(
    'morning_dew_skin',
    'Da Hồng Sương Mai',
    'Chân dung',
    'Mịn da nhẹ, ánh hồng tinh khôi và độ sáng trong vắt cho chân dung cận mặt.',
    '#ebd0cf',
    { exposure: 0.18, temperature: 2, tint: 7, contrast: -8, highlights: -16, shadows: 20, skinSmooth: 26, skinBrighten: 14, glow: 16 },
    { rgb: AIRY },
  ),
  look(
    'window_light_portrait',
    'Chân Dung Ánh Cửa Sổ',
    'Chân dung',
    'Bóng sâu nghệ thuật kết hợp ánh sáng mềm bên cửa sổ chuẩn studio.',
    '#9c8e86',
    { contrast: 16, highlights: -18, shadows: 6, saturation: -14, dodgeBurn: 24, fade: 8, vignette: 18 },
    { rgb: PRINT },
  ),
  look(
    'rainy_blue_cinema',
    'Điện Ảnh Đêm Mưa Xanh',
    'Điện ảnh',
    'Tông xanh lam trầm lạnh của phim trinh thám đêm mưa, độ sâu tương phản cao.',
    '#435c73',
    { temperature: -20, tint: -4, contrast: 20, highlights: -18, blacks: -8, dehaze: 12, saturation: -16, halation: 20, vignette: 20 },
    { rgb: S_DEEP, calibration: { blueHue: -16, blueSat: 14 } },
  ),
  look(
    'violet_ocean_sunset',
    'Hoàng Hôn Biển Tím',
    'Phong cảnh',
    'Chuyển sắc tím hồng phản chiếu trên mặt biển chiều tà đầy mộng mơ.',
    '#9c78a6',
    { temperature: 8, tint: 18, contrast: 14, highlights: -24, shadows: 14, vibrance: 18, glow: 18 },
    { rgb: S, mixer: { purple: { hue: 4, saturation: 20, luminance: 4 } } },
  ),
  look(
    'nordic_mist_forest',
    'Rừng Sương Bắc Âu',
    'Phong cảnh',
    'Xanh thông sẫm lạnh hòa sương mờ thanh tịnh cho ảnh rừng núi.',
    '#5c736b',
    { temperature: -10, contrast: 12, highlights: -20, dehaze: -6, saturation: -24, clarity: 12, glow: 18, fade: 10 },
    { rgb: M, mixer: { green: { hue: -18, saturation: -30, luminance: -14 } } },
  ),
  look(
    'bw_portrait_fine',
    'Đen Trắng Chân Dung',
    'Đen trắng',
    'Làm sáng sắc cam/đỏ trước khi chuyển đen trắng giúp da mặt rạng rỡ mượt mà.',
    '#b5b5b5',
    { saturation: -100, contrast: 16, highlights: -16, shadows: 14, skinSmooth: 20, dodgeBurn: 20, grain: 10 },
    { rgb: PRINT, mixer: { orange: { hue: 0, saturation: 0, luminance: 18 } } },
  ),
  look(
    'jewelry_sparkle',
    'Sản Phẩm Trang Sức',
    'Sản phẩm',
    'Tăng độ sắc nét kim loại & độ lấp lánh đá quý với nền sạch tương phản.',
    '#c9cfd6',
    { temperature: -4, contrast: 22, highlights: -10, whites: 16, blacks: -12, dehaze: 10, texture: 18, clarity: 20, sharpness: 28 },
    { rgb: S },
  ),
  look(
    'night_coffee_moody',
    'Cà Phê Đêm Trầm',
    'Ẩm thực',
    'Ánh đèn quán tối ấm áp, nâu espresso đậm và tối góc tập trung vào ly nước.',
    '#785946',
    { exposure: -0.1, temperature: 16, contrast: 18, highlights: -16, shadows: -6, saturation: -10, fade: 10, glow: 14, vignette: 24 },
    { rgb: PRINT },
  ),
  look(
    'tropical_travel',
    'Du Lịch Nhiệt Đới',
    'Phong cảnh',
    'Xanh ngọc đại dương, cát vàng ấm và lá dừa tươi căng tràn sức sống.',
    '#5ab8ad',
    { temperature: 6, contrast: 12, highlights: -20, shadows: 14, dehaze: 10, vibrance: 22, clarity: 10 },
    {
      rgb: S,
      calibration: { blueHue: -16, greenHue: -6 },
      mixer: { aqua: { hue: -6, saturation: 20, luminance: 6 } },
    },
  ),
  ...LOOKS_PRO,
  ...LOOKS_LANDSCAPE_PRO,
  ...LOOKS_FILM_ART,
  ...LOOKS_DRIVE_PACK,
]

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
      // Compose look curve delta on top of user's base curve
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
  return { adjustments: a, grade: g }
}
