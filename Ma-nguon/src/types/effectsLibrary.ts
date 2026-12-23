import type { Adjustments } from './adjustments'

export type FxCategory = 'Trong trẻo' | 'Ánh sáng' | 'Chất phim' | 'Chi tiết' | 'Chân dung'

export interface CreativeFx {
  id: string
  name: string
  category: FxCategory
  desc: string
  patch: Partial<Adjustments>
}

export const FX_RESET_PATCH: Partial<Adjustments> = {
  dehaze: 0,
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
}

/**
 * 32 stackable optical, luminous & studio FX presets.
 * Featured first: 12 dedicated "Trong trẻo" (Clear / Airy / Luminous) effects.
 * Applying an FX preserves your active curves, calibration, HSL and 3D LUT.
 */
export const CREATIVE_FX: CreativeFx[] = [
  // =========================================================================
  // 1. TRONG TRẺO — CLEAR, LUMINOUS & AIRY FX (12)
  // =========================================================================
  {
    id: 'crystal_pure',
    name: 'Trong Vắt Pha Lê',
    category: 'Trong trẻo',
    desc: 'Khử lớp mù nhẹ, nâng độ trong suốt và sắc nét tinh khiết mà không gắt.',
    patch: { dehaze: 14, clarity: 10, sharpness: 18, glow: 8, whites: 8, highlights: -12 },
  },
  {
    id: 'morning_dew_fx',
    name: 'Sương Sớm Ban Mai',
    category: 'Trong trẻo',
    desc: 'Ánh sáng sớm mềm mại, mở tối thoáng và tỏa lớp glow trong trẻo.',
    patch: { exposure: 0.14, shadows: 20, highlights: -16, glow: 22, fade: 4, clarity: -4 },
  },
  {
    id: 'angel_light_fx',
    name: 'Ánh Sáng Thiên Thần',
    category: 'Trong trẻo',
    desc: 'Tỏa sáng mịn vùng highlight kết hợp nâng sáng viền ảnh bay bổng.',
    patch: { glow: 34, vignette: -26, highlights: -14, shadows: 16, texture: -8 },
  },
  {
    id: 'clear_sunlight',
    name: 'Nắng Mai Mịn Màng',
    category: 'Trong trẻo',
    desc: 'Nắng sớm trong veo, dịu vùng cháy sáng và giữ làn da tươi sáng.',
    patch: { exposure: 0.12, highlights: -20, shadows: 18, glow: 18, halation: 10, sharpness: 10 },
  },
  {
    id: 'studio_pure_white',
    name: 'Trắng Sạch Studio',
    category: 'Trong trẻo',
    desc: 'Nền trắng sáng sạch không ám màu, chi tiết sắc nét cho ảnh cưới & sản phẩm.',
    patch: { whites: 14, highlights: -14, shadows: 18, dehaze: 8, clarity: 8, sharpness: 18 },
  },
  {
    id: 'airy_sky_fx',
    name: 'Mây Trời Thoáng Đạt',
    category: 'Trong trẻo',
    desc: 'Mở rộng không gian sáng, giữ chi tiết mây trắng và bóng đổ thoáng nhẹ.',
    patch: { exposure: 0.1, highlights: -24, shadows: 24, dehaze: 10, vibrance: 12, glow: 10 },
  },
  {
    id: 'youth_breath_fx',
    name: 'Hơi Thở Thanh Xuân',
    category: 'Trong trẻo',
    desc: 'Trong trẻo tươi tắn kiểu phim học đường: mịn nhẹ, sáng đều và giàu sức sống.',
    patch: { exposure: 0.15, highlights: -18, shadows: 22, vibrance: 12, texture: -6, glow: 16 },
  },
  {
    id: 'muse_backlight',
    name: 'Nàng Thơ Ngược Nắng',
    category: 'Trong trẻo',
    desc: 'Lớp sương sáng bồng bềnh quanh tóc khi chụp ngược nắng chiều.',
    patch: { exposure: 0.16, highlights: -18, shadows: 22, glow: 38, halation: 16, fade: 8 },
  },
  {
    id: 'translucent_skin',
    name: 'Da Sáng Trong Suốt',
    category: 'Trong trẻo',
    desc: 'Kết hợp sáng da nhẹ, mịn lỗ chân lông tự nhiên và lớp glow trong veo.',
    patch: { skinSmooth: 26, skinEven: 22, skinBrighten: 16, skinDeshine: 20, glow: 14 },
  },
  {
    id: 'pure_crisp_fx',
    name: 'Sắc Nét Tinh Khiết',
    category: 'Trong trẻo',
    desc: 'Tăng độ trong và vi chi tiết mắt/tóc/vải mà không làm ảnh bị tối nặng.',
    patch: { dehaze: 12, texture: 12, clarity: 10, sharpness: 22, shadows: 12 },
  },
  {
    id: 'airy_japan_film',
    name: 'Phim Nhật Trong Trẻo',
    category: 'Trong trẻo',
    desc: 'Sáng nhẹ, đen mờ rất êm và hạt phim siêu mịn chuẩn tạp chí Nhật.',
    patch: { exposure: 0.14, highlights: -18, shadows: 18, fade: 10, grain: 8, glow: 14 },
  },
  {
    id: 'clear_wedding_veil',
    name: 'Voan Cưới Tinh Khôi',
    category: 'Trong trẻo',
    desc: 'Giữ từng nếp ren váy cưới trắng tinh, da sáng mịn và ánh sáng mềm.',
    patch: { exposure: 0.14, highlights: -26, shadows: 22, whites: 8, texture: -6, glow: 20 },
  },

  // =========================================================================
  // 2. ÁNH SÁNG — OPTICAL GLOW & BLOOM FX (5)
  // =========================================================================
  {
    id: 'orton_dream',
    name: 'Sương Mờ Mơ Màng',
    category: 'Ánh sáng',
    desc: 'Hiệu ứng Orton Glow mềm mại vùng sáng cho ảnh cưới & phong cảnh.',
    patch: { glow: 46, clarity: -8, fade: 6 },
  },
  {
    id: 'night_halation',
    name: 'Quầng Đèn Đêm',
    category: 'Ánh sáng',
    desc: 'Tạo viền đỏ cam quang học quanh đèn phố và điểm sáng mạnh.',
    patch: { halation: 58, glow: 18, grain: 14 },
  },
  {
    id: 'golden_bloom',
    name: 'Hào Quang Ngược Nắng',
    category: 'Ánh sáng',
    desc: 'Tỏa sáng mịn vùng ngược nắng kèm sương nhẹ đầy cảm xúc.',
    patch: { glow: 38, halation: 24, dehaze: -10, fade: 8 },
  },
  {
    id: 'highkey_halo',
    name: 'Viền Sáng Thiên Thần',
    category: 'Ánh sáng',
    desc: 'Nâng sáng viền ảnh và tỏa ánh sáng dịu kiểu studio trắng.',
    patch: { vignette: -36, glow: 28, fade: 10 },
  },
  {
    id: 'candle_warm_glow',
    name: 'Ánh Nến Ấm Mịn',
    category: 'Ánh sáng',
    desc: 'Làm mềm ánh đèn tiệc tối, khử nhiễu nhẹ và tạo quầng sáng ấm áp.',
    patch: { glow: 26, halation: 18, denoise: 18, highlights: -16 },
  },

  // =========================================================================
  // 3. CHẤT PHIM — ANALOG FILM & RETRO FX (5)
  // =========================================================================
  {
    id: 'film_35mm',
    name: 'Chất Phim 35mm',
    category: 'Chất phim',
    desc: 'Hạt phim mịn vừa phải, đen mờ nhẹ và độ tương phản êm.',
    patch: { grain: 22, fade: 14, halation: 12, vignette: 10 },
  },
  {
    id: 'film_16mm',
    name: 'Chất Phim 16mm Cổ',
    category: 'Chất phim',
    desc: 'Hạt phim dày đặc trưng, viền tối nhẹ và quầng sáng hoài niệm.',
    patch: { grain: 42, fade: 24, halation: 22, vignette: 24 },
  },
  {
    id: 'ccd_flash_fx',
    name: 'Flash Máy Compact',
    category: 'Chất phim',
    desc: 'Độ nổi gắt nhẹ, sáng lóa vùng highlight và viền tối cổ điển.',
    patch: { glow: 24, clarity: 14, grain: 18, vignette: 26 },
  },
  {
    id: 'cinema_vignette',
    name: 'Viền Tối Điện Ảnh',
    category: 'Chất phim',
    desc: 'Tối 4 góc tập trung ánh nhìn vào chủ thể giữa khung hình.',
    patch: { vignette: 38, fade: 8, grain: 10 },
  },
  {
    id: 'yearbook_halo_fx',
    name: 'Hào Quang Kỷ Yếu',
    category: 'Chất phim',
    desc: 'Chất phim nhẹ pha ánh nắng mềm rất hợp ảnh tập thể & sân trường.',
    patch: { glow: 22, halation: 12, fade: 10, grain: 12 },
  },

  // =========================================================================
  // 4. CHI TIẾT — CLARITY, DEHAZE & DENOISE FX (6)
  // =========================================================================
  {
    id: 'crystal_clear',
    name: 'Khử Mù Sắc Nét',
    category: 'Chi tiết',
    desc: 'Xóa lớp sương mờ không khí, tăng độ trong và độ nét ảnh.',
    patch: { dehaze: 24, clarity: 18, sharpness: 22 },
  },
  {
    id: 'atmospheric_mist',
    name: 'Sương Mù Huyền Ảo',
    category: 'Chi tiết',
    desc: 'Tạo lớp không khí sương mờ dịu nhẹ cho rừng núi và sáng sớm.',
    patch: { dehaze: -22, glow: 34, fade: 14 },
  },
  {
    id: 'editorial_punch',
    name: 'Nổi Khối Tạp Chí',
    category: 'Chi tiết',
    desc: 'Tăng vi chi tiết và tương phản trung gian sắc sảo cho thời trang.',
    patch: { texture: 16, clarity: 24, sharpness: 20, dodgeBurn: 22 },
  },
  {
    id: 'ultra_crisp',
    name: 'Sắc Nét Kiến Trúc',
    category: 'Chi tiết',
    desc: 'Đẩy sắc nét chi tiết bề mặt bê tông, kính, nội thất & sản phẩm.',
    patch: { dehaze: 14, texture: 22, clarity: 22, sharpness: 32 },
  },
  {
    id: 'night_clean',
    name: 'Khử Nhiễu Đêm Sạch',
    category: 'Chi tiết',
    desc: 'Giảm nhiễu hạt ISO cao nhưng giữ độ nét viền và ánh đèn.',
    patch: { denoise: 42, sharpness: 16, clarity: 8 },
  },
  {
    id: 'deyellow_indoor',
    name: 'Khử Ám Vàng Đèn',
    category: 'Chi tiết',
    desc: 'Giảm nhanh sắc vàng gắt của đèn trong nhà, giữ ảnh trong trẻo tự nhiên.',
    patch: { temperature: -16, tint: 4, highlights: -14, shadows: 14, dehaze: 6 },
  },

  // =========================================================================
  // 5. CHÂN DUNG — PORTRAIT OPTICAL FX (4)
  // =========================================================================
  {
    id: 'soft_romance',
    name: 'Mềm Mại Lãng Mạn',
    category: 'Chân dung',
    desc: 'Làm dịu bề mặt da, tỏa sáng nhẹ và mềm chuyển vùng ảnh cưới.',
    patch: { texture: -18, glow: 30, fade: 10 },
  },
  {
    id: 'silk_skin',
    name: 'Da Lụa Mịn Nhẹ',
    category: 'Chân dung',
    desc: 'Phủ lớp mịn da giữ lỗ chân lông kết hợp khử bóng dầu nhẹ.',
    patch: { skinSmooth: 36, skinEven: 28, skinDeshine: 26 },
  },
  {
    id: 'studio_sculpt_3d',
    name: 'Tạo Khối Ánh Sáng 3D',
    category: 'Chân dung',
    desc: 'Nhấn vùng sáng/tối Dodge & Burn chuyên sâu cho chân dung studio.',
    patch: { dodgeBurn: 48, clarity: 12, sharpness: 14 },
  },
  {
    id: 'balanced_face_light',
    name: 'Cân Sáng Đều Mặt',
    category: 'Chân dung',
    desc: 'Mở sáng vùng mặt ngược sáng, giảm bóng dầu và làm đều sắc tố da.',
    patch: { shadows: 24, highlights: -18, skinEven: 30, skinDeshine: 28, skinBrighten: 12 },
  },
]

export function scaleFxPatch(fx: CreativeFx, intensityPercent: number): Partial<Adjustments> {
  const factor = Math.max(0, Math.min(1.5, intensityPercent / 100))
  const out: Partial<Adjustments> = {}
  for (const [k, v] of Object.entries(fx.patch) as [keyof Adjustments, number][]) {
    out[k] = k === 'exposure' ? Number((v * factor).toFixed(2)) : Math.round(v * factor)
  }
  return out
}
