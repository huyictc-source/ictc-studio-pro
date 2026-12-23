/**
 * Regenerates the README screenshots.
 *
 *   npx playwright install chromium   # once
 *   npm run dev                       # in another shell
 *   node docs/screenshots.mjs --local
 *
 * Without `--local` it shoots the deployed editor, which is what the published
 * README should reflect.
 *
 * The screenshots are taken by driving the real interface — clicking a preset,
 * dragging the wheels, adding a point to the curve — rather than writing state
 * in by hand, so what ends up in the image is what the application does. That
 * is also why this file is committed: a screenshot drifts from the interface it
 * claims to show, and the only defence is being able to take it again in one
 * command.
 *
 * The sample picture is generated here rather than committed, for the same
 * reason the test fixtures are (see tests/fixtures.ts) and one more: this
 * repository is MIT, so anything embedded in the README travels with it. A
 * generated image carries nobody's licence and is not a photograph of anyone.
 */
import { chromium } from 'playwright'
import { readFile, writeFile, unlink } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const DOCS = dirname(fileURLToPath(import.meta.url))
const LOCAL = process.argv.includes('--local')
const URL = LOCAL ? 'http://localhost:5173/' : 'https://brianmojena.github.io/iris/'

// 2100px keeps it crisp on a retina display; the WebP pass below is what keeps
// three screenshots at a quarter of a megabyte instead of eighteen.
const OUTPUT_WIDTH = 2100
const QUALITY = 0.86

/**
 * A sunset over water, built to give the editor something real to chew on: a
 * wide luminance range for the histogram and waveform, saturated and varied
 * hues for the vectorscope and the wheels, smooth gradients for the curves, and
 * regions separated cleanly by colour for the secondaries' qualifiers.
 */
