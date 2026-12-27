export type PromptCategory =
  | 'Chân dung & Da'
  | 'Ảnh Cưới & Áo Dài'
  | 'Phim Nhựa & Điện Ảnh'
  | 'Phong Cảnh & Du Lịch'
  | 'Cứu Ảnh & Phục Hồi'
  | 'Tăng Nét & Studio'
  | 'Ẩm Thực & Gia Đình'
  | 'Của tôi'

export interface PromptTemplate {
  id: string
  title: string
  category: PromptCategory
  badge: string
  prompt: string
  tags: string[]
  isUser?: boolean
}

export const PROMPT_CATEGORIES: PromptCategory[] = [
  'Chân dung & Da',
  'Ảnh Cưới & Áo Dài',
  'Phim Nhựa & Điện Ảnh',
  'Phong Cảnh & Du Lịch',
  'Cứu Ảnh & Phục Hồi',
  'Tăng Nét & Studio',
  'Ẩm Thực & Gia Đình',
  'Của tôi',
]

export const PROMPT_LIBRARY: PromptTemplate[] = [
  // 1. Chân dung & Da
  {
    id: 'p_korean_clear',
    title: 'Trong Trẻo Hàn Quốc (Da Sáng Khỏe)',
    category: 'Chân dung & Da',
    badge: 'HOT',
    prompt:
      'Làm ảnh trong trẻo Hàn Quốc, nâng sáng khuôn mặt nhẹ, da mịn tự nhiên giữ lỗ chân lông không trắng bệch, giảm bóng dầu, xóa lớp sương mù, tăng độ sáng mắt và tông màu dịu mát thanh xuân.',
    tags: ['hàn quốc', 'trong trẻo', 'da mịn', 'thanh xuân'],
  },
  {
    id: 'p_natural_dslr_portrait',
    title: 'Chân Dung Máy Ảnh DSLR Tự Nhiên',
    category: 'Chân dung & Da',
    badge: 'CHUẨN',
    prompt:
      'Cân bằng sáng tự nhiên chuẩn máy ảnh DSLR, cứu vùng sáng nền, mở vùng tối chủ thể, giữ màu da trung thực khỏe đẹp, tăng nét nhẹ cho mắt và tóc, không hạt phim.',
    tags: ['dslr', 'tự nhiên', 'chân dung', 'cân sáng'],
  },
  {
    id: 'p_group_outdoor',
    title: 'Ảnh Tập Thể / Sự Kiện Ngoại Cảnh',
    category: 'Chân dung & Da',
    badge: 'SỰ KIỆN',
    prompt:
      'Cân sáng đều cho ảnh nhóm đông người ngoại cảnh, chống tối mặt do nền sáng, khử lớp mù nhẹ, tăng sắc nét rõ mặt từng người, màu trang phục tươi tắn trung thực, bảo vệ màu da tự nhiên.',
    tags: ['tập thể', 'sự kiện', 'nhóm', 'ngoại cảnh'],
  },
  {
    id: 'p_nang_tho_backlight',
    title: 'Nàng Thơ Ngược Nắng Bồng Bềnh',
    category: 'Chân dung & Da',
    badge: 'NGHỆ THUẬT',
    prompt:
      'Phong cách nàng thơ ngược nắng ấm áp, nâng sáng khuôn mặt, thêm hiệu ứng glow ánh sáng bồng bềnh mềm mại, màu ấm hoàng hôn nhẹ, da ửng hồng tự nhiên, giữ chi tiết tóc.',
    tags: ['nàng thơ', 'ngược nắng', 'glow', 'ấm áp'],
  },
  {
    id: 'p_beauty_retouch',
    title: 'Chân Dung Beauty Cận Mặt Cao Cấp',
    category: 'Chân dung & Da',
    badge: 'BEAUTY',
    prompt:
      'Làm đẹp chân dung cận mặt kiểu studio beauty: mịn da giữ lỗ chân lông, xóa quầng thâm nhẹ, giảm bóng dầu vùng chữ T, làm sáng tròng mắt, trắng răng tự nhiên, tạo khối ánh sáng nhẹ.',
    tags: ['beauty', 'cận mặt', 'quầng thâm', 'studio'],
  },

  // 2. Ảnh Cưới & Áo Dài
  {
    id: 'p_wedding_fine_art',
    title: 'Ảnh Cưới Fine Art (Bảo Vệ Váy Trắng)',
    category: 'Ảnh Cưới & Áo Dài',
    badge: 'WEDDING',
    prompt:
      'Màu ảnh cưới Fine Art sang trọng tông kem ngà ivory, bảo vệ chi tiết ren váy cưới không cháy sáng, da cô dâu chú rể sáng hồng tự nhiên, ánh sáng mềm mại trong trẻo.',
    tags: ['ảnh cưới', 'fine art', 'váy trắng', 'ivory'],
  },
  {
    id: 'p_ao_dai_tet',
    title: 'Áo Dài Tết & Lễ Hội Rực Rỡ Sang Trọng',
    category: 'Ảnh Cưới & Áo Dài',
    badge: 'ÁO DÀI',
    prompt:
      'Chỉnh ảnh áo dài trong trẻo tươi tắn, tăng độ đậm màu cho tà áo và hoa đào hoa mai mà không làm gắt da, nâng sáng khuôn mặt dịu dàng, khử sương mù, sắc nét chi tiết vải lụa.',
    tags: ['áo dài', 'tết', 'lễ hội', 'tươi tắn'],
  },
  {
    id: 'p_wedding_outdoor_gold',
    title: 'Ảnh Cưới Ngoại Cảnh Nắng Chiều Vàng',
    category: 'Ảnh Cưới & Áo Dài',
    badge: 'HOÀNG HÔN',
    prompt:
      'Ảnh cưới ngoại cảnh nắng chiều vàng ấm lãng mạn, cứu vùng trời sáng, nâng sáng chủ thể ngược sáng, thêm ánh nắng ấm nhẹ và chiều sâu phim điện ảnh, giữ màu da hồng hào.',
    tags: ['cưới ngoại cảnh', 'nắng vàng', 'lãng mạn'],
  },
  {
    id: 'p_prewedding_luxury',
    title: 'Pre-Wedding Châu Âu Sang Trọng',
    category: 'Ảnh Cưới & Áo Dài',
    badge: 'LUXURY',
    prompt:
      'Tông màu tạp chí cưới châu Âu sang trọng, giảm nhẹ độ chói màu xanh lá, sâu vùng tối tinh tế, tạo khối Dodge & Burn, làn da mịn cao cấp giữ chi tiết thật.',
    tags: ['châu âu', 'sang trọng', 'editorial'],
  },

  // 3. Phim Nhựa & Điện Ảnh
  {
    id: 'p_kodak_portra',
    title: 'Phim Nhựa Kodak Portra 400 Ấm Mịn',
    category: 'Phim Nhựa & Điện Ảnh',
    badge: 'KODAK',
    prompt:
      'Giả lập màu phim nhựa Kodak Portra 400: tông ấm vàng mật ong nhẹ, vùng sáng chuyển tiếp êm mượt, màu da cực đẹp, thêm hạt phim mịn nhẹ và độ đậm màu quang học.',
    tags: ['kodak', 'portra', 'phim nhựa', 'ấm'],
  },
  {
    id: 'p_fuji_airy',
    title: 'Phim Nhật Fuji Pro 400H Xanh Trong',
    category: 'Phim Nhựa & Điện Ảnh',
    badge: 'FUJI',
    prompt:
      'Phong cách phim Nhật Bản Fuji Pro 400H nhẹ nhàng thoáng sáng, sắc xanh lá và bầu trời thanh mát, vùng tối hơi nâng nhẹ êm dịu, da sáng trong không ám vàng.',
    tags: ['fuji', 'nhật bản', 'xanh mát', 'airy'],
  },
  {
    id: 'p_cinema_2383',
    title: 'Điện Ảnh Chiếu Rạp (Film Print 2383)',
    category: 'Phim Nhựa & Điện Ảnh',
    badge: 'CINEMA',
    prompt:
      'Chỉnh màu điện ảnh phim chiếu rạp 2383: chiều sâu tương phản mạnh, vùng tối hơi xanh ngọc teal, vùng sáng ấm áp, halation nhẹ, viền tối nhẹ tập trung vào chủ thể.',
    tags: ['điện ảnh', '2383', 'teal orange', 'cinematic'],
  },
  {
    id: 'p_vintage_retro',
    title: 'Hoài Cổ Vintage Sài Gòn / Đà Lạt',
    category: 'Phim Nhựa & Điện Ảnh',
    badge: 'VINTAGE',
    prompt:
      'Màu phim hoài cổ vintage ấm nâu nhẹ kiểu Đà Lạt: nâng nhẹ điểm đen tạo lớp mờ phim matte, giảm bão hòa vừa phải, thêm hạt phim cổ điển nhẹ và ánh sáng dịu.',
    tags: ['vintage', 'hoài cổ', 'đà lạt', 'matte'],
  },
  {
    id: 'p_bw_leica',
    title: 'Đen Trắng Nghệ Thuật Leica Monochrome',
    category: 'Phim Nhựa & Điện Ảnh',
    badge: 'B&W',
    prompt:
      'Chuyển sang ảnh đen trắng nghệ thuật Leica Monochrome: tương phản sâu giàu sắc độ xám, nổi khối ánh sáng mạnh, tăng vi chi tiết rõ nét, thêm hạt phim tinh tế.',
    tags: ['đen trắng', 'monochrome', 'leica', 'nghệ thuật'],
  },

  // 4. Phong Cảnh & Du Lịch
  {
    id: 'p_landscape_hdr',
    title: 'Phong Cảnh Trong Vắt & Mây Trời Nổi Khối',
    category: 'Phong Cảnh & Du Lịch',
    badge: 'HDR PRO',
    prompt:
      'Tối ưu ảnh phong cảnh thiên nhiên trong vắt: khử sương mù mạnh, cứu chi tiết mây trời, bầu trời xanh sâu, tăng vi tương phản và độ nét chi tiết cây cối núi non, màu sắc sống động tự nhiên.',
    tags: ['phong cảnh', 'bầu trời', 'khử mù', 'sắc nét'],
  },
  {
    id: 'p_tropical_forest',
    title: 'Du Lịch Rừng Xanh Nhiệt Đới Sâu Lắng',
    category: 'Phong Cảnh & Du Lịch',
    badge: 'DU LỊCH',
    prompt:
      'Màu du lịch rừng xanh nhiệt đới sang trọng: xanh lá sâu trầm không chói gắt, tăng chiều sâu ánh sáng xuyên tán cây, khử mù không khí, độ đậm màu quang học cao.',
    tags: ['rừng xanh', 'du lịch', 'nhiệt đới'],
  },
  {
    id: 'p_ocean_blue',
    title: 'Biển Xanh Ngọc Bích & Cát Trắng Trong',
    category: 'Phong Cảnh & Du Lịch',
    badge: 'BIỂN',
    prompt:
      'Làm trong màu ảnh du lịch biển: nước biển xanh ngọc bích trong vắt, bầu trời xanh tươi, cứu cháy sáng cát trắng, khử lớp hơi nước mờ, ánh nắng rực rỡ tươi mát.',
    tags: ['biển', 'xanh ngọc', 'mùa hè'],
  },
  {
    id: 'p_golden_sunset',
    title: 'Hoàng Hôn Rực Rỡ Bảo Toàn Chi Tiết',
    category: 'Phong Cảnh & Du Lịch',
    badge: 'SUNSET',
    prompt:
      'Giữ trọn sắc vàng cam lãng mạn của hoàng hôn không cân trắng làm mất màu nắng, cứu vùng mặt trời không cháy gắt, mở nhẹ chi tiết vùng tối tiền cảnh, tăng chiều sâu ấm áp.',
    tags: ['hoàng hôn', 'nắng vàng', 'ấm áp'],
  },

  // 5. Cứu Ảnh & Phục Hồi
  {
    id: 'p_fix_backlit',
    title: 'Cứu Ảnh Ngược Sáng Tối Mặt',
    category: 'Cứu Ảnh & Phục Hồi',
    badge: 'CỨU ẢNH',
    prompt:
      'Cứu ảnh chụp ngược sáng bị tối mặt: nâng mạnh vùng tối và độ sáng khuôn mặt, kéo giảm vùng sáng bầu trời không bị trắng xóa, khử lớp lóa mờ, tăng nét lại cho chủ thể.',
    tags: ['ngược sáng', 'tối mặt', 'cứu sáng'],
  },
  {
    id: 'p_fix_haze',
    title: 'Khử Sương Mù, Lóa Kính & Ảnh Đục',
    category: 'Cứu Ảnh & Phục Hồi',
    badge: 'TRONG VẮT',
    prompt:
      'Xóa sạch lớp sương mù đục trắng trên ảnh: tăng khử sương mù mạnh, neo lại điểm đen sâu sạch, tăng tương phản và vi chi tiết để ảnh trong vắt sắc nét như chụp qua ống kính cao cấp.',
    tags: ['khử mù', 'ảnh đục', 'trong vắt'],
  },
  {
    id: 'p_fix_lowlight',
    title: 'Cứu Ảnh Thiếu Sáng / Chụp Đêm Khử Nhiễu',
    category: 'Cứu Ảnh & Phục Hồi',
    badge: 'CHỤP ĐÊM',
    prompt:
      'Phục hồi ảnh chụp thiếu sáng ban đêm: nâng sáng vừa phải không làm bạc nền đen, khử nhiễu hạt ISO cao mạnh mà vẫn giữ nét cạnh, kiểm soát ánh đèn không cháy lóa.',
    tags: ['thiếu sáng', 'chụp đêm', 'khử nhiễu'],
  },
  {
    id: 'p_fix_wb_indoor',
    title: 'Khử Ám Vàng Đèn / Ám Xanh Trong Nhà',
    category: 'Cứu Ảnh & Phục Hồi',
    badge: 'CÂN TRẮNG',
    prompt:
      'Cân bằng trắng chuẩn xác khử ám màu vàng đèn huỳnh quang trong nhà, trả lại màu trắng trung tính cho tường và áo, giữ màu da sạch tự nhiên không ám xanh.',
    tags: ['cân bằng trắng', 'ám vàng', 'trong nhà'],
  },

  // 6. Tăng Nét & Studio
  {
    id: 'p_remini_crystal',
    title: 'Sắc Nét Pha Lê Kiểu Remini HD',
    category: 'Tăng Nét & Studio',
    badge: 'REMINI HD',
    prompt:
      'Tăng độ sắc nét pha lê chuyên sâu kiểu Remini: tái tạo vi chi tiết mắt, tóc và chất liệu vải, khử nhiễu nền mượt, khử mù nhẹ và tăng độ nổi khối 3D không gây viền trắng.',
    tags: ['remini', 'sắc nét', 'chi tiết', 'hd'],
  },
  {
    id: 'p_vogue_editorial',
    title: 'Tạp Chí Thời Trang Vogue Editorial',
    category: 'Tăng Nét & Studio',
    badge: 'EDITORIAL',
    prompt:
      'Phong cách tạp chí thời trang cao cấp: tương phản gãy gọn, tạo khối Dodge & Burn nổi bật, màu sắc tiết chế sang trọng không quá rực, da mịn giữ kết cấu thật, viền tối nhẹ.',
    tags: ['tạp chí', 'thời trang', 'vogue', 'sang trọng'],
  },
  {
    id: 'p_commercial_clean',
    title: 'Studio Thương Mại Sạch Trong (Sản Phẩm)',
    category: 'Tăng Nét & Studio',
    badge: 'STUDIO',
    prompt:
      'Chỉnh ảnh sản phẩm thương mại sạch sẽ chuyên nghiệp: nền sáng sạch, màu sản phẩm trung thực chính xác, tăng độ sắc nét và vi tương phản bề mặt, không ám màu.',
    tags: ['sản phẩm', 'thương mại', 'sạch trong'],
  },

  // 7. Ẩm Thực & Gia Đình
  {
    id: 'p_food_premium',
    title: 'Ẩm Thực Tươi Ngon & Hấp Dẫn',
    category: 'Ẩm Thực & Gia Đình',
    badge: 'ẨM THỰC',
    prompt:
      'Chỉnh ảnh món ăn ngon mắt chuyên nghiệp: tông ấm nhẹ hấp dẫn, tăng độ đậm màu và độ tươi cho rau củ nước sốt, tăng độ sắc nét bề mặt món ăn, mở sáng nhẹ vùng tối.',
    tags: ['ẩm thực', 'món ăn', 'tươi ngon'],
  },
  {
    id: 'p_family_warm',
    title: 'Gia Đình Ấm Áp Tự Nhiên',
    category: 'Ẩm Thực & Gia Đình',
    badge: 'GIA ĐÌNH',
    prompt:
      'Chỉnh ảnh gia đình ấm áp tự nhiên, sáng đều khuôn mặt mọi người, chỉnh da cực nhẹ giữ nguyên nét tự nhiên của người lớn tuổi và trẻ em, màu sắc hài hòa tươi vui.',
    tags: ['gia đình', 'ấm áp', 'tự nhiên'],
  },
  {
    id: 'p_baby_soft',
    title: 'Em Bé & Newborn Mềm Mại Pastel',
    category: 'Ẩm Thực & Gia Đình',
    badge: 'EM BÉ',
    prompt:
      'Phong cách chụp ảnh em bé mềm mại trong trẻo: ánh sáng dịu nhẹ tông pastel, nâng vùng tối êm, màu da hồng hào tự nhiên không xử lý gắt, glow dịu nhẹ.',
    tags: ['em bé', 'newborn', 'pastel', 'dịu nhẹ'],
  },
]

const USER_PROMPTS_KEY = 'ictc-user-prompts-v1'

export function loadUserPrompts(): PromptTemplate[] {
  try {
    const raw = localStorage.getItem(USER_PROMPTS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (x): x is PromptTemplate =>
        Boolean(x && typeof x.id === 'string' && typeof x.title === 'string' && typeof x.prompt === 'string'),
    )
  } catch {
    return []
  }
}

export function saveUserPrompts(list: PromptTemplate[]): void {
  try {
    localStorage.setItem(USER_PROMPTS_KEY, JSON.stringify(list))
  } catch {
    // ignore storage quota errors
  }
}
