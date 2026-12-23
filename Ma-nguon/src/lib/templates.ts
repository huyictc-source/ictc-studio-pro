/**
 * ICTC Studio Pro — 12 Pro Templates, Art Frames & Editorial Layouts Engine.
 * Renders crisp print/social-ready compositions locally on HTMLCanvasElement.
 */

export interface ProTemplate {
  id: string
  name: string
  category: 'Triển lãm & Phim' | 'Tạp chí & Điện ảnh' | 'Cưới & Kỷ yếu' | 'Mạng xã hội'
  defaultTitle: string
  defaultSubtitle: string
  defaultMeta: string
}

export const PRO_TEMPLATES: ProTemplate[] = [
  {
    id: 'gallery_white',
    name: 'Khung Triển Lãm Trắng',
    category: 'Triển lãm & Phim',
    defaultTitle: 'ICTC GALLERY EDITION',
    defaultSubtitle: 'Fine Art Photography',
    defaultMeta: '35mm · f/2.0 · 1/250s · ISO 100',
  },
  {
    id: 'instant_frame',
    name: 'Ảnh Lấy Liền Cổ Điển',
    category: 'Triển lãm & Phim',
    defaultTitle: 'Ký ức mùa thu',
    defaultSubtitle: 'ICTC Instant Archive',
    defaultMeta: '2026',
  },
  {
    id: 'film_35mm',
    name: 'Khung Phim 35mm',
    category: 'Triển lãm & Phim',
    defaultTitle: 'ICTC 400 · FRAME 24A',
    defaultSubtitle: 'ANALOG ARCHIVE',
    defaultMeta: '24A',
  },
  {
    id: 'museum_dark',
    name: 'Khung Bảo Tàng Tối',
    category: 'Triển lãm & Phim',
    defaultTitle: 'EXHIBITION PRINT',
    defaultSubtitle: 'ICTC Studio Pro',
    defaultMeta: 'Edition 01 / 10',
  },
  {
    id: 'editorial_cover',
    name: 'Bìa Tạp Chí Thời Trang',
    category: 'Tạp chí & Điện ảnh',
    defaultTitle: 'ATELIER',
    defaultSubtitle: 'THE NEW MODERN PORTRAIT ISSUE',
    defaultMeta: 'WINTER 2026 · VOL. 12',
  },
  {
    id: 'cinema_scope',
    name: 'Khung Điện Ảnh 2.39:1',
    category: 'Tạp chí & Điện ảnh',
    defaultTitle: '“Ánh sáng giữ lại khoảnh khắc không bao giờ lặp lại.”',
    defaultSubtitle: 'A FILM BY ICTC STUDIO',
    defaultMeta: '2.39:1 ANAMORPHIC',
  },
  {
    id: 'lookbook_minimal',
    name: 'Lookbook Tối Giản',
    category: 'Tạp chí & Điện ảnh',
    defaultTitle: 'COLLECTION 01',
    defaultSubtitle: 'Timeless silhouettes & natural light',
    defaultMeta: 'ICTC LOOKBOOK',
  },
  {
    id: 'wedding_card',
    name: 'Thiệp Cưới Save The Date',
    category: 'Cưới & Kỷ yếu',
    defaultTitle: 'Save The Date',
    defaultSubtitle: 'Minh Anh & Hoàng Nam',
    defaultMeta: '20 · 12 · 2026 · HÀ NỘI',
  },
  {
    id: 'wedding_album',
    name: 'Bìa Album Cưới Sang Trọng',
    category: 'Cưới & Kỷ yếu',
    defaultTitle: 'OUR STORY',
    defaultSubtitle: 'Forever & Always',
    defaultMeta: 'WEDDING COLLECTION',
  },
  {
    id: 'yearbook_card',
    name: 'Thẻ Kỷ Yếu Thanh Xuân',
    category: 'Cưới & Kỷ yếu',
    defaultTitle: 'CLASS OF 2026',
    defaultSubtitle: 'Những năm tháng rực rỡ nhất',
    defaultMeta: '12A1 · THANH XUÂN',
  },
  {
    id: 'social_45',
    name: 'Khung Mạng Xã Hội 4:5',
    category: 'Mạng xã hội',
    defaultTitle: 'SHOT ON STUDIO',
    defaultSubtitle: 'ICTC Color Science',
    defaultMeta: '50mm · f/1.8 · ISO 200',
  },
  {
    id: 'product_card',
    name: 'Thẻ Sản Phẩm Chuyên Nghiệp',
    category: 'Mạng xã hội',
    defaultTitle: 'NEW ARRIVAL',
    defaultSubtitle: 'Phiên bản giới hạn · Chất lượng cao cấp',
    defaultMeta: 'ICTC COMMERCIAL',
  },
]

