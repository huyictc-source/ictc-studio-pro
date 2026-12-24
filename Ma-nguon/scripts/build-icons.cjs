const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright')

const root = path.resolve(__dirname, '..')
const svgPath = path.join(root, 'icon.svg')
const pngPath = path.join(root, 'icon.png')
const icoPath = path.join(root, 'icon.ico')

const BMP_SIZES = [16, 24, 32, 48, 64, 128]

/**
 * Encodes raw top-down RGBA pixels into a Win32 32-bit BGRA DIB (BITMAPINFOHEADER + bottom-up BGRA + AND mask)
 * required by NSIS, Windows Explorer Desktop/Start Menu shortcuts and legacy shell icon extractors.
 */
function encodeBmpDibEntry(rgba, size) {
  const headerSize = 40
  const xorBytes = size * size * 4
  const andRowStride = Math.ceil(size / 32) * 4
  const andBytes = andRowStride * size
  const buf = Buffer.alloc(headerSize + xorBytes + andBytes)

  // BITMAPINFOHEADER
  buf.writeUInt32LE(headerSize, 0) // biSize
  buf.writeInt32LE(size, 4) // biWidth
  buf.writeInt32LE(size * 2, 8) // biHeight (doubled for XOR + AND masks in ICO spec)
  buf.writeUInt16LE(1, 12) // biPlanes
  buf.writeUInt16LE(32, 14) // biBitCount (32-bit BGRA)
  buf.writeUInt32LE(0, 16) // biCompression (BI_RGB)
  buf.writeUInt32LE(xorBytes + andBytes, 20) // biSizeImage

  // Bottom-up BGRA pixel data
  let dst = headerSize
  for (let y = size - 1; y >= 0; y--) {
    for (let x = 0; x < size; x++) {
      const src = (y * size + x) * 4
      buf[dst++] = rgba[src + 2] // B
      buf[dst++] = rgba[src + 1] // G
      buf[dst++] = rgba[src + 0] // R
      buf[dst++] = rgba[src + 3] // A
    }
  }

  // Bottom-up 1-bit AND transparency mask (1 = transparent, 0 = opaque)
  const andBase = headerSize + xorBytes
  for (let y = size - 1; y >= 0; y--) {
    const rowOff = andBase + (size - 1 - y) * andRowStride
    for (let x = 0; x < size; x++) {
      const a = rgba[(y * size + x) * 4 + 3]
      if (a < 16) {
        buf[rowOff + (x >> 3)] |= 0x80 >> (x & 7)
      }
    }
  }

  return buf
}

function buildIco(entries) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // type: ICO
  header.writeUInt16LE(entries.length, 4)

  const dir = Buffer.alloc(entries.length * 16)
  let offset = 6 + dir.length

  entries.forEach(({ size, data }, i) => {
    const pos = i * 16
    dir.writeUInt8(size >= 256 ? 0 : size, pos + 0)
    dir.writeUInt8(size >= 256 ? 0 : size, pos + 1)
    dir.writeUInt8(0, pos + 2)
    dir.writeUInt8(0, pos + 3)
    dir.writeUInt16LE(1, pos + 4) // color planes
    dir.writeUInt16LE(32, pos + 6) // bits per pixel
    dir.writeUInt32LE(data.length, pos + 8)
    dir.writeUInt32LE(offset, pos + 12)
    offset += data.length
  })

  return Buffer.concat([header, dir, ...entries.map((e) => e.data)])
}

async function main() {
  const svg = fs.readFileSync(svgPath, 'utf8')
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  const browser = await chromium.launch({
    executablePath: fs.existsSync(edgePath) ? edgePath : undefined,
    headless: true,
  })
  try {
    const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 })
    await page.setContent(
      `<!doctype html><html><body style="margin:0;padding:0;background:transparent;overflow:hidden;width:512px;height:512px">${svg}</body></html>`,
    )
    const png512 = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: 512, height: 512 } })
    fs.writeFileSync(pngPath, png512)

    const icoEntries = []

    // 1. Classic 32-bit BGRA BMP/DIB frames for 16..128px (100% NSIS & Win32 Explorer compatible)
    const dataUrl = `data:image/png;base64,${png512.toString('base64')}`
    for (const size of BMP_SIZES) {
      const rgba = await page.evaluate(
        async ({ url, sz }) => {
          const img = new Image()
          img.src = url
          await img.decode()
          const c = document.createElement('canvas')
          c.width = sz
          c.height = sz
          const ctx = c.getContext('2d')
          ctx.imageSmoothingEnabled = true
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(img, 0, 0, sz, sz)
          return Array.from(ctx.getImageData(0, 0, sz, sz).data)
        },
        { url: dataUrl, sz: size },
      )
      icoEntries.push({ size, data: encodeBmpDibEntry(Uint8Array.from(rgba), size) })
    }

    // 2. High-DPI 256x256 PNG frame (Windows Vista/10/11 large tile standard)
    await page.setViewportSize({ width: 256, height: 256 })
    await page.setContent(
      `<!doctype html><html><body style="margin:0;padding:0;background:transparent;overflow:hidden;width:256px;height:256px"><div style="width:256px;height:256px">${svg.replace(/width="512" height="512"/, 'width="256" height="256"')}</div></body></html>`,
    )
    const png256 = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: 256, height: 256 } })
    icoEntries.push({ size: 256, data: png256 })

    fs.writeFileSync(icoPath, buildIco(icoEntries))
    console.log(`Generated Win32 Hybrid ICO (${BMP_SIZES.length} BMP + 1 PNG 256px) -> ${icoPath}`)
  } finally {
    await browser.close()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
