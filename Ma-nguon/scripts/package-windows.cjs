const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const root = path.resolve(__dirname, '..')
const workspaceRoot = path.resolve(root, '..')
const distIndex = path.join(root, 'dist', 'index.html')
if (!fs.existsSync(distIndex)) throw Error('Chạy npm run build trước.')

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const release = path.join(workspaceRoot, 'Chuong-trinh')
const exe = path.join(release, 'ICTC-Studio-Pro.exe')

// Reuse the Electron runtime already present in parent Chuong-trinh or node_modules
let electronDist = null
try {
  const candidate = path.join(path.dirname(require.resolve('electron/package.json')), 'dist')
  if (fs.existsSync(path.join(candidate, 'electron.exe'))) electronDist = candidate
} catch {
  /* try sibling runtime */
}

const parentRuntime = path.resolve(workspaceRoot, '..', 'Chuong-trinh')

if (electronDist) {
  fs.mkdirSync(release, { recursive: true })
  fs.cpSync(electronDist, release, { recursive: true })
  if (fs.existsSync(exe)) fs.unlinkSync(exe)
  fs.renameSync(path.join(release, 'electron.exe'), exe)
} else if (!fs.existsSync(exe) && fs.existsSync(path.join(parentRuntime, 'SAC-Studio.exe'))) {
  fs.mkdirSync(release, { recursive: true })
  for (const entry of fs.readdirSync(parentRuntime)) {
    if (entry === 'resources' || entry === 'ai-engine') continue
    const src = path.join(parentRuntime, entry)
    const dst = path.join(release, entry === 'SAC-Studio.exe' ? 'ICTC-Studio-Pro.exe' : entry)
    fs.cpSync(src, dst, { recursive: true })
  }
} else if (!fs.existsSync(exe)) {
  throw Error('Chưa có runtime Electron để đóng gói bản Portable.')
}

const appRoot = path.join(release, 'resources', 'app')
fs.rmSync(path.join(appRoot, 'dist'), { recursive: true, force: true })
fs.mkdirSync(appRoot, { recursive: true })

for (const name of ['dist', 'electron', 'icon.png', 'icon.ico', 'icon.svg', 'LICENSE', 'THIRD-PARTY-NOTICES.md', 'HUONG-DAN.md']) {
  const src = path.join(root, name)
  if (fs.existsSync(src)) fs.cpSync(src, path.join(appRoot, name), { recursive: true })
}

fs.writeFileSync(
  path.join(appRoot, 'package.json'),
  JSON.stringify(
    {
      name: pkg.name,
      version: pkg.version,
      main: 'electron/main.cjs',
      description: 'ICTC Studio Pro - Local Professional Photo Retouch, ID Photo & Color Studio',
      author: 'ICTC Studio Pro',
      license: 'MIT',
    },
    null,
    2,
  ),
)

const aiModelsDir = path.join(release, 'ai-engine', 'models')
fs.mkdirSync(aiModelsDir, { recursive: true })
const aiGuide = path.join(release, 'ai-engine', 'HUONG-DAN-AI.txt')
if (!fs.existsSync(aiGuide)) {
  fs.writeFileSync(
    aiGuide,
    [
      'ICTC STUDIO PRO — GÓI AI PHÓNG LỚN & PHỤC CHẾ CỤC BỘ (VULKAN NCNN)',
      '',
      '1. Tải bản Windows chính thức "realesrgan-ncnn-vulkan" (BSD-3-Clause / MIT) từ:',
      '   https://github.com/xinntao/Real-ESRGAN/releases',
      '2. Đặt file "realesrgan-ncnn-vulkan.exe" vào thư mục "ai-engine\\" này.',
      '3. Đặt các cặp mô hình (.param và .bin) vào thư mục "ai-engine\\models\\".',
      '4. Mở ICTC Studio Pro -> bấm nút "✦ Phóng lớn AI" -> bấm "Quét lại" để dùng 100% offline.',
      '',
    ].join('\r\n'),
  )
}

// Embed ICTC ecosystem icon & version metadata directly into the Portable EXE
const iconIco = path.join(root, 'icon.ico')
const rceditCandidates = [
  path.join(root, 'node_modules', 'electron-winstaller', 'vendor', 'rcedit.exe'),
  path.join(process.env.LOCALAPPDATA || '', 'electron-builder', 'Cache', 'winCodeSign', '035828231', 'rcedit-x64.exe'),
]
const rceditExe = rceditCandidates.find((p) => p && fs.existsSync(p))
if (rceditExe && fs.existsSync(iconIco)) {
  try {
    execFileSync(
      rceditExe,
      [
        exe,
        '--set-icon',
        iconIco,
        '--set-file-version',
        pkg.version,
        '--set-product-version',
        pkg.version,
        '--set-version-string',
        'ProductName',
        'ICTC Studio Pro',
        '--set-version-string',
        'FileDescription',
        'ICTC Studio Pro — Phần mềm chỉnh màu & hậu kỳ ảnh chuyên nghiệp',
        '--set-version-string',
        'CompanyName',
        'ICTC Ecosystem',
      ],
      { stdio: 'inherit' },
    )
    console.log(`Embedded ICTC icon.ico & v${pkg.version} metadata into ${exe}`)
  } catch (err) {
    console.warn('rcedit icon embed warning:', err instanceof Error ? err.message : err)
  }
}

console.log(`Packaged ${pkg.name} v${pkg.version} -> ${exe}`)
