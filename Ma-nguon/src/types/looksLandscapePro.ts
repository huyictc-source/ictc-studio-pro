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

function masterLook(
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

const S_EPIC = [[0, 0], [0.2, 0.14], [0.5, 0.51], [0.8, 0.87], [1, 1]]
const S_PRO = [[0, 0], [0.18, 0.12], [0.5, 0.5], [0.82, 0.88], [1, 1]]
const AIRY_LAND = [[0, 0.025], [0.25, 0.27], [0.55, 0.58], [0.82, 0.86], [1, 0.985]]
const FILM_RICH = [[0, 0.03], [0.22, 0.17], [0.5, 0.51], [0.8, 0.84], [1, 0.97]]

/**
 * 40 Master Landscape & Commercial Pro presets (v3.3.0).
 * Brings ICTC Studio Pro total library to 240 independent presets.
 */
export const LOOKS_LANDSCAPE_PRO: Look[] = [
  // =========================================================================
  // 1. PHONG CẢNH ĐẲNG CẤP (20)
  // =========================================================================
  masterLook('land_sapa_dawn', 'Bình Minh Sapa Mù Sương', 'Phong cảnh', 'Nắng sớm xuyên mây trên dãy núi Tây Bắc, xanh sương dịu và tiền cảnh nổi khối rõ.', '#7da3b8',
    { exposure: 0.1, temperature: 4, contrast: 12, highlights: -30, shadows: 24, dehaze: 10, colorDensity: 22, glow: 16, sharpness: 16 },
    { rgb: AIRY_LAND, mixer: { blue: { hue: -6, saturation: 18, luminance: -4 }, green: { hue: 8, saturation: -6, luminance: -4 } } }),
  masterLook('land_halong_sunset', 'Hoàng Hôn Vịnh Hạ Long', 'Phong cảnh', 'Mặt nước ánh vàng cam rực rỡ, dãy núi đá vôi tím sẫm đầy chiều sâu điện ảnh.', '#d9844e',
    { temperature: 16, tint: 8, contrast: 16, highlights: -34, shadows: 18, dehaze: 14, colorDensity: 34, filmPrint: 36, clarity: 12 },
    { rgb: S_EPIC, mixer: { orange: { hue: -6, saturation: 22, luminance: 4 }, blue: { hue: 6, saturation: 16, luminance: -12 } } }),
  masterLook('land_haivan_pass', 'Đèo Hải Vân Xanh Thẳm', 'Phong cảnh', 'Biển xanh lam cô đặc ôm sườn núi xanh mướt, mây trắng nổi khối sắc nét.', '#2b7bb9',
    { contrast: 16, highlights: -28, shadows: 18, dehaze: 18, vibrance: 20, colorDensity: 26, clarity: 14, sharpness: 18 },
    { rgb: S_EPIC, mixer: { blue: { hue: -6, saturation: 24, luminance: -10 }, green: { hue: 6, saturation: 10, luminance: -6 } } }),
  masterLook('land_autumn_maple', 'Rừng Thu Lá Đỏ Rực', 'Phong cảnh', 'Đẩy sắc đỏ cam lá phong sâu sang trọng, dìm xanh thừa và giữ thân cây trầm ấm.', '#c94c2e',
    { temperature: 12, contrast: 16, highlights: -24, shadows: 14, colorDensity: 40, filmPrint: 38, clarity: 12, sharpness: 14 },
    { rgb: S_EPIC, mixer: { red: { hue: 4, saturation: 24, luminance: -6 }, orange: { hue: -6, saturation: 22, luminance: 2 }, yellow: { hue: -20, saturation: 16, luminance: 0 } } }),
  masterLook('land_condao_sea', 'Biển Xanh Côn Đảo', 'Phong cảnh', 'Nước biển xanh ngọc trong suốt nhìn thấy đáy, cát sáng sạch và trời xanh tinh khiết.', '#27b0bd',
    { exposure: 0.1, contrast: 12, highlights: -26, shadows: 20, dehaze: 14, vibrance: 22, colorDensity: 20, sharpness: 16 },
    { rgb: AIRY_LAND, mixer: { aqua: { hue: -6, saturation: 30, luminance: 10 }, blue: { hue: -8, saturation: 20, luminance: -4 } } }),
  masterLook('land_hagiang_karst', 'Cao Nguyên Đá Hùng Vĩ', 'Phong cảnh', 'Vách đá tai mèo sắc nét, tương phản mạnh mẽ và bầu trời sâu đậm chất địa lý.', '#667378',
    { contrast: 22, highlights: -28, shadows: 18, blacks: -8, dehaze: 20, colorDensity: 28, clarity: 22, texture: 14, sharpness: 20 },
    { rgb: S_PRO }),
  masterLook('land_nhoque_jade', 'Sông Nho Quế Ngọc Bích', 'Phong cảnh', 'Dòng sông xanh ngọc bích nổi bật giữa hẻm vực đá xám và nắng sớm trong veo.', '#2a8f82',
    { contrast: 16, highlights: -26, shadows: 18, dehaze: 16, colorDensity: 32, clarity: 14, sharpness: 18 },
    { rgb: S_EPIC, mixer: { aqua: { hue: -4, saturation: 28, luminance: 4 }, green: { hue: 14, saturation: 12, luminance: -10 } } }),
  masterLook('land_buckwheat_pink', 'Đồi Hoa Tam Giác Mạch', 'Phong cảnh', 'Sắc hoa hồng tím dịu ngọt hòa nắng cao nguyên trong trẻo, không bị gắt màu.', '#d688a8',
    { exposure: 0.12, tint: 6, contrast: 8, highlights: -24, shadows: 20, vibrance: 16, colorDensity: 14, glow: 12 },
    { rgb: AIRY_LAND, mixer: { magenta: { hue: -6, saturation: 22, luminance: 8 }, purple: { hue: -8, saturation: 18, luminance: 6 } } }),
  masterLook('land_lapan_mirror', 'Đầm Lập An Phản Chiếu', 'Phong cảnh', 'Mặt nước gương phẳng lặng chuyển sắc tím hồng hoàng hôn mượt như lụa.', '#8c7da8',
    { temperature: 4, tint: 10, contrast: 12, highlights: -28, shadows: 20, colorDensity: 24, filmPrint: 30, glow: 16 },
    { rgb: FILM_RICH }),
  masterLook('land_tadung_islands', 'Hồ Tà Đùng Sáng Sớm', 'Phong cảnh', 'Cụm đảo xanh nổi trên mặt hồ xanh lam trong trẻo và lớp mây sớm mềm mại.', '#478fa8',
    { exposure: 0.08, contrast: 12, highlights: -26, shadows: 22, dehaze: 12, vibrance: 18, colorDensity: 20, sharpness: 14 },
    { rgb: AIRY_LAND }),
  masterLook('land_mocchau_tea', 'Đồi Chè Mộc Châu Xanh', 'Phong cảnh', 'Đồi chè xanh mướt đều mắt, nắng sớm tinh khôi không cháy ngọn lá.', '#5ca856',
    { exposure: 0.1, contrast: 10, highlights: -24, shadows: 20, dehaze: 10, vibrance: 18, colorDensity: 18, sharpness: 16 },
    { rgb: AIRY_LAND, mixer: { green: { hue: 6, saturation: 16, luminance: 4 }, yellow: { hue: 10, saturation: -8, luminance: 6 } } }),
  masterLook('land_bautrang_dunes', 'Đồi Cát Bàu Trắng', 'Phong cảnh', 'Đường cong cát vàng nổi khối sắc nét dưới nắng xiên và nền trời xanh đậm.', '#dbb06b',
    { temperature: 12, contrast: 18, highlights: -26, shadows: 12, dehaze: 14, colorDensity: 30, clarity: 16, sharpness: 16 },
    { rgb: S_EPIC, mixer: { blue: { hue: -6, saturation: 24, luminance: -12 } } }),
  masterLook('land_twilight_blue', 'Giờ Xanh Chạng Vạng', 'Phong cảnh', 'Blue Hour huyền ảo: bầu trời xanh coban sâu thẳm và ánh đèn thành phố vàng ấm.', '#35538f',
    { temperature: -14, tint: 6, contrast: 16, highlights: -22, shadows: 16, colorDensity: 34, filmPrint: 42, halation: 16 },
    { rgb: S_PRO, mixer: { blue: { hue: 4, saturation: 24, luminance: -10 }, orange: { hue: -4, saturation: 20, luminance: 8 } } }),
  masterLook('land_tropical_rain', 'Rừng Mưa Nhiệt Đới', 'Phong cảnh', 'Lá ướt xanh rêu trầm sâu đầy chất điện ảnh, sương ẩm mờ ảo sau cơn mưa.', '#2f5e48',
    { temperature: -6, contrast: 16, highlights: -22, shadows: 14, dehaze: 8, colorDensity: 40, filmPrint: 44, clarity: 14 },
    { rgb: S_PRO, mixer: { green: { hue: 18, saturation: -6, luminance: -18 } } }),
  masterLook('land_nordic_ice', 'Băng Tuyết Bắc Âu', 'Phong cảnh', 'Xanh băng lạnh tinh khiết, tuyết trắng trong không ám xám và chi tiết sắc lạnh.', '#9bc4de',
    { exposure: 0.14, temperature: -12, contrast: 14, highlights: -22, shadows: 20, whites: 12, dehaze: 12, clarity: 12, sharpness: 18 },
    { rgb: AIRY_LAND }),
  masterLook('land_euro_arch', 'Kiến Trúc Cổ Châu Âu', 'Phong cảnh', 'Tông đá cổ trầm ấm sang trọng, giữ chi tiết phào chỉ sắc nét và bầu trời dịu.', '#9c8c78',
    { temperature: 6, contrast: 14, highlights: -24, shadows: 18, saturation: -12, colorDensity: 24, filmPrint: 36, clarity: 16, sharpness: 18 },
    { rgb: FILM_RICH }),
  masterLook('land_harbor_mist', 'Bến Cảng Sương Chiều', 'Phong cảnh', 'Màu trầm điện ảnh châu Âu cho bến tàu, cầu cảng và mặt biển hoàng hôn lạnh.', '#5b7282',
    { temperature: -6, contrast: 12, highlights: -22, shadows: 16, saturation: -16, colorDensity: 28, filmPrint: 44, fade: 8, glow: 12 },
    { rgb: FILM_RICH }),
  masterLook('land_city_longexp', 'Đêm Phố Phơi Sáng', 'Phong cảnh', 'Vệt đèn xe rực sáng sắc nét, bầu trời đêm đen sạch ít nhiễu và độ tương phản cao.', '#2c3e6b',
    { temperature: -10, contrast: 22, highlights: -26, shadows: 14, dehaze: 16, colorDensity: 36, denoise: 22, clarity: 16, sharpness: 18 },
    { rgb: S_PRO }),
  masterLook('land_lyson_dawn', 'Bình Minh Biển Lý Sơn', 'Phong cảnh', 'Nắng hồng vàng hừng đông phản chiếu ghềnh đá đen, rực rỡ và giàu sức sống.', '#e39666',
    { temperature: 14, tint: 6, contrast: 16, highlights: -32, shadows: 22, dehaze: 14, vibrance: 20, colorDensity: 26, sharpness: 16 },
    { rgb: S_EPIC }),
  masterLook('land_golden_harvest', 'Mùa Gặt Vàng Óng', 'Phong cảnh', 'Nắng chiều ấm áp phủ đồng lúa chín vàng, khử chói gắt và tăng độ nổi khối.', '#d4a63d',
    { temperature: 12, contrast: 14, highlights: -26, shadows: 18, dehaze: 10, colorDensity: 28, filmPrint: 30, vibrance: 18 },
    { rgb: S_EPIC, mixer: { yellow: { hue: -8, saturation: 24, luminance: 4 } } }),

  // =========================================================================
  // 2. MÀU CHUYÊN NGHIỆP ĐẲNG CẤP (20 — PRO STUDIO & COMMERCIAL)
  // =========================================================================
  masterLook('pro_commercial_crisp', 'Pro Thương Mại Sắc Nét', 'Màu Chuyên Nghiệp', 'Chuẩn ảnh quảng cáo thương mại: màu trung thực tuyệt đối, vi chi tiết sắc và da đều.', '#6d8299',
    { contrast: 12, highlights: -20, shadows: 18, dehaze: 8, colorDensity: 18, skinUniformity: 28, clarity: 12, sharpness: 20 },
    { rgb: S_EPIC }),
  masterLook('pro_porcelain_master', 'Pro Da Sứ Studio Cao Cấp', 'Màu Chuyên Nghiệp', 'Làn da sứ trắng hồng mịn màng giữ lỗ chân lông, ánh sáng studio trong trẻo sang trọng.', '#f0dce2',
    { exposure: 0.16, tint: 4, contrast: 4, highlights: -24, shadows: 22, skinSmooth: 36, skinEven: 32, skinUniformity: 36, skinBrighten: 18, skinRosy: 22, skinDeshine: 28, glow: 14 },
    { rgb: AIRY_LAND }),
  masterLook('pro_imax_cinema', 'Pro Điện Ảnh Màn Ảnh Rộng', 'Màu Chuyên Nghiệp', 'Độ sâu màu trừ 2383 cực phẩm: đen nhung sâu, da cam đồng ấm và vùng tối xanh thép.', '#3a6275',
    { contrast: 20, highlights: -26, shadows: 6, colorDensity: 42, filmPrint: 72, clarity: 10, vignette: 16 },
    { rgb: S_PRO, calibration: { redHue: 10, blueHue: -16, blueSat: 14 }, wheels: { lift: { x: -0.07, y: -0.03 }, gamma: { x: 0.05, y: 0.03 } } }),
  masterLook('pro_aodai_heritage', 'Pro Áo Dài Di Sản', 'Màu Chuyên Nghiệp', 'Tôn sắc lụa áo dài truyền thống, giữ da trắng hồng tinh tế và không gian cổ kính ấm áp.', '#d69c7c',
    { exposure: 0.1, temperature: 6, tint: 4, contrast: 8, highlights: -24, shadows: 20, colorDensity: 24, filmPrint: 32, skinRosy: 18, skinUniformity: 26, glow: 14 },
    { rgb: FILM_RICH }),
  masterLook('pro_costume_cinema', 'Pro Cổ Trang Điện Ảnh', 'Màu Chuyên Nghiệp', 'Tông màu phim cổ trang Á Đông: xanh ngọc trầm, vàng son sâu và sương mờ huyền ảo.', '#4d736e',
    { temperature: -2, contrast: 14, highlights: -24, shadows: 14, colorDensity: 38, filmPrint: 52, glow: 20, fade: 8, vignette: 18 },
    { rgb: FILM_RICH, wheels: { lift: { x: -0.05, y: 0.04 }, gain: { x: 0.05, y: 0.02 } } }),
  masterLook('pro_wedding_outdoor', 'Pro Cưới Ngoại Cảnh Sáng', 'Màu Chuyên Nghiệp', 'Váy cưới trắng tinh giữ từng nếp ren, cỏ xanh dịu mát và da cô dâu trắng hồng rạng rỡ.', '#e6eef2',
    { exposure: 0.18, temperature: -2, tint: 3, contrast: 4, highlights: -32, shadows: 24, whites: 8, skinSmooth: 30, skinUniformity: 32, skinRosy: 20, glow: 16 },
    { rgb: AIRY_LAND, mixer: { green: { hue: 10, saturation: -14, luminance: 6 }, orange: { hue: -2, saturation: -6, luminance: 12 } } }),
  masterLook('pro_wedding_banquet', 'Pro Tiệc Cưới Đèn Vàng', 'Màu Chuyên Nghiệp', 'Khử ám vàng gắt từ đèn hội trường tiệc cưới, phục hồi da tự nhiên và ánh đèn lung linh.', '#d4b89a',
    { exposure: 0.12, temperature: -12, tint: 4, contrast: 10, highlights: -24, shadows: 20, skinUniformity: 34, denoise: 16, sharpness: 14 },
    { rgb: S_EPIC, mixer: { yellow: { hue: -6, saturation: -24, luminance: 6 }, orange: { hue: -4, saturation: -12, luminance: 10 } } }),
  masterLook('pro_yearbook_jp', 'Pro Kỷ Yếu Phim Nhật', 'Màu Chuyên Nghiệp', 'Ánh sáng thanh xuân trong vắt kiểu phim Nhật, màu trời xanh ngọt và da sáng tự nhiên.', '#b8dcf0',
    { exposure: 0.2, temperature: -6, tint: 3, contrast: -2, highlights: -24, shadows: 24, colorDensity: -8, filmPrint: 22, skinRosy: 16, glow: 14 },
    { rgb: AIRY_LAND }),
  masterLook('pro_street_fashion', 'Pro Thời Trang Đường Phố', 'Màu Chuyên Nghiệp', 'Tương phản hiện đại sắc sảo, giảm chói màu nền bê tông để tôn trang phục cá tính.', '#687482',
    { contrast: 16, highlights: -20, shadows: 12, saturation: -12, colorDensity: 30, filmPrint: 38, clarity: 14, sharpness: 16 },
    { rgb: S_PRO }),
  masterLook('pro_interior_arch', 'Pro Nội Thất & Kiến Trúc', 'Màu Chuyên Nghiệp', 'Cân bằng trắng chuẩn tường trắng sạch, giữ màu gỗ tự nhiên và độ sâu không gian sắc nét.', '#c2b9ae',
    { exposure: 0.12, temperature: -4, contrast: 10, highlights: -26, shadows: 26, whites: 10, dehaze: 8, clarity: 12, sharpness: 18 },
    { rgb: AIRY_LAND }),
  masterLook('pro_michelin_food', 'Pro Ẩm Thực Michelin', 'Màu Chuyên Nghiệp', 'Làm món ăn nóng hổi, bóng dầu hấp dẫn, sắc đỏ cam rực sâu và nền bàn trầm sang.', '#c46c3b',
    { temperature: 8, contrast: 16, highlights: -20, shadows: 12, colorDensity: 34, vibrance: 18, texture: 16, clarity: 14, sharpness: 18, vignette: 16 },
    { rgb: S_EPIC }),
  masterLook('pro_jewelry_luxury', 'Pro Đồng Hồ & Trang Sức', 'Màu Chuyên Nghiệp', 'Độ tương phản kim loại sắc lạnh, ánh phản chiếu lấp lánh và nền đen tuyệt đối.', '#485263',
    { contrast: 24, highlights: 8, shadows: -10, blacks: -12, dehaze: 14, colorDensity: 28, texture: 18, clarity: 20, sharpness: 24 },
    { rgb: S_PRO }),
  masterLook('pro_supercar_night', 'Pro Siêu Xe Đêm Đen', 'Màu Chuyên Nghiệp', 'Nổi bật đường gân sơn bóng xe, đèn pha sắc nét kèm quầng halation tinh tế.', '#28364d',
    { temperature: -8, contrast: 22, highlights: -22, shadows: 8, blacks: -10, colorDensity: 40, filmPrint: 52, clarity: 18, halation: 20 },
    { rgb: S_PRO }),
  masterLook('pro_ceo_portrait', 'Pro Chân Dung Doanh Nhân', 'Màu Chuyên Nghiệp', 'Sắc da lịch lãm, khử bóng dầu, tạo khối ánh sáng nam/nữ tính chuyên nghiệp cho profile.', '#4d5c6e',
    { contrast: 14, highlights: -18, shadows: 16, colorDensity: 22, filmPrint: 32, skinSmooth: 20, skinUniformity: 28, skinDeshine: 38, dodgeBurn: 24, sharpness: 16 },
    { rgb: S_EPIC }),
  masterLook('pro_artist_drama', 'Pro Chân Dung Nghệ Sĩ', 'Màu Chuyên Nghiệp', 'Ánh sáng kịch tính kiểu Rembrandt: vùng tối sâu nghệ thuật, nổi khối gương mặt sắc sảo.', '#6e5846',
    { temperature: 8, contrast: 20, highlights: -22, shadows: -6, colorDensity: 34, filmPrint: 54, dodgeBurn: 34, clarity: 14, vignette: 24 },
    { rgb: S_PRO }),
  masterLook('pro_medium_format', 'Pro Khổ Trung 120mm', 'Màu Chuyên Nghiệp', 'Dải chuyển sáng siêu mịn kiểu máy ảnh Medium Format, màu sắc thanh lịch không bao giờ lỗi mốt.', '#b5a898',
    { exposure: 0.1, contrast: 8, highlights: -26, shadows: 20, colorDensity: 22, filmPrint: 42, skinUniformity: 26, clarity: 8, sharpness: 14 },
    { rgb: FILM_RICH }),
  masterLook('pro_moss_luxe', 'Pro Xanh Rêu Sang Trọng', 'Màu Chuyên Nghiệp', 'Chuyển sắc xanh cây sang rêu trầm quý phái, giữ làn da ấm sáng nổi bật đầy nghệ thuật.', '#4c664a',
    { temperature: 4, contrast: 14, highlights: -22, shadows: 12, colorDensity: 36, filmPrint: 42, skinUniformity: 24 },
    { rgb: FILM_RICH, mixer: { green: { hue: -20, saturation: -26, luminance: -14 }, yellow: { hue: -18, saturation: -18, luminance: -4 } } }),
  masterLook('pro_amber_mag', 'Pro Hổ Phách Tạp Chí', 'Màu Chuyên Nghiệp', 'Nâu hổ phách quyến rũ chuẩn tạp chí thời trang thu đông, giàu chiều sâu và độ mịn phim.', '#a67042',
    { temperature: 14, contrast: 16, highlights: -24, shadows: 10, colorDensity: 36, filmPrint: 48, fade: 8, vignette: 16 },
    { rgb: FILM_RICH }),
  masterLook('pro_ecommerce_white', 'Pro Trắng Sạch E-Commerce', 'Màu Chuyên Nghiệp', 'Nền trắng tinh khiết, màu sản phẩm trung thực 100% và sắc nét tối ưu cho sàn TMĐT.', '#eef2f6',
    { exposure: 0.16, contrast: 8, highlights: -14, shadows: 22, whites: 16, dehaze: 6, clarity: 10, sharpness: 22 },
    { rgb: AIRY_LAND }),
  masterLook('pro_monochrome_art', 'Pro Đen Trắng Nghệ Thuật', 'Màu Chuyên Nghiệp', 'Đen trắng chuẩn phòng triển lãm: điểm đen sâu tuyệt đối, chuyển sắc xám mượt và hạt phim tinh.', '#4f5257',
    { contrast: 24, highlights: -20, shadows: 12, blacks: -10, saturation: -100, filmPrint: 48, clarity: 16, grain: 14, vignette: 14 },
    { rgb: S_PRO }),
]
