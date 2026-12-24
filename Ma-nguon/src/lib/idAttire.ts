/**
 * Procedural Studio ID Photo Attire Renderer (100% original vector/Canvas2D).
 * Draws crisp, formal collars, lapels, ties and subtle fabric shading
 * directly onto the ID photo canvas with user-adjustable position & scale.
 */

export type IdAttireId =
  | 'none'
  | 'men_suit_black'
  | 'men_suit_navy'
  | 'men_shirt_white'
  | 'women_suit_black'
  | 'women_shirt_white'
  | 'women_aodai_white'

export interface IdAttireOption {
  id: IdAttireId
  name: string
  swatch: string
}

export const ID_ATTIRES: IdAttireOption[] = [
  { id: 'none', name: 'Giữ áo gốc', swatch: 'transparent' },
  { id: 'men_suit_black', name: 'Vest Nam Đen', swatch: '#181a20' },
  { id: 'men_suit_navy', name: 'Vest Nam Navy', swatch: '#1c2b48' },
  { id: 'men_shirt_white', name: 'Sơ mi Nam Trắng', swatch: '#f1f5f9' },
  { id: 'women_suit_black', name: 'Vest Nữ Công Sở', swatch: '#22252e' },
  { id: 'women_shirt_white', name: 'Sơ mi Nữ Trắng', swatch: '#f8fafc' },
  { id: 'women_aodai_white', name: 'Áo Dài Trắng', swatch: '#fffdf9' },
]

export interface IdAttireTransform {
  attire: IdAttireId
  offsetY: number // -25..25 (% of canvas height)
  scale: number // 70..130 (%)
}

/**
 * Composites a clean formal studio garment over the lower shoulder/neck area
 * of an ID photo canvas. Anchored proportionally to standard ID head framing.
 */
