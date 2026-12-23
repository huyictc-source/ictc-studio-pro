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

function proLook(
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

const S_VIP = [[0, 0], [0.18, 0.12], [0.5, 0.5], [0.82, 0.88], [1, 1]]
const AIRY_2 = [[0, 0.035], [0.24, 0.28], [0.54, 0.59], [0.82, 0.86], [1, 0.99]]
const FILM_TOE = [[0, 0.045], [0.2, 0.18], [0.5, 0.51], [0.8, 0.83], [1, 0.96]]
const PUNCH = [[0, 0], [0.22, 0.16], [0.52, 0.53], [0.8, 0.87], [1, 1]]

/**
 * 84 next-generation Pro presets leveraging v3.0 GPU Color Density, Film Print 2383,
 * Skin Rosy & Skin Uniformity. Combined with LOOKS (116) -> 200 total studio presets.
 */
export const LOOKS_PRO: Look[] = [
  // =========================================================================
  // A. VIP TẠP CHÍ & THỜI TRANG CAO CẤP (14)
  // =========================================================================
  proLook('vip_milan_gold', 'VIP Milan Vàng Đen', 'VIP Tạp chí', 'Tông bìa tạp chí cao cấp: đen sâu nhung, da mật ong sang trọng & độ đậm màu phim.', '#b58d52',
    { contrast: 18, highlights: -24, shadows: -6, blacks: -8, temperature: 8, colorDensity: 34, filmPrint: 42, skinUniformity: 26, clarity: 10, vignette: 16 },
    { rgb: S_VIP, calibration: { redHue: 10, redSat: 14, greenHue: -18, blueHue: 14, blueSat: -10 }, wheels: { lift: { x: -0.06, y: -0.05 }, gamma: { x: 0.06, y: 0.04 } } }),
  proLook('vip_paris_noir', 'VIP Paris Đẳng Cấp', 'VIP Tạp chí', 'Đương đại kiểu studio Paris: xanh đá lạnh vùng tối, da sáng sạch nổi bật trang phục.', '#5b677d',
    { contrast: 16, highlights: -20, shadows: 8, temperature: -6, saturation: -14, colorDensity: 38, filmPrint: 36, skinUniformity: 30, clarity: 12 },
    { rgb: S_VIP, calibration: { blueHue: -10, redSat: 8 }, mixer: { yellow: { hue: -10, saturation: -35, luminance: 4 }, green: { hue: 10, saturation: -42, luminance: -6 } } }),
  proLook('vip_champagne', 'VIP Sâm Panh Sáng', 'VIP Tạp chí', 'Ánh sáng kem vàng sâm panh tinh tế, da sứ mịn màng cho ảnh thời trang & tiệc tối.', '#dfd0b8',
    { exposure: 0.16, temperature: 10, tint: 4, contrast: 8, highlights: -22, shadows: 20, colorDensity: 18, filmPrint: 26, skinRosy: 16, skinUniformity: 28, glow: 16 },
    { rgb: FILM_TOE, mixer: { orange: { hue: -2, saturation: -10, luminance: 14 }, blue: { hue: -8, saturation: -18, luminance: 6 } } }),
  proLook('vip_ruby_velvet', 'VIP Nhung Đỏ Rượu', 'VIP Tạp chí', 'Sắc đỏ vang trầm ấm, độ sâu màu cao cho đầm dạ hội và chân dung nghệ thuật.', '#8f3040',
    { contrast: 18, highlights: -22, shadows: 4, temperature: 6, tint: 8, colorDensity: 44, filmPrint: 48, vignette: 20 },
    { rgb: S_VIP, mixer: { red: { hue: -4, saturation: 22, luminance: -12 }, green: { hue: 16, saturation: -40, luminance: -10 } } }),
  proLook('vip_bronze_editorial', 'VIP Đồng Ánh Kim', 'VIP Tạp chí', 'Làn da rám nắng khỏe khoắn ánh đồng, nổi khối 3D chuẩn tạp chí biển.', '#b87d4b',
    { contrast: 16, temperature: 14, highlights: -26, shadows: 12, colorDensity: 32, filmPrint: 38, dodgeBurn: 28, clarity: 12 },
    { rgb: S_VIP, calibration: { redHue: 12, blueHue: -14 }, mixer: { orange: { hue: -6, saturation: 10, luminance: -4 }, aqua: { hue: -10, saturation: 18, luminance: -6 } } }),
  proLook('vip_platinum_bw', 'VIP Bạch Kim Đen Trắng', 'VIP Tạp chí', 'Đen trắng cao cấp giàu dải chuyển xám bạc, nổi khối gương mặt sắc sảo.', '#767a82',
    { contrast: 24, highlights: -18, shadows: 10, blacks: -12, saturation: -100, filmPrint: 44, clarity: 18, dodgeBurn: 24, grain: 14 },
    { rgb: S_VIP }),
  proLook('vip_emerald_luxe', 'VIP Ngọc Lục Bảo', 'VIP Tạp chí', 'Xanh lục bảo trầm quý phái, giữ làn da sáng ấm nổi bật trên nền tối.', '#2d6a5c',
    { contrast: 14, highlights: -20, shadows: 6, colorDensity: 40, filmPrint: 42, skinUniformity: 24 },
    { rgb: S_VIP, mixer: { green: { hue: 22, saturation: 12, luminance: -16 }, aqua: { hue: -8, saturation: 18, luminance: -10 }, orange: { hue: -2, saturation: -6, luminance: 10 } } }),
  proLook('vip_studio_ivory', 'VIP Ngà Trắng Studio', 'VIP Tạp chí', 'Tối giản sang trọng nền sáng ngà, chi tiết vải vóc sắc nét, da mịn chuẩn commercial.', '#e8e2d5',
    { exposure: 0.14, contrast: 6, highlights: -16, shadows: 22, whites: 10, colorDensity: 12, skinSmooth: 26, skinUniformity: 32, sharpness: 16 },
    { rgb: AIRY_2 }),
  proLook('vip_obsidian_night', 'VIP Đêm Huyền Bí', 'VIP Tạp chí', 'Tông tối lạnh huyền ảo cho ảnh đêm, siêu xe, đồng hồ và thời trang đường phố.', '#2b3446',
    { contrast: 22, highlights: -28, shadows: -8, temperature: -10, colorDensity: 42, filmPrint: 52, clarity: 14, halation: 18, vignette: 22 },
    { rgb: S_VIP, wheels: { lift: { x: -0.08, y: -0.08 }, gain: { x: 0.05, y: 0.03 } } }),
  proLook('vip_amber_atelier', 'VIP Xưởng Nghệ Thuật', 'VIP Tạp chí', 'Ánh sáng hổ phách ấm sâu như tranh sơn dầu cổ điển phương Tây.', '#a87038',
    { contrast: 16, temperature: 16, highlights: -24, shadows: 6, colorDensity: 38, filmPrint: 48, glow: 14, vignette: 20 },
    { rgb: FILM_TOE, wheels: { lift: { x: 0.04, y: -0.04 }, gamma: { x: 0.08, y: 0.03 } } }),
  proLook('vip_royal_navy', 'VIP Xanh Hoàng Gia', 'VIP Tạp chí', 'Xanh navy quý tộc kết hợp sắc da sáng hồng thanh lịch cho vest & dạ tiệc.', '#304870',
    { contrast: 14, highlights: -18, shadows: 10, temperature: -6, colorDensity: 34, filmPrint: 36, skinRosy: 14, skinUniformity: 24 },
    { rgb: S_VIP, mixer: { blue: { hue: -6, saturation: 16, luminance: -14 }, orange: { hue: -2, saturation: -6, luminance: 10 } } }),
  proLook('vip_rose_couture', 'VIP Hồng Thời Trang', 'VIP Tạp chí', 'Hồng phấn cao cấp pha xám khói tinh tế, không sến, giữ nét thanh lịch hiện đại.', '#cfa4b0',
    { exposure: 0.12, tint: 10, contrast: 6, highlights: -20, shadows: 18, colorDensity: 16, filmPrint: 24, skinRosy: 22, glow: 16 },
    { rgb: FILM_TOE, mixer: { magenta: { hue: -8, saturation: 14, luminance: 8 }, yellow: { hue: 10, saturation: -26, luminance: 6 } } }),
  proLook('vip_cinematic_teal', 'VIP Điện Ảnh Cao Cấp', 'VIP Tạp chí', 'Tách màu da cam ấm & nền xanh cổ vịt tinh tế chuẩn phim chiếu rạp 2383.', '#3c7a89',
    { contrast: 18, highlights: -26, shadows: 8, colorDensity: 36, filmPrint: 58, clarity: 10 },
    { rgb: S_VIP, calibration: { redHue: 12, blueHue: -18, blueSat: 12 }, wheels: { lift: { x: -0.08, y: -0.03 }, gain: { x: 0.06, y: 0.04 } } }),
  proLook('vip_soft_cashmere', 'VIP Len Kem Mịn', 'VIP Tạp chí', 'Tông be nâu cashmere dịu mắt, tương phản êm ái cho lookbook thu đông.', '#c7b299',
    { temperature: 8, contrast: 4, highlights: -22, shadows: 20, saturation: -14, colorDensity: 20, filmPrint: 30, fade: 10 },
    { rgb: FILM_TOE, mixer: { green: { hue: -24, saturation: -34, luminance: 4 }, blue: { hue: -10, saturation: -28, luminance: 6 } } }),

  // =========================================================================
  // B. PHIM CỔ ĐIỂN 35MM / 120MM & VINTAGE (18)
  // =========================================================================
  proLook('vintage_35mm_gold', 'Phim 35mm Cát Vàng', 'Phim Cổ Điển', 'Sắc vàng nắng hoài niệm, đen mờ êm và hạt phim 35mm chân thực.', '#d9a86c',
    { temperature: 14, tint: 3, contrast: 8, highlights: -22, shadows: 16, colorDensity: 26, filmPrint: 44, fade: 14, grain: 22, halation: 14 },
    { rgb: FILM_TOE, mixer: { green: { hue: -22, saturation: -16, luminance: -4 }, yellow: { hue: -8, saturation: 12, luminance: 6 } } }),
  proLook('vintage_120mm_portra', 'Phim 120mm Chân Dung', 'Phim Cổ Điển', 'Chuyển sắc da mịn như lụa, vùng sáng nén êm chuẩn phim khổ trung 120mm.', '#e0baa2',
    { exposure: 0.14, temperature: 6, tint: 4, contrast: 4, highlights: -26, shadows: 22, colorDensity: 18, filmPrint: 38, skinUniformity: 22, fade: 10, grain: 14 },
    { rgb: FILM_TOE, mixer: { orange: { hue: -2, saturation: -8, luminance: 10 }, green: { hue: -14, saturation: -18, luminance: 4 } } }),
  proLook('vintage_800t_night', 'Phim Đêm Quầng Đỏ 800', 'Phim Cổ Điển', 'Cân bằng ánh đèn đêm xanh ngọc kết hợp quầng sáng đỏ cam halation đặc trưng.', '#3a6f8f',
    { temperature: -16, tint: 4, contrast: 14, highlights: -20, shadows: 14, colorDensity: 30, filmPrint: 48, halation: 42, glow: 16, grain: 26 },
    { rgb: FILM_TOE, wheels: { lift: { x: -0.08, y: -0.04 }, gain: { x: 0.04, y: 0.02 } } }),
  proLook('vintage_hanoi_old', 'Phố Cổ Hà Nội 1995', 'Phim Cổ Điển', 'Vàng tường vôi cổ, xanh cửa gỗ trầm và nét hoài cổ dịu dàng đầy cảm xúc.', '#c49a5c',
    { temperature: 16, contrast: 10, highlights: -22, shadows: 12, saturation: -10, colorDensity: 32, filmPrint: 46, fade: 16, grain: 24, vignette: 16 },
    { rgb: FILM_TOE, mixer: { yellow: { hue: -10, saturation: 16, luminance: -4 }, green: { hue: -18, saturation: -24, luminance: -8 } } }),
  proLook('vintage_saigon_90s', 'Sài Gòn Thập Niên 90', 'Phim Cổ Điển', 'Nắng chiều rực ấm, bóng đổ ngả xanh lục cổ điển chuẩn phim nhựa Á Đông.', '#c78c56',
    { temperature: 12, tint: -4, contrast: 14, highlights: -20, shadows: 10, colorDensity: 34, filmPrint: 50, fade: 12, halation: 20, grain: 22 },
    { rgb: FILM_TOE, wheels: { lift: { x: -0.05, y: 0.04 }, gain: { x: 0.06, y: 0.02 } } }),
  proLook('vintage_print_2383_w', 'Phim Rạp 2383 Ấm', 'Phim Cổ Điển', 'Mô phỏng bản in chiếu rạp 2383 ấm áp: đen sâu, trung tính vàng hổ phách, sáng mịn.', '#b8854e',
    { temperature: 8, contrast: 16, highlights: -24, shadows: 4, colorDensity: 36, filmPrint: 76, grain: 16, halation: 14 },
    { rgb: S_VIP }),
  proLook('vintage_print_2383_c', 'Phim Rạp 2383 Lạnh', 'Phim Cổ Điển', 'Bản in chiếu rạp 2383 tông lạnh nghệ thuật cho ngày mưa và phố đêm.', '#54788c',
    { temperature: -10, contrast: 16, highlights: -22, shadows: 6, colorDensity: 34, filmPrint: 76, grain: 16 },
    { rgb: S_VIP, wheels: { lift: { x: -0.06, y: -0.04 } } }),
  proLook('vintage_chrome_slide', 'Phim Slide Mùa Thu', 'Phim Cổ Điển', 'Độ đậm màu rực sâu kiểu phim dương bản, đỏ cam nổi bật & xanh trời sâu.', '#c45c3e',
    { contrast: 18, highlights: -20, shadows: -4, colorDensity: 46, filmPrint: 54, vibrance: 16, grain: 12 },
    { rgb: PUNCH, mixer: { red: { hue: 4, saturation: 18, luminance: -6 }, blue: { hue: -8, saturation: 18, luminance: -12 } } }),
  proLook('vintage_classic_chrome', 'Phim Phóng Sự Trầm', 'Phim Cổ Điển', 'Tông màu trầm tĩnh, giảm chói xanh trời, giữ tương phản sâu chuẩn ảnh báo chí.', '#75827d',
    { contrast: 14, highlights: -18, shadows: 6, saturation: -18, colorDensity: 32, filmPrint: 44, clarity: 10, grain: 16 },
    { rgb: FILM_TOE, mixer: { blue: { hue: -12, saturation: -24, luminance: -10 }, green: { hue: -16, saturation: -30, luminance: -8 } } }),
  proLook('vintage_negative_soft', 'Phim Âm Bản Dịu', 'Phim Cổ Điển', 'Màu phim âm bản hiện đại: da sáng tự nhiên, vùng tối nâng nhẹ xanh rêu.', '#9db09e',
    { exposure: 0.1, contrast: 6, highlights: -22, shadows: 18, colorDensity: 20, filmPrint: 36, fade: 14, grain: 18 },
    { rgb: FILM_TOE, wheels: { lift: { x: -0.04, y: 0.03 } } }),
  proLook('vintage_1978_matte', 'Hoài Cổ 1978 Mờ', 'Phim Cổ Điển', 'Lớp sương mờ thời gian, sắc nâu vàng cũ kỹ đầy chất thơ.', '#b59a7a',
    { temperature: 18, contrast: -6, highlights: -24, shadows: 22, saturation: -20, colorDensity: 14, filmPrint: 34, fade: 26, grain: 30, vignette: 18 },
    { rgb: FILM_TOE }),
  proLook('vintage_silver_bw', 'Phim Bạc Đen Trắng 400', 'Phim Cổ Điển', 'Hạt bạc muối cổ điển rõ nét, tương phản mạnh và đen mờ êm.', '#6b6d70',
    { contrast: 20, highlights: -16, shadows: 12, saturation: -100, filmPrint: 48, fade: 12, grain: 34, clarity: 12 },
    { rgb: FILM_TOE }),
  proLook('vintage_sepia_dream', 'Nâu Cổ Điển Sepia', 'Phim Cổ Điển', 'Tông đơn sắc nâu ấm thanh lịch cho ảnh kỷ niệm và kiến trúc cổ.', '#9e8064',
    { temperature: 22, contrast: 12, saturation: -82, filmPrint: 40, fade: 16, grain: 22, vignette: 20 },
    { rgb: FILM_TOE }),
  proLook('vintage_pastel_400', 'Phim Pastel 400 Nhẹ', 'Phim Cổ Điển', 'Tông phim ngọt dịu, hồng đào nhẹ ở vùng sáng và xanh lơ ở bóng đổ.', '#d6b4bc',
    { exposure: 0.14, tint: 6, contrast: -4, highlights: -24, shadows: 22, colorDensity: -12, filmPrint: 26, fade: 16, grain: 16, glow: 14 },
    { rgb: AIRY_2, wheels: { lift: { x: -0.04, y: -0.04 }, gain: { x: 0.05, y: 0.03 } } }),
  proLook('vintage_street_200', 'Phim Đường Phố 200', 'Phim Cổ Điển', 'Màu tươi thực tế hơi ấm nắng, hạt mịn và độ nổi khối tốt cho ảnh đời thường.', '#cf9f6e',
    { temperature: 8, contrast: 12, highlights: -18, shadows: 12, colorDensity: 24, filmPrint: 38, clarity: 8, grain: 16 },
    { rgb: FILM_TOE }),
  proLook('vintage_instant_retro', 'Ảnh Lấy Liền Retro', 'Phim Cổ Điển', 'Sắc xanh ngọc nhẹ ở bóng đổ, viền tối nhẹ và màu sắc hoài niệm kiểu máy chụp lấy liền.', '#8cb5ad',
    { temperature: 4, tint: -6, contrast: 8, highlights: -16, shadows: 14, colorDensity: 22, filmPrint: 32, fade: 22, vignette: 22, grain: 24 },
    { rgb: FILM_TOE, wheels: { lift: { x: -0.06, y: 0.04 } } }),
  proLook('vintage_cafe_brown', 'Cà Phê Nâu Phim', 'Phim Cổ Điển', 'Nâu rang đậm ấm áp, khử xanh lá gắt cho quán cà phê gỗ & chân dung trong nhà.', '#8a6246',
    { temperature: 14, contrast: 12, highlights: -20, shadows: 10, saturation: -14, colorDensity: 30, filmPrint: 42, fade: 12, grain: 16 },
    { rgb: FILM_TOE, mixer: { green: { hue: -30, saturation: -42, luminance: -10 }, yellow: { hue: -14, saturation: -12, luminance: -4 } } }),
  proLook('vintage_hongkong_97', 'Điện Ảnh Hồng Kông 97', 'Phim Cổ Điển', 'Xanh lục neon quyến rũ hòa ánh đèn vàng cam lãng mạn kiểu phim nghệ thuật Á Đông.', '#448073',
    { temperature: -4, tint: -10, contrast: 16, highlights: -20, shadows: 12, colorDensity: 38, filmPrint: 56, halation: 36, glow: 18, grain: 24 },
    { rgb: S_VIP, wheels: { lift: { x: -0.06, y: 0.08 }, gain: { x: 0.06, y: 0.02 } } }),

  // =========================================================================
  // C. DU LỊCH & KHÁM PHÁ (16)
  // =========================================================================
  proLook('travel_phuquoc_sea', 'Biển Ngọc Phú Quốc', 'Du lịch', 'Nước biển xanh ngọc bích trong vắt, cát trắng sáng và bầu trời xanh sâu.', '#2ea8b5',
    { exposure: 0.1, contrast: 12, highlights: -24, shadows: 16, dehaze: 12, vibrance: 20, colorDensity: 22, sharpness: 14 },
    { rgb: PUNCH, mixer: { aqua: { hue: -6, saturation: 28, luminance: 8 }, blue: { hue: -8, saturation: 20, luminance: -6 }, orange: { hue: -2, saturation: 4, luminance: 10 } } }),
  proLook('travel_santorini', 'Địa Trung Hải Trắng Xanh', 'Du lịch', 'Tường trắng tinh khiết không ám vàng, mái vòm & biển xanh lam rực rỡ.', '#3b82d6',
    { exposure: 0.16, temperature: -6, contrast: 10, highlights: -24, shadows: 18, whites: 12, dehaze: 10, colorDensity: 24 },
    { rgb: AIRY_2, mixer: { blue: { hue: -4, saturation: 26, luminance: -4 }, yellow: { hue: 0, saturation: -26, luminance: 8 } } }),
  proLook('travel_hoian_lantern', 'Phố Cổ Hội An Đèn Lồng', 'Du lịch', 'Tường vàng rực ấm áp, đèn lồng đỏ cam nổi bật trên nền trời chạng vạng.', '#e0a23b',
    { temperature: 12, contrast: 14, highlights: -22, shadows: 14, colorDensity: 30, filmPrint: 32, halation: 18, vibrance: 18 },
    { rgb: PUNCH, mixer: { yellow: { hue: -8, saturation: 22, luminance: 4 }, red: { hue: 4, saturation: 18, luminance: 0 } } }),
  proLook('travel_dalat_mist', 'Sương Mờ Đà Lạt Sớm', 'Du lịch', 'Rừng thông xanh thẫm pha lớp sương sớm dịu mát và nắng mai trong trẻo.', '#6b8e7b',
    { exposure: 0.08, temperature: -4, contrast: 6, highlights: -20, shadows: 20, dehaze: -6, colorDensity: 22, glow: 18, fade: 8 },
    { rgb: FILM_TOE, mixer: { green: { hue: 14, saturation: -10, luminance: -8 }, blue: { hue: -6, saturation: 10, luminance: 6 } } }),
  proLook('travel_tokyo_night', 'Đường Phố Tokyo Đêm', 'Du lịch', 'Biển hiệu neon xanh tím sắc nét, mặt đường ướt phản chiếu chiều sâu điện ảnh.', '#5e56d6',
    { temperature: -12, tint: 10, contrast: 18, highlights: -24, shadows: 12, colorDensity: 34, filmPrint: 42, halation: 28, clarity: 12 },
    { rgb: S_VIP, mixer: { blue: { hue: 10, saturation: 24, luminance: -6 }, magenta: { hue: -6, saturation: 24, luminance: 4 } } }),
  proLook('travel_europe_autumn', 'Mùa Thu Châu Âu', 'Du lịch', 'Lá phong cam đỏ rực trầm, kiến trúc đá xám thanh lịch và không khí se lạnh.', '#c96f3a',
    { temperature: 10, contrast: 14, highlights: -22, shadows: 12, colorDensity: 34, filmPrint: 38, clarity: 10 },
    { rgb: PUNCH, mixer: { yellow: { hue: -24, saturation: 18, luminance: -4 }, green: { hue: -36, saturation: -14, luminance: -8 }, orange: { hue: -4, saturation: 18, luminance: 0 } } }),
  proLook('travel_nordic_cafe', 'Bắc Âu Tối Giản', 'Du lịch', 'Tông xám trắng tinh tế, gỗ sồi ấm nhẹ và độ sắc nét sạch sẽ chuẩn kiến trúc.', '#9aa8b0',
    { exposure: 0.1, temperature: -6, contrast: 8, highlights: -18, shadows: 18, saturation: -16, colorDensity: 14, clarity: 10, sharpness: 14 },
    { rgb: AIRY_2 }),
  proLook('travel_sunset_coast', 'Hoàng Hôn Biển Đảo', 'Du lịch', 'Ánh nắng chiều mật ong phản chiếu mặt biển, bầu trời cam tím chuyển sắc mượt.', '#e38d54',
    { temperature: 16, tint: 8, contrast: 14, highlights: -30, shadows: 18, colorDensity: 28, filmPrint: 34, glow: 18, vibrance: 18 },
    { rgb: PUNCH }),
  proLook('travel_tropical_palm', 'Cọ Xanh Nhiệt Đới', 'Du lịch', 'Xanh lá tươi mát sang trọng, da nắng khỏe khoắn cho ảnh resort & hồ bơi.', '#4ca382',
    { temperature: 6, contrast: 12, highlights: -20, shadows: 16, dehaze: 8, vibrance: 18, colorDensity: 24 },
    { rgb: PUNCH, mixer: { green: { hue: 12, saturation: 10, luminance: -6 }, aqua: { hue: -6, saturation: 22, luminance: 6 } } }),
  proLook('travel_desert_gold', 'Sa Mạc Vàng Nắng', 'Du lịch', 'Cát vàng rực ấm áp, trời xanh sâu tương phản mạnh cho ảnh đồi cát & khám phá.', '#d49d55',
    { temperature: 14, contrast: 16, highlights: -24, shadows: 10, dehaze: 10, colorDensity: 32, filmPrint: 36, clarity: 12 },
    { rgb: PUNCH, mixer: { blue: { hue: -6, saturation: 22, luminance: -12 } } }),
  proLook('travel_alpine_crisp', 'Núi Tuyết Trong Vắt', 'Du lịch', 'Không khí vùng cao trong veo, tuyết trắng tinh và bầu trời xanh thẳm sắc nét.', '#7fb3d5',
    { exposure: 0.12, temperature: -8, contrast: 12, highlights: -24, shadows: 18, whites: 10, dehaze: 14, sharpness: 18 },
    { rgb: PUNCH, mixer: { blue: { hue: -4, saturation: 20, luminance: -6 } } }),
  proLook('travel_bali_jungle', 'Rừng Xanh Resort', 'Du lịch', 'Xanh rừng rậm đậm sâu sang trọng kiểu tạp chí nghỉ dưỡng, giữ da sáng tự nhiên.', '#376b4c',
    { contrast: 14, highlights: -22, shadows: 12, colorDensity: 36, filmPrint: 34, clarity: 10 },
    { rgb: S_VIP, mixer: { green: { hue: 10, saturation: -8, luminance: -16 }, yellow: { hue: -14, saturation: -18, luminance: -4 } } }),
  proLook('travel_street_rain', 'Phố Mưa Lãng Mạn', 'Du lịch', 'Mặt đường ướt bóng sâu, ánh đèn vàng ấm nổi bật trên nền xanh xám dịu.', '#5c7285',
    { temperature: -8, contrast: 14, highlights: -20, shadows: 14, colorDensity: 28, filmPrint: 40, clarity: 12, glow: 12 },
    { rgb: FILM_TOE }),
  proLook('travel_cherry_spring', 'Mùa Xuân Hoa Anh Đào', 'Du lịch', 'Sắc hồng cánh hoa tươi trong, trời xanh dịu và ánh sáng ngọt ngào.', '#ebb8c8',
    { exposure: 0.16, tint: 8, contrast: 2, highlights: -22, shadows: 22, vibrance: 14, glow: 16, colorDensity: -8 },
    { rgb: AIRY_2, mixer: { magenta: { hue: -8, saturation: 20, luminance: 12 }, blue: { hue: -6, saturation: 12, luminance: 8 } } }),
  proLook('travel_golden_road', 'Cung Đường Nắng Chiều', 'Du lịch', 'Ánh nắng xiên vàng ấm dọc cung đường phượt, giàu chất điện ảnh tự do.', '#d48d46',
    { temperature: 16, contrast: 14, highlights: -24, shadows: 14, colorDensity: 26, filmPrint: 38, halation: 16, glow: 12 },
    { rgb: FILM_TOE }),
  proLook('travel_clear_island', 'Đảo Xanh Trong Veo', 'Du lịch', 'Màu du lịch sáng trong hiện đại: da tươi sáng, mây trắng nổi khối, biển trong.', '#62c4d9',
    { exposure: 0.14, temperature: -2, contrast: 8, highlights: -24, shadows: 20, dehaze: 10, vibrance: 18, sharpness: 14 },
    { rgb: AIRY_2, mixer: { aqua: { hue: -4, saturation: 24, luminance: 10 }, orange: { hue: -2, saturation: -6, luminance: 12 } } }),

  // =========================================================================
  // D. PHONG CẢNH HÙNG VĨ (14)
  // =========================================================================
  proLook('land_epic_sunrise', 'Bình Minh Rực Rỡ', 'Phong cảnh', 'Tách sáng mây bình minh cam hồng rực rỡ, mở chi tiết tiền cảnh núi đồi rõ nét.', '#e6915c',
    { temperature: 12, tint: 6, contrast: 16, highlights: -36, shadows: 26, dehaze: 14, colorDensity: 28, clarity: 14, sharpness: 16 },
    { rgb: PUNCH }),
  proLook('land_fiery_sunset', 'Hoàng Hôn Cháy Trời', 'Phong cảnh', 'Đẩy sâu tương phản mây hoàng hôn đỏ cam rực cháy, vùng tối sâu sạch.', '#d9623b',
    { temperature: 18, tint: 8, contrast: 20, highlights: -34, shadows: 12, dehaze: 16, colorDensity: 38, filmPrint: 36, clarity: 14 },
    { rgb: PUNCH, mixer: { orange: { hue: -6, saturation: 22, luminance: 4 }, red: { hue: 4, saturation: 22, luminance: -4 } } }),
  proLook('land_crystal_lake', 'Hồ Nước Pha Lê', 'Phong cảnh', 'Mặt hồ phản chiếu trong vắt, xanh lam-ngọc tinh khiết và chi tiết núi đá sắc.', '#4ea3c4',
    { contrast: 14, highlights: -26, shadows: 18, dehaze: 16, vibrance: 18, colorDensity: 24, clarity: 12, sharpness: 18 },
    { rgb: PUNCH, mixer: { blue: { hue: -6, saturation: 22, luminance: -6 }, aqua: { hue: -4, saturation: 20, luminance: 6 } } }),
  proLook('land_golden_rice', 'Mùa Lúa Chín Vàng', 'Phong cảnh', 'Ruộng bậc thang vàng óng mượt mà, trời xanh trong và nắng chiều ấm áp.', '#d9b23b',
    { temperature: 10, contrast: 14, highlights: -24, shadows: 16, dehaze: 10, vibrance: 20, colorDensity: 26, clarity: 12 },
    { rgb: PUNCH, mixer: { yellow: { hue: -6, saturation: 26, luminance: 6 }, green: { hue: -12, saturation: 12, luminance: 0 } } }),
  proLook('land_cloud_peak', 'Đỉnh Núi Săn Mây', 'Phong cảnh', 'Biển mây trắng nổi khối bồng bềnh, trời xanh sâu và ánh nắng sớm tinh khôi.', '#8fb8d6',
    { exposure: 0.1, contrast: 14, highlights: -30, shadows: 22, whites: 12, dehaze: 14, vibrance: 16, glow: 10, sharpness: 16 },
    { rgb: PUNCH }),
  proLook('land_emerald_falls', 'Thác Nước Ngọc Bích', 'Phong cảnh', 'Rêu đá xanh đậm mượt mà, dòng thác trắng sáng nổi bật giàu chiều sâu.', '#357a64',
    { contrast: 14, highlights: -22, shadows: 16, dehaze: 10, colorDensity: 32, clarity: 14, sharpness: 16 },
    { rgb: S_VIP, mixer: { green: { hue: 14, saturation: 12, luminance: -12 }, aqua: { hue: -6, saturation: 20, luminance: 4 } } }),
  proLook('land_milky_way', 'Đêm Ngân Hà Trong Trẻo', 'Phong cảnh', 'Khử nhiễu sạch bầu trời đêm, làm nổi dải ngân hà tím xanh và ánh sao sắc.', '#323c73',
    { exposure: 0.18, temperature: -14, tint: 8, contrast: 22, highlights: 10, shadows: 18, dehaze: 18, colorDensity: 28, denoise: 28, sharpness: 14 },
    { rgb: S_VIP }),
  proLook('land_dramatic_storm', 'Bầu Trời Kịch Tính', 'Phong cảnh', 'Mây giông nổi khối mạnh mẽ, tương phản sâu đầy uy lực cho phong cảnh hùng vĩ.', '#4e5d6c',
    { temperature: -8, contrast: 24, highlights: -32, shadows: 14, blacks: -10, dehaze: 22, colorDensity: 34, clarity: 22, vignette: 18 },
    { rgb: S_VIP }),
  proLook('land_misty_valley', 'Thung Lũng Sương Sớm', 'Phong cảnh', 'Ánh sáng sớm xuyên qua màn sương mỏng, chuyển sắc dịu dàng giàu chất thơ.', '#93aeb5',
    { exposure: 0.12, contrast: 4, highlights: -22, shadows: 24, dehaze: -8, glow: 24, fade: 8, vibrance: 12 },
    { rgb: AIRY_2 }),
  proLook('land_canyon_red', 'Hẻm Núi Đỏ Rực', 'Phong cảnh', 'Đất đá đỏ cam nổi khối mạnh mẽ dưới nắng gắt, bầu trời xanh sâu tương phản.', '#bf5a36',
    { temperature: 12, contrast: 18, highlights: -28, shadows: 14, dehaze: 14, colorDensity: 36, clarity: 16 },
    { rgb: PUNCH, mixer: { red: { hue: 6, saturation: 20, luminance: -6 }, blue: { hue: -6, saturation: 22, luminance: -12 } } }),
  proLook('land_pine_morning', 'Rừng Thông Nắng Xiên', 'Phong cảnh', 'Nắng vàng ấm len qua tán thông xanh đậm, độ sâu không gian 3D tự nhiên.', '#4f7352',
    { temperature: 10, contrast: 14, highlights: -24, shadows: 16, colorDensity: 30, filmPrint: 32, glow: 16 },
    { rgb: FILM_TOE }),
  proLook('land_coastal_blue', 'Bờ Biển Xanh Thẳm', 'Phong cảnh', 'Sóng biển trắng xóa sắc nét, nước xanh lam sâu thẳm chuẩn tạp chí địa lý.', '#2c6da8',
    { temperature: -4, contrast: 16, highlights: -26, shadows: 14, dehaze: 16, colorDensity: 30, clarity: 14, sharpness: 18 },
    { rgb: PUNCH, mixer: { blue: { hue: -6, saturation: 26, luminance: -10 } } }),
  proLook('land_spring_meadow', 'Đồng Cỏ Mùa Xuân', 'Phong cảnh', 'Cỏ xanh tươi mát tự nhiên không chói gắt, ánh nắng trong trẻo tràn sức sống.', '#74b566',
    { exposure: 0.1, contrast: 8, highlights: -22, shadows: 18, vibrance: 16, colorDensity: 14, sharpness: 12 },
    { rgb: AIRY_2, mixer: { green: { hue: 8, saturation: 8, luminance: 4 }, yellow: { hue: 6, saturation: -8, luminance: 6 } } }),
  proLook('land_minimal_bw', 'Phong Cảnh Đen Trắng Mỹ Thuật', 'Phong cảnh', 'Fine-Art đen trắng: mây trời sâu kịch tính, mặt nước mịn và tương phản chuẩn triển lãm.', '#595d63',
    { contrast: 26, highlights: -24, shadows: 12, blacks: -12, saturation: -100, dehaze: 16, clarity: 18, filmPrint: 42, vignette: 16 },
    { rgb: S_VIP }),

  // =========================================================================
  // E. TRONG TRẺO NHẬT – HÀN THẾ HỆ MỚI (14 — bổ sung vào nhóm Trong trẻo)
  // =========================================================================
  proLook('clear_seoul_glass', 'Glass Skin Seoul', 'Trong trẻo', 'Làn da thủy tinh trắng hồng rạng rỡ, ánh sáng mềm trong vắt chuẩn studio Hàn.', '#f2dbe3',
    { exposure: 0.22, temperature: -4, tint: 5, contrast: -6, highlights: -26, shadows: 26, whites: 10, colorDensity: -10, skinSmooth: 34, skinUniformity: 32, skinBrighten: 20, skinRosy: 26, glow: 18 },
    { rgb: AIRY_2, mixer: { orange: { hue: -2, saturation: -10, luminance: 16 }, yellow: { hue: -8, saturation: -24, luminance: 10 } } }),
  proLook('clear_kyoto_airy', 'Nắng Trong Kyoto', 'Trong trẻo', 'Xanh trời Nhật Bản thanh khiết, bóng đổ thoáng sáng và cảm giác yên bình.', '#c2e0f2',
    { exposure: 0.22, temperature: -8, tint: 3, contrast: -6, highlights: -24, shadows: 26, colorDensity: -12, fade: 6, glow: 14 },
    { rgb: AIRY_2, mixer: { blue: { hue: -6, saturation: 16, luminance: 14 }, yellow: { hue: 10, saturation: -24, luminance: 10 }, orange: { hue: 0, saturation: -10, luminance: 12 } } }),
  proLook('clear_pure_crystal', 'Pha Lê Tinh Khiết', 'Trong trẻo', 'Độ trong suốt tối đa, khử lớp mù nhẹ, giữ màu gốc sáng sạch sắc nét.', '#d4edf5',
    { exposure: 0.16, contrast: 4, highlights: -22, shadows: 22, whites: 10, dehaze: 10, vibrance: 14, sharpness: 16, glow: 10 },
    { rgb: AIRY_2 }),
  proLook('clear_fresh_milk', 'Sữa Tươi Dịu Nhẹ', 'Trong trẻo', 'Sáng mịn như kem sữa, độ tương phản thấp dịu mắt cho quán cà phê & lookbook.', '#f5eee6',
    { exposure: 0.24, temperature: 2, tint: 3, contrast: -10, highlights: -28, shadows: 30, saturation: -10, colorDensity: -14, skinRosy: 16, glow: 20 },
    { rgb: AIRY_2 }),
  proLook('clear_sakura_dew', 'Sương Hoa Anh Đào', 'Trong trẻo', 'Hồng phấn thanh thoát hòa cùng ánh sáng sớm tinh khôi, tôn da trắng hồng.', '#f5d0de',
    { exposure: 0.2, tint: 8, contrast: -6, highlights: -24, shadows: 24, skinBrighten: 16, skinRosy: 24, glow: 22 },
    { rgb: AIRY_2, mixer: { magenta: { hue: -6, saturation: 14, luminance: 12 }, green: { hue: 12, saturation: -16, luminance: 10 } } }),
  proLook('clear_sunlit_muse', 'Nàng Thơ Nắng Sớm', 'Trong trẻo', 'Ánh nắng sáng trong nhẹ nhàng bao quanh mái tóc, da sáng mịn đầy sức sống.', '#f2e4c9',
    { exposure: 0.2, temperature: 6, tint: 3, contrast: -4, highlights: -26, shadows: 26, skinSmooth: 26, skinRosy: 18, glow: 26, halation: 12 },
    { rgb: AIRY_2 }),
  proLook('clear_summer_soda', 'Soda Mùa Hè Trong Vắt', 'Trong trẻo', 'Xanh bạc hà mát lạnh kết hợp ánh sáng tươi tắn chuẩn ảnh thanh xuân mùa hè.', '#a6e3e9',
    { exposure: 0.18, temperature: -8, contrast: 2, highlights: -22, shadows: 22, vibrance: 16, colorDensity: -6, glow: 12 },
    { rgb: AIRY_2, mixer: { aqua: { hue: -6, saturation: 22, luminance: 12 }, blue: { hue: -8, saturation: 16, luminance: 10 } } }),
  proLook('clear_porcelain_bride', 'Da Sứ Cô Dâu Trong', 'Trong trẻo', 'Váy cưới trắng tinh không cháy sáng, làn da sứ trắng hồng đều màu chuẩn studio.', '#f7edf0',
    { exposure: 0.18, temperature: -2, tint: 4, contrast: -2, highlights: -30, shadows: 24, whites: 8, skinSmooth: 38, skinEven: 34, skinUniformity: 34, skinBrighten: 20, skinRosy: 24, glow: 18 },
    { rgb: AIRY_2 }),
  proLook('clear_morning_window', 'Cửa Sổ Ban Mai', 'Trong trẻo', 'Ánh sáng cửa sổ trong trẻo, khử ám vàng đèn phòng và làm sạch vùng tối.', '#dce6f0',
    { exposure: 0.2, temperature: -6, contrast: 0, highlights: -24, shadows: 26, dehaze: 6, skinBrighten: 14, sharpness: 12 },
    { rgb: AIRY_2 }),
  proLook('clear_mint_breeze', 'Gió Xanh Thanh Mát', 'Trong trẻo', 'Lá cây xanh non dịu nhẹ, trời trong vắt và gương mặt rạng rỡ tự nhiên.', '#bce8d5',
    { exposure: 0.16, temperature: -4, contrast: 0, highlights: -22, shadows: 24, vibrance: 12, glow: 14 },
    { rgb: AIRY_2, mixer: { green: { hue: 14, saturation: -8, luminance: 12 }, orange: { hue: -2, saturation: -8, luminance: 14 } } }),
  proLook('clear_pearl_studio', 'Ngọc Trai Studio', 'Trong trẻo', 'Ánh sáng ngọc trai mịn sáng, khử bóng dầu và tăng độ trong cho chân dung cận mặt.', '#eae8f2',
    { exposure: 0.16, contrast: 2, highlights: -20, shadows: 22, skinSmooth: 30, skinUniformity: 30, skinDeshine: 34, skinRosy: 16, sharpness: 14 },
    { rgb: AIRY_2 }),
  proLook('clear_white_cloud', 'Mây Trắng Hè Trong', 'Trong trẻo', 'Mây trắng tinh khôi trên nền trời xanh ngọt, ảnh du lịch tươi sáng sạch sẽ.', '#b3dff5',
    { exposure: 0.16, temperature: -4, contrast: 6, highlights: -26, shadows: 22, dehaze: 8, vibrance: 16 },
    { rgb: AIRY_2, mixer: { blue: { hue: -6, saturation: 20, luminance: 8 } } }),
  proLook('clear_peach_blush', 'Đào Chín Trong Trẻo', 'Trong trẻo', 'Tông cam đào ngọt ngào trong suốt, tôn vẻ trẻ trung năng động cho ảnh chân dung.', '#f7d1c4',
    { exposure: 0.18, temperature: 4, tint: 6, contrast: -4, highlights: -22, shadows: 22, skinRosy: 28, skinBrighten: 14, glow: 16 },
    { rgb: AIRY_2, mixer: { orange: { hue: -4, saturation: 4, luminance: 14 } } }),
  proLook('clear_clean_yearbook', 'Kỷ Yếu Trong Sáng', 'Trong trẻo', 'Tà áo dài trắng tinh khiết, màu da tươi hồng và sân trường sáng rực thanh xuân.', '#d9edf7',
    { exposure: 0.18, temperature: -3, tint: 3, contrast: 2, highlights: -26, shadows: 24, whites: 8, skinBrighten: 14, skinRosy: 18, vibrance: 12, sharpness: 12 },
    { rgb: AIRY_2 }),

  // =========================================================================
  // F. NEWBORN & GIA ĐÌNH ẤM ÁP (8)
  // =========================================================================
  proLook('nb_baby_milk', 'Da Bé Sữa Hồng', 'Newborn & Gia đình', 'Dịu nhẹ bảo vệ kết cấu da bé sơ sinh, giảm đỏ loang và tỏa sáng ấm êm ái.', '#f5dfd8',
    { exposure: 0.18, temperature: 4, tint: 3, contrast: -8, highlights: -24, shadows: 26, skinSmooth: 22, skinUniformity: 38, skinBrighten: 14, skinRosy: 18, glow: 16 },
    { rgb: AIRY_2, mixer: { red: { hue: 4, saturation: -14, luminance: 10 }, orange: { hue: 0, saturation: -8, luminance: 12 } } }),
  proLook('nb_cream_nursery', 'Phòng Bé Kem Ấm', 'Newborn & Gia đình', 'Tông kem sữa dịu nhẹ, giảm tương phản gắt cho ảnh chụp trong nhà ánh sáng cửa sổ.', '#ede0cf',
    { exposure: 0.16, temperature: 8, contrast: -6, highlights: -22, shadows: 24, saturation: -10, glow: 16, fade: 8 },
    { rgb: AIRY_2 }),
  proLook('nb_family_morning', 'Sáng Sớm Gia Đình', 'Newborn & Gia đình', 'Ấm áp, trong trẻo và tự nhiên — giữ trọn nụ cười và màu da thật của cả gia đình.', '#e8d7c3',
    { exposure: 0.14, temperature: 6, contrast: 2, highlights: -20, shadows: 22, skinUniformity: 22, vibrance: 10, sharpness: 10 },
    { rgb: AIRY_2 }),
  proLook('nb_soft_linen', 'Vải Lanh Tinh Khôi', 'Newborn & Gia đình', 'Tông trắng kem vải lanh mộc mạc, mềm mịn chuẩn studio newborn quốc tế.', '#e6dfd5',
    { exposure: 0.18, temperature: 2, contrast: -8, highlights: -26, shadows: 26, saturation: -14, skinUniformity: 28, glow: 14 },
    { rgb: AIRY_2 }),
  proLook('nb_golden_childhood', 'Tuổi Thơ Nắng Vàng', 'Newborn & Gia đình', 'Nắng chiều vàng dịu ngoài công viên, rạng rỡ và giàu cảm xúc kỷ niệm.', '#e8c48e',
    { exposure: 0.12, temperature: 12, contrast: 4, highlights: -22, shadows: 22, glow: 20, halation: 10, vibrance: 12 },
    { rgb: FILM_TOE }),
  proLook('nb_gentle_pastel', 'Pastel Dịu Ngọt', 'Newborn & Gia đình', 'Sắc pastel nhẹ nhàng trong trẻo cho ảnh thôi nôi, sinh nhật bé và gia đình trẻ.', '#ebd9e3',
    { exposure: 0.18, tint: 5, contrast: -6, highlights: -22, shadows: 24, colorDensity: -12, skinRosy: 16, glow: 16 },
    { rgb: AIRY_2 }),
  proLook('nb_cozy_home', 'Tổ Ấm Quây Quần', 'Newborn & Gia đình', 'Ánh đèn nhà ấm cúng, khử nhiễu mịn và giữ chiều sâu tự nhiên cho ảnh sinh hoạt.', '#cfb091',
    { temperature: 10, contrast: 6, highlights: -20, shadows: 18, colorDensity: 14, filmPrint: 24, denoise: 16, glow: 12 },
    { rgb: FILM_TOE }),
  proLook('nb_pure_memory', 'Kỷ Niệm Đen Trắng Êm', 'Newborn & Gia đình', 'Đen trắng dịu nhẹ giàu cảm xúc cho bàn tay bé, nụ cười gia đình và ảnh bầu.', '#949494',
    { exposure: 0.1, contrast: 8, highlights: -18, shadows: 20, saturation: -100, fade: 12, glow: 10, grain: 10 },
    { rgb: FILM_TOE }),
]
