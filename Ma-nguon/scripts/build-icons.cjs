const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright')

const root = path.resolve(__dirname, '..')
const svgPath = path.join(root, 'icon.svg')
const pngPath = path.join(root, 'icon.png')
const icoPath = path.join(root, 'icon.ico')

const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256]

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
    for (const size of ICO_SIZES) {
      await page.setViewportSize({ width: size, height: size })
      await page.setContent(
        `<!doctype html><html><body style="margin:0;padding:0;background:transparent;overflow:hidden;width:${size}px;height:${size}px"><div style="width:${size}px;height:${size}px">${svg.replace(/width="512" height="512"/, `width="${size}" height="${size}"`)}</div></body></html>`,
      )
      const buf = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } })
      icoEntries.push({ size, data: buf })
    }
    fs.writeFileSync(icoPath, buildIco(icoEntries))
    console.log(`Generated ${pngPath} (${png512.length} bytes) and ${icoPath} (${icoEntries.length} sizes)`)
  } finally {
    await browser.close()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