function drawSample(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d')

  // mulberry32, same as the tests use: seeded, so the picture is identical on
  // every machine and a regenerated screenshot differs only where the UI did.
  let seed = 0x9e3779b9
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) >>> 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  const horizon = height * 0.62

  // Sky: deep blue overhead down to gold at the horizon.
  const sky = c.createLinearGradient(0, 0, 0, horizon)
  sky.addColorStop(0.0, '#12224a')
  sky.addColorStop(0.32, '#3b4f86')
  sky.addColorStop(0.58, '#9a6f84')
  sky.addColorStop(0.8, '#e2895f')
  sky.addColorStop(1.0, '#f7c25c')
  c.fillStyle = sky
  c.fillRect(0, 0, width, horizon)

  // Sun and its halo.
  const sunX = width * 0.7
  const sunY = horizon - height * 0.055
  const halo = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, height * 0.42)
  halo.addColorStop(0.0, 'rgba(255,246,214,0.95)')
  halo.addColorStop(0.1, 'rgba(255,214,140,0.70)')
  halo.addColorStop(0.35, 'rgba(255,168,92,0.28)')
  halo.addColorStop(1.0, 'rgba(255,140,70,0)')
  c.fillStyle = halo
  c.fillRect(0, 0, width, horizon)
  c.fillStyle = '#fffaf0'
  c.beginPath()
  c.arc(sunX, sunY, height * 0.035, 0, Math.PI * 2)
  c.fill()

  // Clouds: flattened overlapping ellipses, blurred as a group. Without the
  // blur each one reads as a separate circle and the sky comes out as bokeh.
  const cloud = (cx, cy, w, h, alpha, tint) => {
    c.save()
    c.filter = `blur(${(h * 0.55).toFixed(1)}px)`
    c.fillStyle = tint.replace('ALPHA', String(alpha))
    for (let i = 0; i < 22; i++) {
      const t = rnd()
      const taper = 1 - Math.abs(t - 0.5) * 1.6 // thinner towards the ends
      if (taper <= 0) continue
      c.beginPath()
      c.ellipse(
        cx + (t - 0.5) * 2 * w,
        cy + (rnd() - 0.5) * h * 0.9,
        w * (0.1 + rnd() * 0.22),
        h * taper * (0.5 + rnd() * 0.7),
        0, 0, Math.PI * 2,
      )
      c.fill()
    }
    c.restore()
  }
  cloud(width * 0.26, height * 0.19, width * 0.22, height * 0.03, 0.34, 'rgba(226,206,228,ALPHA)')
  cloud(width * 0.63, height * 0.12, width * 0.26, height * 0.024, 0.26, 'rgba(200,192,232,ALPHA)')
  cloud(width * 0.78, height * 0.33, width * 0.2, height * 0.02, 0.4, 'rgba(255,198,152,ALPHA)')
  cloud(width * 0.14, height * 0.41, width * 0.17, height * 0.017, 0.32, 'rgba(255,180,134,ALPHA)')

  // Ridges: three layers, each one lighter and bluer than the one behind it.
  const ridge = (baseY, amp, fill, steps) => {
    c.fillStyle = fill
    c.beginPath()
    c.moveTo(0, height)
    c.lineTo(0, baseY)
    for (let x = 0; x <= width; x += width / steps) {
      c.lineTo(x, baseY + (rnd() - 0.5) * amp)
    }
    c.lineTo(width, height)
    c.closePath()
    c.fill()
  }
  ridge(horizon - height * 0.145, height * 0.085, '#7e6f8f', 16)
  ridge(horizon - height * 0.08, height * 0.06, '#544a6b', 22)
  ridge(horizon - height * 0.022, height * 0.03, '#2e2a44', 30)

  // Water.
  const water = c.createLinearGradient(0, horizon, 0, height)
  water.addColorStop(0.0, '#c98a5e')
  water.addColorStop(0.18, '#8a6a86')
  water.addColorStop(0.6, '#2b3358')
  water.addColorStop(1.0, '#131a34')
  c.fillStyle = water
  c.fillRect(0, horizon, width, height - horizon)

  // The sun's reflection, widening as it comes forward. Hard edges read as
  // rectangles, so the bands are rounded and slightly blurred.
  c.save()
  c.filter = `blur(${(height * 0.0022).toFixed(2)}px)`
  for (let i = 0; i < 170; i++) {
    const t = i / 170
    const spread = (0.015 + t * 0.17) * width
    const alpha = Math.pow(1 - t, 1.6) * 0.34 * (0.4 + rnd() * 0.6)
    const w = spread * (0.3 + rnd() * 0.7)
    const h = Math.max(1.5, height * 0.0028 * (0.6 + rnd()))
    c.fillStyle = `rgba(255,208,146,${alpha.toFixed(3)})`
    c.beginPath()
    c.roundRect(sunX - w / 2 + (rnd() - 0.5) * spread * 0.6, horizon + t * (height - horizon), w, h, h / 2)
    c.fill()
  }
  c.restore()

  // A little grain, so it does not read as a flat gradient.
  const img = c.getImageData(0, 0, width, height)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 9
    d[i] = Math.max(0, Math.min(255, d[i] + n))
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n))
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n))
  }
  c.putImageData(img, 0, 0)
  return canvas
}