export interface TemplateRenderOptions {
  templateId: string
  title: string
  subtitle: string
  meta: string
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const ir = img.width / Math.max(img.height, 1)
  const dr = dw / Math.max(dh, 1)
  let sx = 0
  let sy = 0
  let sw = img.width
  let sh = img.height
  if (ir > dr) {
    sw = img.height * dr
    sx = (img.width - sw) / 2
  } else {
    sh = img.width / dr
    sy = (img.height - sh) / 2
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)
}

export function renderTemplateComposition(
  photo: HTMLCanvasElement,
  options: TemplateRenderOptions,
): HTMLCanvasElement {
  const out = document.createElement('canvas')
  const ctx = out.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  const base = Math.max(1200, Math.min(2400, Math.max(photo.width, photo.height)))
  const { templateId, title, subtitle, meta } = options

  if (templateId === 'gallery_white' || templateId === 'museum_dark') {
    const isDark = templateId === 'museum_dark'
    const pad = Math.round(base * 0.08)
    const bottomExtra = Math.round(base * 0.13)
    out.width = photo.width + pad * 2
    out.height = photo.height + pad * 2 + bottomExtra
    ctx.fillStyle = isDark ? '#111317' : '#f7f6f2'
    ctx.fillRect(0, 0, out.width, out.height)

    // Subtle hairline mat border
    ctx.strokeStyle = isDark ? '#2a2f38' : '#dcdad2'
    ctx.lineWidth = Math.max(2, Math.round(base * 0.002))
    ctx.strokeRect(pad - 4, pad - 4, photo.width + 8, photo.height + 8)
    ctx.drawImage(photo, pad, pad)

    const textY = pad + photo.height + Math.round(bottomExtra * 0.45)
    ctx.fillStyle = isDark ? '#eef1f6' : '#1b1d21'
    ctx.textAlign = 'center'
    ctx.font = `600 ${Math.round(base * 0.022)}px "Segoe UI", sans-serif`
    ctx.fillText(title, out.width / 2, textY)

    ctx.fillStyle = isDark ? '#8b95a5' : '#6c727f'
    ctx.font = `400 ${Math.round(base * 0.014)}px "Segoe UI", sans-serif`
    ctx.fillText(`${subtitle}  ·  ${meta}`, out.width / 2, textY + Math.round(base * 0.032))
    return out
  }

  if (templateId === 'instant_frame') {
    const side = Math.round(base * 0.065)
    const bottom = Math.round(base * 0.22)
    const sq = Math.min(photo.width, photo.height)
    out.width = sq + side * 2
    out.height = sq + side + bottom
    ctx.fillStyle = '#faf9f5'
    ctx.fillRect(0, 0, out.width, out.height)
    drawImageCover(ctx, photo, side, side, sq, sq)

    ctx.fillStyle = '#22252b'
    ctx.textAlign = 'center'
    ctx.font = `italic 600 ${Math.round(sq * 0.042)}px Georgia, serif`
    ctx.fillText(title, out.width / 2, side + sq + Math.round(bottom * 0.48))
    ctx.fillStyle = '#757b85'
    ctx.font = `400 ${Math.round(sq * 0.022)}px "Segoe UI", sans-serif`
    ctx.fillText(`${subtitle} · ${meta}`, out.width / 2, side + sq + Math.round(bottom * 0.74))
    return out
  }

  if (templateId === 'film_35mm') {
    const rail = Math.round(photo.height * 0.13)
    const side = Math.round(photo.width * 0.04)
    out.width = photo.width + side * 2
    out.height = photo.height + rail * 2
    ctx.fillStyle = '#0d0e10'
    ctx.fillRect(0, 0, out.width, out.height)
    ctx.drawImage(photo, side, rail)

    // Sprocket holes top & bottom
    const holeW = Math.round(rail * 0.36)
    const holeH = Math.round(rail * 0.48)
    const step = Math.round(holeW * 2.1)
    ctx.fillStyle = '#1e2127'
    for (let x = Math.round(step * 0.4); x < out.width - holeW; x += step) {
      ctx.fillRect(x, Math.round(rail * 0.24), holeW, holeH)
      ctx.fillRect(x, out.height - rail + Math.round(rail * 0.28), holeW, holeH)
    }

    ctx.fillStyle = '#e5a94c'
    ctx.font = `700 ${Math.round(rail * 0.2)}px Consolas, monospace`
    ctx.textAlign = 'left'
    ctx.fillText(title, side, Math.round(rail * 0.2))
    ctx.textAlign = 'right'
    ctx.fillText(`${subtitle}  ▸ ${meta}`, out.width - side, out.height - Math.round(rail * 0.08))
    return out
  }

  if (templateId === 'cinema_scope') {
    const w = base
    const h = Math.round(w * 0.5625) // 16:9 frame with 2.39:1 bars
    const barH = Math.round(h * 0.135)
    out.width = w
    out.height = h
    ctx.fillStyle = '#060709'
    ctx.fillRect(0, 0, w, h)
    drawImageCover(ctx, photo, 0, barH, w, h - barH * 2)

    ctx.fillStyle = '#f3f4f6'
    ctx.textAlign = 'center'
    ctx.font = `italic 400 ${Math.round(w * 0.022)}px Georgia, serif`
    ctx.fillText(title, w / 2, h - Math.round(barH * 0.45))

    ctx.fillStyle = '#9ca3af'
    ctx.font = `600 ${Math.round(w * 0.011)}px "Segoe UI", sans-serif`
    ctx.fillText(`${subtitle}  ·  ${meta}`, w / 2, Math.round(barH * 0.56))
    return out
  }

  if (templateId === 'editorial_cover' || templateId === 'wedding_album') {
    const w = Math.round(base * 0.8)
    const h = base
    out.width = w
    out.height = h
    drawImageCover(ctx, photo, 0, 0, w, h)

    // Subtle top & bottom readability gradient
    const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.34)
    topGrad.addColorStop(0, 'rgba(0,0,0,0.52)')
    topGrad.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = topGrad
    ctx.fillRect(0, 0, w, h * 0.34)

    const botGrad = ctx.createLinearGradient(0, h * 0.68, 0, h)
    botGrad.addColorStop(0, 'rgba(0,0,0,0)')
    botGrad.addColorStop(1, 'rgba(0,0,0,0.62)')
    ctx.fillStyle = botGrad
    ctx.fillRect(0, h * 0.68, w, h * 0.32)

    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.font = `700 ${Math.round(w * 0.125)}px Georgia, serif`
    ctx.fillText(title, w / 2, Math.round(h * 0.155))

    ctx.font = `600 ${Math.round(w * 0.026)}px "Segoe UI", sans-serif`
    ctx.fillText(subtitle, w / 2, Math.round(h * 0.89))

    ctx.fillStyle = 'rgba(255,255,255,0.78)'
    ctx.font = `500 ${Math.round(w * 0.018)}px "Segoe UI", sans-serif`
    ctx.fillText(meta, w / 2, Math.round(h * 0.935))
    return out
  }

  if (templateId === 'wedding_card' || templateId === 'yearbook_card' || templateId === 'lookbook_minimal') {
    const w = Math.round(base * 0.8)
    const h = base
    const pad = Math.round(w * 0.075)
    const imgH = Math.round(h * 0.68)
    out.width = w
    out.height = h
    ctx.fillStyle = templateId === 'lookbook_minimal' ? '#f4f3ef' : '#ffffff'
    ctx.fillRect(0, 0, w, h)

    drawImageCover(ctx, photo, pad, pad, w - pad * 2, imgH)

    ctx.strokeStyle = '#d4d8df'
    ctx.lineWidth = 2
    ctx.strokeRect(pad - 6, pad - 6, w - pad * 2 + 12, imgH + 12)

    const textStart = pad + imgH + Math.round((h - pad - imgH) * 0.34)
    ctx.fillStyle = '#181b21'
    ctx.textAlign = 'center'
    ctx.font = `600 ${Math.round(w * 0.056)}px Georgia, serif`
    ctx.fillText(title, w / 2, textStart)

    ctx.fillStyle = '#4b5563'
    ctx.font = `500 ${Math.round(w * 0.028)}px "Segoe UI", sans-serif`
    ctx.fillText(subtitle, w / 2, textStart + Math.round(w * 0.056))

    ctx.fillStyle = '#8b95a5'
    ctx.font = `600 ${Math.round(w * 0.02)}px "Segoe UI", sans-serif`
    ctx.fillText(meta, w / 2, textStart + Math.round(w * 0.105))
    return out
  }

  // social_45 or product_card (4:5 ratio)
  const w = Math.round(base * 0.8)
  const h = base
  const pad = Math.round(w * 0.055)
  const footerH = Math.round(h * 0.14)
  out.width = w
  out.height = h
  ctx.fillStyle = templateId === 'product_card' ? '#121418' : '#ffffff'
  ctx.fillRect(0, 0, w, h)
  drawImageCover(ctx, photo, pad, pad, w - pad * 2, h - pad - footerH)

  const midY = h - Math.round(footerH * 0.56)
  ctx.fillStyle = templateId === 'product_card' ? '#f1f3f8' : '#14171d'
  ctx.textAlign = 'left'
  ctx.font = `700 ${Math.round(w * 0.032)}px "Segoe UI", sans-serif`
  ctx.fillText(title, pad, midY)

  ctx.fillStyle = templateId === 'product_card' ? '#939cad' : '#64748b'
  ctx.font = `400 ${Math.round(w * 0.021)}px "Segoe UI", sans-serif`
  ctx.fillText(subtitle, pad, midY + Math.round(w * 0.038))

  ctx.textAlign = 'right'
  ctx.fillStyle = '#3b82f6'
  ctx.font = `600 ${Math.round(w * 0.02)}px "Segoe UI", sans-serif`
  ctx.fillText(meta, w - pad, midY + Math.round(w * 0.015))
  return out
}