export function drawIdAttire(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: IdAttireTransform,
): void {
  if (opts.attire === 'none') return

  const cx = w * 0.5
  const s = (opts.scale / 100) * (w / 300)
  const neckY = h * (0.64 + opts.offsetY / 100)

  ctx.save()
  ctx.translate(cx, neckY)
  ctx.scale(s, s)

  const isMen =
    opts.attire === 'men_suit_black' ||
    opts.attire === 'men_suit_navy' ||
    opts.attire === 'men_shirt_white'
  const isSuit =
    opts.attire === 'men_suit_black' ||
    opts.attire === 'men_suit_navy' ||
    opts.attire === 'women_suit_black'
  const isAoDai = opts.attire === 'women_aodai_white'

  const shoulderW = isMen ? 168 : 148
  const neckW = isMen ? 44 : 36
  const bodyBottom = 260

  // Soft natural neck drop shadow so collar blends realistically onto skin
  const neckShadow = ctx.createRadialGradient(0, 10, neckW * 0.3, 0, 12, neckW * 1.4)
  neckShadow.addColorStop(0, 'rgba(20, 14, 10, 0.28)')
  neckShadow.addColorStop(1, 'rgba(20, 14, 10, 0)')
  ctx.fillStyle = neckShadow
  ctx.beginPath()
  ctx.ellipse(0, 12, neckW * 1.35, 22, 0, 0, Math.PI * 2)
  ctx.fill()

  // 1. Base Shirt / Ao Dai Silhouette
  const shirtGrad = ctx.createLinearGradient(-shoulderW, 0, shoulderW, bodyBottom)
  if (isAoDai) {
    shirtGrad.addColorStop(0, '#eef1f6')
    shirtGrad.addColorStop(0.5, '#ffffff')
    shirtGrad.addColorStop(1, '#e6eaf2')
  } else {
    shirtGrad.addColorStop(0, '#e8edf4')
    shirtGrad.addColorStop(0.5, '#fbfcfe')
    shirtGrad.addColorStop(1, '#dfe5ef')
  }

  ctx.fillStyle = shirtGrad
  ctx.beginPath()
  ctx.moveTo(-neckW, 0)
  ctx.quadraticCurveTo(-shoulderW * 0.65, 16, -shoulderW, 56)
  ctx.lineTo(-shoulderW - 24, bodyBottom)
  ctx.lineTo(shoulderW + 24, bodyBottom)
  ctx.lineTo(shoulderW, 56)
  ctx.quadraticCurveTo(shoulderW * 0.65, 16, neckW, 0)
  if (isAoDai) {
    // High Mandarin Ao Dai collar
    ctx.lineTo(neckW + 2, -16)
    ctx.quadraticCurveTo(0, -4, -neckW - 2, -16)
    ctx.closePath()
  } else {
    // Open collar V-neck cutout so user's real neck shows naturally
    ctx.quadraticCurveTo(0, isMen ? 34 : 44, -neckW, 0)
    ctx.closePath()
  }
  ctx.fill()

  // Ao Dai collar trim & raglan shoulder seams
  if (isAoDai) {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(-neckW, -14)
    ctx.quadraticCurveTo(0, -2, neckW, -14)
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(-neckW * 0.9, 6)
    ctx.quadraticCurveTo(-shoulderW * 0.55, 68, -shoulderW * 0.72, 160)
    ctx.moveTo(neckW * 0.9, 6)
    ctx.quadraticCurveTo(shoulderW * 0.55, 68, shoulderW * 0.72, 160)
    ctx.stroke()
    ctx.restore()
    return
  }

  // 2. Crisp Shirt Collar Flaps
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)'
  ctx.lineWidth = 1.4
  // Left collar
  ctx.beginPath()
  ctx.moveTo(-neckW, -2)
  ctx.lineTo(-neckW - 14, 18)
  ctx.lineTo(isMen ? -10 : -16, isMen ? 38 : 46)
  ctx.lineTo(0, isMen ? 24 : 36)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  // Right collar
  ctx.beginPath()
  ctx.moveTo(neckW, -2)
  ctx.lineTo(neckW + 14, 18)
  ctx.lineTo(isMen ? 10 : 16, isMen ? 38 : 46)
  ctx.lineTo(0, isMen ? 24 : 36)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  // Shirt center placket & subtle buttons (when wearing shirt only)
  if (!isSuit) {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(0, isMen ? 26 : 38)
    ctx.lineTo(0, bodyBottom)
    ctx.stroke()
    ctx.fillStyle = 'rgba(148, 163, 184, 0.65)'
    for (const by of [56, 98, 140]) {
      ctx.beginPath()
      ctx.arc(0, by, 2.4, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
    return
  }

  // 3. Men's Tie (for Men's Suits)
  if (isMen) {
    const tieDark = opts.attire === 'men_suit_navy' ? '#6e1d2a' : '#1e3a5f'
    const tieLight = opts.attire === 'men_suit_navy' ? '#9e2a3b' : '#2d5385'
    const tieGrad = ctx.createLinearGradient(-12, 24, 14, 160)
    tieGrad.addColorStop(0, tieLight)
    tieGrad.addColorStop(1, tieDark)
    ctx.fillStyle = tieGrad
    // Tie knot
    ctx.beginPath()
    ctx.moveTo(-10, 22)
    ctx.lineTo(10, 22)
    ctx.lineTo(7, 38)
    ctx.lineTo(-7, 38)
    ctx.closePath()
    ctx.fill()
    // Tie blade
    ctx.beginPath()
    ctx.moveTo(-7, 38)
    ctx.lineTo(7, 38)
    ctx.lineTo(15, 165)
    ctx.lineTo(0, 186)
    ctx.lineTo(-15, 165)
    ctx.closePath()
    ctx.fill()
  }

  // 4. Tailored Suit Jacket & Lapels
  const jacketBase =
    opts.attire === 'men_suit_navy'
      ? ['#24375c', '#16223b']
      : opts.attire === 'women_suit_black'
        ? ['#2b2f3a', '#181a21']
        : ['#252830', '#12141a']
  const suitGrad = ctx.createLinearGradient(-shoulderW, 0, shoulderW, bodyBottom)
  suitGrad.addColorStop(0, jacketBase[0])
  suitGrad.addColorStop(0.5, jacketBase[1])
  suitGrad.addColorStop(1, '#0e1016')

  const vDepth = isMen ? 148 : 136
  ctx.fillStyle = suitGrad
  // Left jacket half
  ctx.beginPath()
  ctx.moveTo(-neckW - 4, 2)
  ctx.quadraticCurveTo(-shoulderW * 0.65, 16, -shoulderW, 56)
  ctx.lineTo(-shoulderW - 24, bodyBottom)
  ctx.lineTo(0, bodyBottom)
  ctx.lineTo(0, vDepth)
  ctx.lineTo(-neckW - 4, 2)
  ctx.closePath()
  ctx.fill()

  // Right jacket half
  ctx.beginPath()
  ctx.moveTo(neckW + 4, 2)
  ctx.quadraticCurveTo(shoulderW * 0.65, 16, shoulderW, 56)
  ctx.lineTo(shoulderW + 24, bodyBottom)
  ctx.lineTo(0, bodyBottom)
  ctx.lineTo(0, vDepth)
  ctx.lineTo(neckW + 4, 2)
  ctx.closePath()
  ctx.fill()

  // Crisp Suit Lapels with subtle satin highlight edge
  ctx.fillStyle = opts.attire === 'men_suit_navy' ? '#2c426e' : '#2d313d'
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
  ctx.lineWidth = 1.2
  // Left lapel
  ctx.beginPath()
  ctx.moveTo(-neckW - 4, 2)
  ctx.lineTo(-neckW - 32, 54)
  ctx.lineTo(-neckW - 18, 64)
  ctx.lineTo(-neckW - 34, 82)
  ctx.lineTo(0, vDepth)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  // Right lapel
  ctx.beginPath()
  ctx.moveTo(neckW + 4, 2)
  ctx.lineTo(neckW + 32, 54)
  ctx.lineTo(neckW + 18, 64)
  ctx.lineTo(neckW + 34, 82)
  ctx.lineTo(0, vDepth)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  ctx.restore()
}