const browser = await chromium.launch({
  headless: true,
  // No GPU on a headless run, same fallback the test suite uses.
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({
  viewport: { width: 1680, height: 1000 },
  deviceScaleFactor: 2,
})

await page.goto(URL, { waitUntil: 'networkidle' })

// Feed the picture through the hidden file input — the same path the "choose a
// file" button uses.
await page.evaluate(async (draw) => {
  const canvas = new Function('return ' + draw)()(2400, 1600)
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'))
  const dt = new DataTransfer()
  dt.items.add(new File([blob], 'sunset.png', { type: 'image/png' }))
  const input = document.querySelector('input[type=file]')
  input.files = dt.files
  input.dispatchEvent(new Event('change', { bubbles: true }))
}, drawSample.toString())
await page.waitForTimeout(4000)

const tab = (name) => page.locator('.tabs__tab', { hasText: name }).first()

/** Drags a wheel's disc, found by its label. */
async function dragWheel(label, dx, dy) {
  const at = await page.evaluate((label) => {
    const title = [...document.querySelectorAll('*')].find(
      (e) => e.children.length === 0 && e.textContent.trim() === label,
    )
    const disc = title && [...title.parentElement.querySelectorAll('*')].find((e) => {
      const r = e.getBoundingClientRect()
      return r.width > 80 && Math.abs(r.width - r.height) < 4
    })
    if (!disc) return null
    const r = disc.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  }, label)
  if (!at) throw new Error(`wheel not found: ${label}`)
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  await page.mouse.move(at.x + dx, at.y + dy, { steps: 12 })
  await page.mouse.up()
  await page.waitForTimeout(500)
}

/** Drags a slider's thumb, found by its label. */
async function dragSlider(label, dx) {
  const at = await page.evaluate((label) => {
    const el = [...document.querySelectorAll('.slider')].find(
      (s) => s.querySelector('.slider__label')?.textContent.trim() === label,
    )
    const thumb = el?.querySelector('.slider__thumb')
    if (!thumb) return null
    const r = thumb.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  }, label)
  if (!at) throw new Error(`slider not found: ${label}`)
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  await page.mouse.move(at.x + dx, at.y, { steps: 10 })
  await page.mouse.up()
  await page.waitForTimeout(400)
}

const shots = []

// 1. The editor: a preset applied, scopes floating over the picture.
await tab('Adjust').click()
await page.locator('.chip', { hasText: 'Punchy' }).first().click()
await page.waitForTimeout(1200)
await page.keyboard.press('s')
await page.waitForTimeout(2500)
shots.push('editor')
await page.screenshot({ path: join(DOCS, 'editor.png') })

// 2. Grading: wheels pushed apart and an S-curve.
await page.keyboard.press('s')
await page.waitForTimeout(600)
await tab('Color').click()
await page.waitForTimeout(900)
await dragWheel('Shadows', -26, 16)
await dragWheel('Highlights', 24, -14)
const plot = await page.locator('.curve__plot').first().boundingBox()
for (const [fx, fy, dy] of [[0.32, 0.72, 6], [0.7, 0.3, -6]]) {
  await page.mouse.move(plot.x + plot.width * fx, plot.y + plot.height * fy)
  await page.mouse.down()
  await page.mouse.move(plot.x + plot.width * fx, plot.y + plot.height * fy + dy, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(400)
}
await page.waitForTimeout(800)
shots.push('grading')
await page.screenshot({ path: join(DOCS, 'grading.png') })

// 3. A secondary: an elliptical window with its feather ring, brightened inside.
await page.locator('button', { hasText: 'Selective' }).first().click()
await page.waitForTimeout(700)
// The add control is a "+"; its text lives in the aria-label.
await page.locator('[aria-label="Add a selective correction"]').first().click()
await page.waitForTimeout(1600)
await page.getByRole('button', { name: 'Ellipse', exact: true }).first().click()
await page.waitForTimeout(1200)
await dragSlider('Exposure', 34)
await page.waitForTimeout(1200)
// The panel scrolls itself to the correction and cuts the first label in half.
await page.evaluate(() => {
  const scroll = document.querySelector('.panel__scroll')
  const win = [...document.querySelectorAll('.group__title')].find(
    (e) => e.textContent.trim().toLowerCase() === 'window',
  )
  if (scroll && win) {
    scroll.scrollTop += win.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 16
  }
})
await page.waitForTimeout(600)
shots.push('selective')
await page.screenshot({ path: join(DOCS, 'selective.png') })

// Down-scale and re-encode to WebP in the browser, so this needs no image
// tooling installed. A full-resolution PNG is around 6 MB; this lands near 100 KB.
await page.goto('about:blank')
for (const name of shots) {
  const png = join(DOCS, `${name}.png`)
  const buf = await readFile(png)
  const out = await page.evaluate(
    async ({ dataUrl, width, quality }) => {
      const img = new Image()
      img.src = dataUrl
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = Math.round(img.naturalHeight * (width / img.naturalWidth))
      const c = canvas.getContext('2d')
      c.imageSmoothingQuality = 'high'
      c.drawImage(img, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', quality))
      const bytes = new Uint8Array(await blob.arrayBuffer())
      let s = ''
      for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
      return btoa(s)
    },
    { dataUrl: 'data:image/png;base64,' + buf.toString('base64'), width: OUTPUT_WIDTH, quality: QUALITY },
  )
  const webp = Buffer.from(out, 'base64')
  await writeFile(join(DOCS, `${name}.webp`), webp)
  await unlink(png)
  console.log(`docs/${name}.webp  ${(webp.length / 1024).toFixed(0)} KB`)
}

await browser.close()
