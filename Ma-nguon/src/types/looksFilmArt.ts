import { DEFAULT_ADJUSTMENTS, type Adjustments } from './adjustments'
import { defaultGrade, WHEEL_KEYS, type Curve, type Wheels } from './grade'
import { normaliseMixer, type Mixer } from './mixer'
import { normaliseCalibration, type Calibration } from './calibration'
import type { Look } from './looks'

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

function filmLook(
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

const INSTANT_CURVE = [[0, 0.05], [0.22, 0.2], [0.5, 0.52], [0.8, 0.83], [1, 0.96]]
const SHOWA_CURVE = [[0, 0.03], [0.24, 0.27], [0.54, 0.59], [0.82, 0.87], [1, 0.99]]
const FILM35_CURVE = [[0, 0.025], [0.2, 0.16], [0.5, 0.5], [0.8, 0.85], [1, 0.97]]
const FEST_CURVE = [[0, 0], [0.2, 0.14], [0.5, 0.51], [0.82, 0.88], [1, 1]]

/**
 * 64 Film, Instant Photo, Showa Japan, Hong Kong Night & Festival presets (v3.7.0).
 * Brings ICTC Studio Pro total curated library to 304 trademark-safe presets.
 */
export const LOOKS_FILM_ART: Look[] = [
  // =========================================================================
  // 1. PHIM LẤY LIỀN & HOÀI NIỆM (16 — Instant / Polaroid Aesthetic)
  // =========================================================================
  filmLook('inst_600_classic', 'Lấy Liền 600 Cổ Điển', 'Phim Lấy Liền', 'Màu ảnh lấy liền kinh điển: đen mờ xanh lục nhẹ, sáng kem ấm & viền tối dịu.', '#9ab3a8',
    { temperature: 8, tint: -5, contrast: 8, highlights: -20, shadows: 14, colorDensity: 20, filmPrint: 36, fade: 22, grain: 22, vignette: 18 },
    { rgb: INSTANT_CURVE, wheels: { lift: { x: -0.05, y: 0.04 }, gain: { x: 0.04, y: 0.02 } } }),
  filmLook('inst_sx70_warm', 'Lấy Liền SX-70 Ấm', 'Phim Lấy Liền', 'Tông vàng hổ phách mơ màng, tương phản êm và nét hoài cổ thập niên 70.', '#cfa676',
    { temperature: 16, tint: 2, contrast: 4, highlights: -24, shadows: 18, colorDensity: 22, filmPrint: 40, fade: 20, glow: 14, grain: 24 },
    { rgb: INSTANT_CURVE }),
  filmLook('inst_old_street', 'Lấy Liền Phố Cũ', 'Phim Lấy Liền', 'Bóng đổ ngả xanh cổ vịt nhẹ, tường vàng nắng chiều ấm và hạt phim mịn.', '#b59469',
    { temperature: 12, contrast: 10, highlights: -20, shadows: 12, saturation: -12, colorDensity: 28, filmPrint: 42, fade: 16, grain: 20, vignette: 16 },
    { rgb: INSTANT_CURVE, wheels: { lift: { x: -0.05, y: 0.02 } } }),
  filmLook('inst_milk_cream', 'Lấy Liền Kem Sữa', 'Phim Lấy Liền', 'Sáng dịu màu kem bơ, da sáng mịn trong trẻo rất hợp chụp chân dung & đồ uống.', '#ede1cf',
    { exposure: 0.16, temperature: 6, contrast: -6, highlights: -26, shadows: 24, saturation: -10, colorDensity: -8, fade: 14, glow: 16, grain: 12 },
    { rgb: SHOWA_CURVE }),
  filmLook('inst_jade_tint', 'Lấy Liền Xanh Ngọc', 'Phim Lấy Liền', 'Ánh xanh ngọc dịu mát đặc trưng giấy ảnh lấy liền ngoài trời nắng.', '#7fbab2',
    { temperature: -6, tint: -6, contrast: 6, highlights: -20, shadows: 18, colorDensity: 18, fade: 18, grain: 16 },
    { rgb: INSTANT_CURVE, mixer: { aqua: { hue: -4, saturation: 18, luminance: 6 } } }),
  filmLook('inst_morning_sun', 'Lấy Liền Nắng Sớm', 'Phim Lấy Liền', 'Nắng ban mai trong veo với lớp glow nhẹ quanh tóc và vùng sáng êm.', '#ebd4ad',
    { exposure: 0.14, temperature: 10, contrast: 2, highlights: -24, shadows: 22, glow: 22, halation: 12, fade: 12, grain: 14 },
    { rgb: INSTANT_CURVE }),
  filmLook('inst_night_flash', 'Lấy Liền Flash Đêm', 'Phim Lấy Liền', 'Hiệu ứng đèn flash trực diện ban đêm: chủ thể sáng rõ, nền trầm sâu & quầng sáng.', '#5b667a',
    { exposure: 0.08, contrast: 18, highlights: -16, shadows: -6, colorDensity: 30, filmPrint: 44, halation: 24, grain: 26, vignette: 26 },
    { rgb: FILM35_CURVE }),
  filmLook('inst_sakura_pink', 'Lấy Liền Hồng Phấn', 'Phim Lấy Liền', 'Phủ nhẹ sắc hồng phấn ngọt ngào ở vùng sáng, da trắng hồng lãng mạn.', '#e6bfc9',
    { exposure: 0.14, tint: 10, contrast: -4, highlights: -22, shadows: 22, skinRosy: 22, fade: 16, glow: 18, grain: 14 },
    { rgb: SHOWA_CURVE }),
  filmLook('inst_autumn_leaf', 'Lấy Liền Mùa Thu', 'Phim Lấy Liền', 'Lá vàng cam trầm ấm, xanh lá chuyển nâu rêu dịu đậm chất ảnh kỷ niệm thu.', '#c9824f',
    { temperature: 14, contrast: 10, highlights: -22, shadows: 14, colorDensity: 28, filmPrint: 38, fade: 16, grain: 20 },
    { rgb: INSTANT_CURVE, mixer: { green: { hue: -28, saturation: -26, luminance: -6 } } }),
  filmLook('inst_summer_coast', 'Lấy Liền Biển Hè', 'Phim Lấy Liền', 'Trời biển xanh tươi pha nét mờ cổ điển, da nắng khỏe khoắn đầy tự do.', '#5eb4c9',
    { exposure: 0.1, temperature: 2, contrast: 8, highlights: -22, shadows: 18, vibrance: 16, fade: 14, grain: 16 },
    { rgb: INSTANT_CURVE, mixer: { blue: { hue: -6, saturation: 18, luminance: 4 } } }),
  filmLook('inst_cafe_morning', 'Lấy Liền Cà Phê Sáng', 'Phim Lấy Liền', 'Gỗ nâu ấm, ánh sáng cửa sổ mềm mịn và sắc kem dịu cho ảnh quán cà phê.', '#b89474',
    { temperature: 10, contrast: 6, highlights: -20, shadows: 18, saturation: -12, colorDensity: 20, fade: 16, grain: 16 },
    { rgb: INSTANT_CURVE }),
  filmLook('inst_misty_dream', 'Lấy Liền Sương Mờ', 'Phim Lấy Liền', 'Sương mỏng nhẹ bay bổng, đen nâng êm cho ảnh ngoại cảnh lãng mạn.', '#b8c4c9',
    { exposure: 0.12, contrast: -6, highlights: -22, shadows: 22, dehaze: -8, glow: 24, fade: 22, grain: 16 },
    { rgb: INSTANT_CURVE }),
  filmLook('inst_silver_mono', 'Lấy Liền Bạc Đen Trắng', 'Phim Lấy Liền', 'Đơn sắc giấy ảnh lấy liền: đen mờ mềm, chuyển xám hoài niệm & hạt bạc nhẹ.', '#82858a',
    { contrast: 14, highlights: -18, shadows: 14, saturation: -100, filmPrint: 38, fade: 20, grain: 26, vignette: 16 },
    { rgb: INSTANT_CURVE }),
  filmLook('inst_wedding_day', 'Lấy Liền Tiệc Cưới', 'Phim Lấy Liền', 'Váy cưới kem sáng trong, da sứ hồng tự nhiên và cảm giác album ảnh kỷ niệm.', '#ebdcdc',
    { exposure: 0.16, tint: 4, contrast: 2, highlights: -26, shadows: 22, skinRosy: 18, skinUniformity: 26, fade: 12, glow: 16, grain: 10 },
    { rgb: SHOWA_CURVE }),
  filmLook('inst_memory_1998', 'Lấy Liền Kỷ Niệm 1998', 'Phim Lấy Liền', 'Màu ảnh gia đình cuối thập niên 90: ấm nhẹ, hơi ngả vàng lục và đầy cảm xúc.', '#c4a87e',
    { temperature: 14, tint: -3, contrast: 6, highlights: -20, shadows: 16, colorDensity: 20, fade: 22, halation: 14, grain: 26 },
    { rgb: INSTANT_CURVE }),
  filmLook('inst_xmas_glow', 'Lấy Liền Giáng Sinh', 'Phim Lấy Liền', 'Ánh đèn cây thông vàng cam tỏa sáng mềm, sắc đỏ trầm ấm áp đêm đông.', '#bd5948',
    { temperature: 10, contrast: 12, highlights: -20, shadows: 14, colorDensity: 30, filmPrint: 36, glow: 22, halation: 20, fade: 14, grain: 18 },
    { rgb: INSTANT_CURVE }),

  // =========================================================================
  // 2. PHIM NHẬT SHOWA & TRONG TRẺO Á ĐÔNG (16)
  // =========================================================================
  filmLook('showa_summer_88', 'Showa Mùa Hè 1988', 'Phim Nhật Showa', 'Trời xanh trong vắt, mây trắng bồng bềnh và ánh nắng hè rực rỡ kiểu điện ảnh Nhật.', '#8ccbe8',
    { exposure: 0.18, temperature: -6, tint: 2, contrast: 2, highlights: -24, shadows: 24, vibrance: 14, colorDensity: -6, glow: 12, grain: 10 },
    { rgb: SHOWA_CURVE, mixer: { blue: { hue: -8, saturation: 20, luminance: 12 }, green: { hue: 10, saturation: -4, luminance: 8 } } }),
  filmLook('showa_station', 'Showa Sân Ga Chiều', 'Phim Nhật Showa', 'Ánh chiều tà nhẹ nhàng trên sân ga, bóng đổ xanh lam dịu & vàng nắng thanh thoát.', '#d6b99c',
    { exposure: 0.12, temperature: 6, contrast: 4, highlights: -24, shadows: 22, colorDensity: 12, filmPrint: 26, fade: 10, glow: 14, grain: 12 },
    { rgb: SHOWA_CURVE, wheels: { lift: { x: -0.04, y: -0.02 }, gain: { x: 0.04, y: 0.02 } } }),
  filmLook('showa_kamakura', 'Showa Biển Kamakura', 'Phim Nhật Showa', 'Xanh biển thanh xuân mát rượi, ánh nắng lấp lánh mặt nước và da sáng trong.', '#7ec8db',
    { exposure: 0.18, temperature: -8, contrast: 4, highlights: -24, shadows: 24, dehaze: 6, vibrance: 16, glow: 12 },
    { rgb: SHOWA_CURVE, mixer: { aqua: { hue: -6, saturation: 22, luminance: 10 }, blue: { hue: -6, saturation: 18, luminance: 10 } } }),
  filmLook('showa_curtain_sun', 'Showa Nắng Qua Rèm', 'Phim Nhật Showa', 'Ánh nắng xuyên rèm cửa trắng sáng mịn, độ tương phản thấp đầy chất thơ.', '#f0e9df',
    { exposure: 0.22, temperature: 2, contrast: -8, highlights: -28, shadows: 28, saturation: -10, glow: 22, fade: 10, grain: 8 },
    { rgb: SHOWA_CURVE }),
  filmLook('showa_sakura_wind', 'Showa Gió Hoa Anh Đào', 'Phim Nhật Showa', 'Sắc hoa hồng phấn trong veo, bầu trời xanh nhạt và làn da trắng hồng thanh khiết.', '#f2cad8',
    { exposure: 0.2, tint: 8, contrast: -4, highlights: -24, shadows: 24, skinRosy: 22, glow: 18 },
    { rgb: SHOWA_CURVE, mixer: { magenta: { hue: -6, saturation: 18, luminance: 12 } } }),
  filmLook('showa_kyoto_lane', 'Showa Phố Cổ Kyoto', 'Phim Nhật Showa', 'Gỗ trầm kiến trúc cổ hòa ánh sáng dịu thanh lịch, giảm chói màu hiện đại.', '#9c8c78',
    { exposure: 0.08, temperature: 4, contrast: 8, highlights: -22, shadows: 18, saturation: -12, colorDensity: 20, filmPrint: 32, fade: 10, grain: 12 },
    { rgb: FILM35_CURVE }),
  filmLook('showa_blue_sky', 'Showa Trời Xanh Mây Trắng', 'Phim Nhật Showa', 'Tăng độ trong bầu trời xanh Nhật Bản, làm sáng gương mặt và giữ mây trắng tinh.', '#9ad0f0',
    { exposure: 0.16, temperature: -6, contrast: 4, highlights: -26, shadows: 24, whites: 8, vibrance: 14 },
    { rgb: SHOWA_CURVE, mixer: { blue: { hue: -6, saturation: 22, luminance: 12 }, orange: { hue: -2, saturation: -8, luminance: 14 } } }),
  filmLook('showa_rain_afternoon', 'Showa Mưa Rào Chiều', 'Phim Nhật Showa', 'Xanh lam trầm dịu mát ngày mưa, tán lá ướt mượt mà và cảm giác bình yên.', '#6d94a8',
    { exposure: 0.08, temperature: -10, contrast: 6, highlights: -20, shadows: 22, colorDensity: 16, fade: 12, glow: 12 },
    { rgb: SHOWA_CURVE }),
  filmLook('showa_wood_cafe', 'Showa Cà Phê Gỗ', 'Phim Nhật Showa', 'Ánh đèn vàng dịu trong tiệm cà phê Nhật, màu gỗ trầm êm và không ám gắt.', '#b59272',
    { exposure: 0.1, temperature: 8, contrast: 4, highlights: -22, shadows: 20, saturation: -10, colorDensity: 18, fade: 12, grain: 12 },
    { rgb: SHOWA_CURVE }),
  filmLook('showa_pro400h', 'Showa Phim 400H Êm', 'Phim Nhật Showa', 'Tái hiện chất màu sáng thoáng, xanh ngọc dịu nhẹ và sắc da trắng sứ thanh thoát.', '#b8dcd8',
    { exposure: 0.18, temperature: -4, tint: -2, contrast: -2, highlights: -26, shadows: 26, colorDensity: -8, filmPrint: 24, skinUniformity: 26, fade: 8, grain: 10 },
    { rgb: SHOWA_CURVE, mixer: { green: { hue: 14, saturation: -10, luminance: 8 }, aqua: { hue: -4, saturation: 14, luminance: 8 } } }),
  filmLook('showa_window_muse', 'Showa Nàng Thơ Cửa Sổ', 'Phim Nhật Showa', 'Da sứ trong trẻo bên khung cửa sáng, bóng đổ mở thoáng không bị xám.', '#e8e0e4',
    { exposure: 0.2, temperature: -3, tint: 4, contrast: -4, highlights: -24, shadows: 26, skinSmooth: 28, skinRosy: 20, glow: 16 },
    { rgb: SHOWA_CURVE }),
  filmLook('showa_green_meadow', 'Showa Đồng Cỏ Gió', 'Phim Nhật Showa', 'Cỏ xanh mát nhẹ kiểu anime mùa hè, ánh nắng trong trẻo và da sáng tự nhiên.', '#96cf9a',
    { exposure: 0.16, temperature: -4, contrast: 2, highlights: -22, shadows: 24, vibrance: 14, glow: 12 },
    { rgb: SHOWA_CURVE, mixer: { green: { hue: 10, saturation: 6, luminance: 10 }, yellow: { hue: 8, saturation: -14, luminance: 8 } } }),
  filmLook('showa_river_sunset', 'Showa Hoàng Hôn Đê Sông', 'Phim Nhật Showa', 'Nắng chiều cam hồng dịu ngọt không gắt, ánh sáng lan tỏa giàu hoài niệm thanh xuân.', '#ebb394',
    { exposure: 0.14, temperature: 12, tint: 6, contrast: 2, highlights: -26, shadows: 22, glow: 22, halation: 14, fade: 8 },
    { rgb: SHOWA_CURVE }),
  filmLook('showa_hokkaido_snow', 'Showa Tuyết Trắng Hokkaido', 'Phim Nhật Showa', 'Tuyết trắng xanh trong veo, gương mặt ửng hồng nổi bật giữa mùa đông Nhật Bản.', '#d2e6f5',
    { exposure: 0.2, temperature: -10, tint: 3, contrast: 2, highlights: -22, shadows: 24, whites: 10, skinRosy: 22, glow: 12 },
    { rgb: SHOWA_CURVE }),
  filmLook('showa_lantern_night', 'Showa Đêm Đèn Lồng', 'Phim Nhật Showa', 'Ánh đèn lồng ấm áp trên nền phố đêm xanh lam dịu, hạt phim mịn sạch nhiễu.', '#4c6582',
    { temperature: -8, contrast: 12, highlights: -20, shadows: 16, colorDensity: 24, filmPrint: 36, halation: 22, denoise: 16, grain: 14 },
    { rgb: FILM35_CURVE }),
  filmLook('showa_mag_bw', 'Showa Đen Trắng Tạp Chí', 'Phim Nhật Showa', 'Đen trắng sáng trong kiểu tạp chí ảnh Nhật: xám mịn, đen dịu & hạt mảnh tinh tế.', '#989ca1',
    { exposure: 0.1, contrast: 10, highlights: -20, shadows: 22, saturation: -100, fade: 14, grain: 14 },
    { rgb: SHOWA_CURVE }),

  // =========================================================================
  // 3. PHIM NHỰA 35MM KINH ĐIỂN & LỌT SÁNG (16)
  // =========================================================================
  filmLook('f35_neg_160', 'Âm Bản 160 Chân Dung', 'Phim Nhựa 35mm', 'Độ tương phản êm, chuyển sắc da mịn màng chuẩn phim âm bản ISO 160.', '#e3c3ad',
    { exposure: 0.14, temperature: 4, tint: 3, contrast: 2, highlights: -26, shadows: 22, colorDensity: 14, filmPrint: 34, skinUniformity: 26, fade: 8, grain: 10 },
    { rgb: FILM35_CURVE }),
  filmLook('f35_neg_400', 'Âm Bản 400 Da Sứ', 'Phim Nhựa 35mm', 'Đa dụng cho cả nắng gắt lẫn bóng râm: da sáng hồng tự nhiên, xanh lá dịu êm.', '#dfb9a4',
    { exposure: 0.14, temperature: 6, tint: 4, contrast: 6, highlights: -24, shadows: 20, colorDensity: 20, filmPrint: 38, skinRosy: 16, fade: 10, grain: 16 },
    { rgb: FILM35_CURVE, mixer: { green: { hue: -14, saturation: -16, luminance: 2 } } }),
  filmLook('f35_neg_800', 'Âm Bản 800 Hoàng Hôn', 'Phim Nhựa 35mm', 'Đẩy ấm ánh nắng chiều, hạt phim rõ hơn và độ sâu màu giàu cảm xúc.', '#d99a66',
    { temperature: 12, tint: 4, contrast: 10, highlights: -24, shadows: 16, colorDensity: 28, filmPrint: 44, halation: 18, grain: 24 },
    { rgb: FILM35_CURVE }),
  filmLook('f35_slide_100', 'Dương Bản 100 Rực Sâu', 'Phim Nhựa 35mm', 'Màu sắc rực sâu đậm chất phim dương bản: đỏ-cam-xanh cô đặc & sắc nét.', '#c96244',
    { contrast: 18, highlights: -20, shadows: 0, vibrance: 18, colorDensity: 44, filmPrint: 48, clarity: 10, grain: 10 },
    { rgb: FEST_CURVE }),
  filmLook('f35_street_gold', 'Phim Đường Phố 200 Vàng', 'Phim Nhựa 35mm', 'Tông nắng vàng ấm áp rất Việt Nam cho ảnh đường phố, xe máy và đời thường.', '#d4a35d',
    { temperature: 14, contrast: 10, highlights: -20, shadows: 14, colorDensity: 26, filmPrint: 40, fade: 10, grain: 18 },
    { rgb: FILM35_CURVE }),
  filmLook('f35_coast_400', 'Phim Bờ Biển 400 Xanh', 'Phim Nhựa 35mm', 'Biển xanh trầm điện ảnh, cát vàng kem dịu và ánh sáng mặt trời êm ái.', '#529db5',
    { temperature: 2, contrast: 10, highlights: -24, shadows: 18, colorDensity: 24, filmPrint: 36, fade: 8, grain: 14 },
    { rgb: FILM35_CURVE, mixer: { blue: { hue: -8, saturation: 16, luminance: -6 } } }),
  filmLook('f35_forest_200', 'Phim Rừng Thông 200 Lục', 'Phim Nhựa 35mm', 'Tăng chiều sâu sắc xanh lục trầm của rừng cây, giữ nắng vàng ấm len qua tán lá.', '#4a7354',
    { temperature: 4, tint: -4, contrast: 12, highlights: -22, shadows: 14, colorDensity: 32, filmPrint: 42, grain: 16 },
    { rgb: FILM35_CURVE, mixer: { green: { hue: 12, saturation: 6, luminance: -12 } } }),
  filmLook('f35_night_800t', 'Phim Đêm 800T Quầng Đỏ', 'Phim Nhựa 35mm', 'Cân bằng tungsten xanh lạnh cho phố đêm cùng viền đỏ cam halation quanh bóng đèn.', '#3c7496',
    { temperature: -18, tint: 4, contrast: 14, highlights: -20, shadows: 14, colorDensity: 32, filmPrint: 50, halation: 46, glow: 16, grain: 26 },
    { rgb: FILM35_CURVE }),
  filmLook('f35_night_500t', 'Phim Đêm 500T Đèn Phố', 'Phim Nhựa 35mm', 'Màu phim điện ảnh ban đêm mượt mà, giữ chi tiết tối sạch & ánh đèn vàng dịu.', '#4b6b80',
    { temperature: -12, contrast: 12, highlights: -22, shadows: 18, colorDensity: 28, filmPrint: 48, halation: 28, denoise: 16, grain: 18 },
    { rgb: FILM35_CURVE }),
  filmLook('f35_silver_400', 'Phim Bạc 400 Hạt Mịn', 'Phim Nhựa 35mm', 'Đen trắng phóng sự kinh điển: hạt phim tự nhiên, trung gian giàu chi tiết.', '#73767a',
    { contrast: 18, highlights: -18, shadows: 12, saturation: -100, filmPrint: 44, grain: 24, clarity: 10 },
    { rgb: FILM35_CURVE }),
  filmLook('f35_silver_3200', 'Phim Bạc 3200 Kịch Tính', 'Phim Nhựa 35mm', 'Tương phản mạnh và hạt bạc dày kiểu phim nhạy sáng cao chụp đêm/sân khấu.', '#54575c',
    { contrast: 26, highlights: -14, shadows: 8, blacks: -10, saturation: -100, filmPrint: 52, grain: 42, clarity: 14 },
    { rgb: FEST_CURVE }),
  filmLook('f35_leak_warm', 'Phim Lọt Sáng Cam Ấm', 'Phim Nhựa 35mm', 'Vàng cam nắng tràn đầy cảm xúc kèm quầng halation ấm như cuộn phim lọt sáng.', '#e38d4f',
    { temperature: 18, tint: 6, contrast: 6, highlights: -22, shadows: 18, glow: 24, halation: 36, fade: 14, grain: 20 },
    { rgb: INSTANT_CURVE }),
  filmLook('f35_leak_rose', 'Phim Lọt Sáng Hồng Mơ', 'Phim Nhựa 35mm', 'Lớp ánh sáng hồng đào lãng mạn, đen mờ dịu cho ảnh cặp đôi & nàng thơ.', '#e0a2b4',
    { exposure: 0.12, tint: 12, contrast: 0, highlights: -22, shadows: 22, glow: 28, halation: 24, fade: 16, grain: 16 },
    { rgb: SHOWA_CURVE }),
  filmLook('f35_doc_classic', 'Phim Phóng Sự Cổ Điển', 'Phim Nhựa 35mm', 'Giảm bão hòa màu rực, tôn độ sâu vùng tối & đường nét chân thực chuẩn ảnh tư liệu.', '#7a827e',
    { contrast: 14, highlights: -18, shadows: 8, saturation: -22, colorDensity: 30, filmPrint: 44, clarity: 12, grain: 18 },
    { rgb: FILM35_CURVE }),
  filmLook('f35_2383_sun', 'Phim Điện Ảnh 2383 Nắng', 'Phim Nhựa 35mm', 'Bản in 2383 rực ấm nắng chiều: vùng sáng vàng kem, bóng đổ xanh sâu điện ảnh.', '#c48f54',
    { temperature: 10, contrast: 16, highlights: -24, shadows: 6, colorDensity: 36, filmPrint: 78, halation: 16, grain: 14 },
    { rgb: FEST_CURVE }),
  filmLook('f35_fairytale', 'Phim Cổ Tích Mơ Màng', 'Phim Nhựa 35mm', 'Ánh sáng Orton glow dịu ngọt hòa sắc xanh-vàng cổ tích đầy chất điện ảnh.', '#9eb8a8',
    { exposure: 0.12, temperature: 4, contrast: 4, highlights: -24, shadows: 20, colorDensity: 18, filmPrint: 32, glow: 30, fade: 10, grain: 12 },
    { rgb: FILM35_CURVE }),

  // =========================================================================
  // 4. LỄ HỘI, GIÁNG SINH, TẾT, CÀ PHÊ & ĐÊM NEON (16)
  // =========================================================================
  filmLook('fest_xmas_gold', 'Giáng Sinh Đèn Vàng Ấm', 'Lễ Hội & Đời Thường', 'Đèn cây thông vàng óng lấp lánh, không khí ấm cúng và làn da hồng hào rạng rỡ.', '#d99648',
    { temperature: 14, tint: 4, contrast: 12, highlights: -22, shadows: 18, colorDensity: 28, filmPrint: 34, glow: 24, halation: 22, skinRosy: 16 },
    { rgb: FEST_CURVE }),
  filmLook('fest_xmas_snow', 'Giáng Sinh Tuyết Lạnh', 'Lễ Hội & Đời Thường', 'Nền xanh băng tuyết mùa đông trong trẻo, tôn nổi sắc đỏ khăn choàng & áo len.', '#76a4cc',
    { exposure: 0.1, temperature: -12, contrast: 12, highlights: -22, shadows: 20, colorDensity: 24, glow: 14 },
    { rgb: SHOWA_CURVE, mixer: { red: { hue: 0, saturation: 22, luminance: -2 }, blue: { hue: -4, saturation: 18, luminance: 4 } } }),
  filmLook('fest_xmas_velvet', 'Giáng Sinh Đỏ Nhung', 'Lễ Hội & Đời Thường', 'Sắc đỏ rượu vang và xanh thông trầm sang trọng cho bộ ảnh Noel studio.', '#992d38',
    { temperature: 6, contrast: 16, highlights: -22, shadows: 10, colorDensity: 40, filmPrint: 44, vignette: 18 },
    { rgb: FEST_CURVE, mixer: { red: { hue: -4, saturation: 24, luminance: -10 }, green: { hue: 14, saturation: 8, luminance: -14 } } }),
  filmLook('fest_tet_crimson', 'Tết Cổ Truyền Son Đỏ', 'Lễ Hội & Đời Thường', 'Sắc đỏ son áo dài, hoa mai vàng rực và làn da sáng hồng tươi tắn đón xuân.', '#cc3b3b',
    { exposure: 0.1, temperature: 8, tint: 4, contrast: 12, highlights: -24, shadows: 20, colorDensity: 30, skinRosy: 18, skinUniformity: 26 },
    { rgb: FEST_CURVE, mixer: { red: { hue: 2, saturation: 22, luminance: -4 }, yellow: { hue: -4, saturation: 20, luminance: 6 } } }),
  filmLook('fest_tet_spring', 'Tết Nắng Xuân Trong', 'Lễ Hội & Đời Thường', 'Trong trẻo rạng rỡ ngày đầu năm, hoa đào hồng tươi và bầu trời sáng sạch.', '#f0b6c6',
    { exposure: 0.18, temperature: -2, tint: 6, contrast: 2, highlights: -24, shadows: 24, vibrance: 16, skinRosy: 20, glow: 14 },
    { rgb: SHOWA_CURVE }),
  filmLook('fest_cafe_wood', 'Cà Phê Mộc Nâu Trầm', 'Lễ Hội & Đời Thường', 'Gỗ nâu ấm sâu sang trọng, giảm chói xanh lá thừa cho góc sống ảo quán cà phê.', '#8f694b',
    { temperature: 12, contrast: 12, highlights: -20, shadows: 14, saturation: -14, colorDensity: 28, filmPrint: 38, fade: 10 },
    { rgb: FILM35_CURVE, mixer: { green: { hue: -26, saturation: -38, luminance: -8 } } }),
  filmLook('fest_cafe_bright', 'Cà Phê Sáng Trong Trẻo', 'Lễ Hội & Đời Thường', 'Tường trắng sáng tinh, bàn gỗ kem dịu & làn da mịn màng chuẩn quán cà phê Hàn.', '#e8dfd5',
    { exposure: 0.18, temperature: 0, tint: 3, contrast: -2, highlights: -24, shadows: 24, skinSmooth: 26, skinRosy: 16, glow: 12 },
    { rgb: SHOWA_CURVE }),
  filmLook('fest_cafe_cozy', 'Cà Phê Tối Ấm Cúng', 'Lễ Hội & Đời Thường', 'Ánh đèn vàng mờ ảo buổi tối, khử nhiễu mịn và giữ không khí lãng mạn.', '#ad7e52',
    { temperature: 12, contrast: 10, highlights: -22, shadows: 16, colorDensity: 24, denoise: 20, glow: 20, halation: 16 },
    { rgb: FILM35_CURVE }),
  filmLook('fest_hk_green', 'Hồng Kông Đêm Xanh Lục', 'Lễ Hội & Đời Thường', 'Tông điện ảnh Vương Gia Vệ: bóng đổ xanh lục neon quyến rũ & ánh đèn vàng cam.', '#3e7d6c',
    { temperature: -6, tint: -12, contrast: 16, highlights: -20, shadows: 14, colorDensity: 36, filmPrint: 54, halation: 34, glow: 16, grain: 22 },
    { rgb: FILM35_CURVE, wheels: { lift: { x: -0.06, y: 0.08 }, gain: { x: 0.05, y: 0.02 } } }),
  filmLook('fest_hk_neon_red', 'Hồng Kông Đèn Neon Đỏ', 'Lễ Hội & Đời Thường', 'Biển hiệu đỏ hồng rực rỡ trên nền đêm xanh thẫm, độ tương phản điện ảnh mạnh.', '#b8395d',
    { temperature: -10, tint: 12, contrast: 18, highlights: -22, shadows: 10, colorDensity: 38, filmPrint: 48, halation: 38, grain: 20 },
    { rgb: FEST_CURVE }),
  filmLook('fest_rain_sparkle', 'Đêm Phố Mưa Lấp Lánh', 'Lễ Hội & Đời Thường', 'Ánh đèn phản chiếu mặt đường mưa sắc nét, nền xanh đêm sạch & chiều sâu lớn.', '#3a5c7a',
    { temperature: -12, contrast: 16, highlights: -20, shadows: 14, colorDensity: 32, clarity: 14, halation: 24, denoise: 18 },
    { rgb: FEST_CURVE }),
  filmLook('fest_wine_party', 'Tiệc Đêm Rượu Vang', 'Lễ Hội & Đời Thường', 'Sang trọng cho tiệc tối, dạ hội: sắc vàng ấm tinh tế, da đẹp và giảm nhiễu ISO cao.', '#9c5b52',
    { temperature: 8, tint: 4, contrast: 14, highlights: -22, shadows: 16, colorDensity: 28, skinUniformity: 28, denoise: 20, glow: 14 },
    { rgb: FILM35_CURVE }),
  filmLook('fest_amber_bar', 'Quán Bar Hổ Phách', 'Lễ Hội & Đời Thường', 'Ánh đèn hổ phách trầm sâu đầy nghệ thuật cho ảnh cocktail, âm nhạc & chân dung đêm.', '#b57336',
    { temperature: 16, contrast: 16, highlights: -24, shadows: 10, colorDensity: 36, filmPrint: 48, halation: 24, vignette: 20 },
    { rgb: FILM35_CURVE }),
  filmLook('fest_dalat_winter', 'Mùa Đông Đà Lạt Lạnh', 'Lễ Hội & Đời Thường', 'Không khí se lạnh cao nguyên, sương mờ nhẹ và màu áo len trầm ấm nổi bật.', '#68828f',
    { temperature: -8, contrast: 10, highlights: -22, shadows: 18, colorDensity: 24, filmPrint: 36, fade: 12, glow: 14 },
    { rgb: FILM35_CURVE }),
  filmLook('fest_midautumn', 'Trung Thu Đèn Lồng', 'Lễ Hội & Đời Thường', 'Rực rỡ sắc cam đỏ đèn lồng đêm trăng, da bé & gia đình sáng ấm tự nhiên.', '#e38436',
    { temperature: 14, contrast: 14, highlights: -22, shadows: 18, colorDensity: 32, glow: 20, halation: 24, denoise: 16 },
    { rgb: FEST_CURVE }),
  filmLook('fest_fireworks_night', 'Lễ Hội Pháo Hoa Đêm', 'Lễ Hội & Đời Thường', 'Nền trời đen sâu sạch, tia pháo hoa rực sáng sắc nét & màu sắc tách bạch.', '#3c4a82',
    { temperature: -6, contrast: 22, highlights: -16, shadows: 8, blacks: -12, colorDensity: 36, vibrance: 22, clarity: 14, sharpness: 18 },
    { rgb: FEST_CURVE }),
]
