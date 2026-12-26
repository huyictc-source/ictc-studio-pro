const { app, BrowserWindow, Menu, session, dialog, ipcMain, shell } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const crypto = require('node:crypto')
const { spawn } = require('node:child_process')
const { createLicenseManager } = require('./license.cjs')
const { createUpdater } = require('./updater.cjs')
const { readLightroomCatalog } = require('./lrcatReader.cjs')

const log = (message) => {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true })
    fs.appendFileSync(
      path.join(app.getPath('userData'), 'startup.log'),
      `${new Date().toISOString()} ${message}\n`,
    )
  } catch {
    /* ignore log write failure */
  }
}

app.setName('ICTC Studio Pro')
let win
let activeAiProc = null
let hotWatcher = null
let hotFolderPath = null
const hotSeen = new Set()
const APP_VERSION = '4.2.0'
const HOT_EXT = /\.(jpe?g|png|webp|heic|heif|cr2|cr3|nef|arw|dng|raf|orf|rw2|pef|srw)$/i

function stopHotWatcher() {
  if (hotWatcher) {
    try {
      hotWatcher.close()
    } catch {
      /* ignore */
    }
    hotWatcher = null
  }
  hotFolderPath = null
  hotSeen.clear()
}

function registerHotFolderIpc() {
  ipcMain.handle('ictc:hotfolder-start', async () => {
    const res = await dialog.showOpenDialog(win, {
      title: 'Chọn thư mục Chụp Trực Tiếp (Hot Folder / Tether)',
      properties: ['openDirectory'],
    })
    if (res.canceled || !res.filePaths?.[0]) return { active: Boolean(hotFolderPath), folder: hotFolderPath }
    stopHotWatcher()
    const folder = res.filePaths[0]
    hotFolderPath = folder
    try {
      for (const name of fs.readdirSync(folder)) hotSeen.add(name.toLowerCase())
    } catch {
      /* ignore initial scan error */
    }

    const pending = new Map()
    hotWatcher = fs.watch(folder, (_eventType, filename) => {
      if (!filename || !HOT_EXT.test(filename)) return
      const key = filename.toLowerCase()
      if (hotSeen.has(key)) return
      if (pending.has(key)) clearTimeout(pending.get(key))
      // Wait 650ms so the camera / FTP client finishes flushing the file to disk
      pending.set(
        key,
        setTimeout(() => {
          pending.delete(key)
          if (!hotFolderPath) return
          const fullPath = path.join(folder, filename)
          try {
            if (!fs.existsSync(fullPath)) return
            const stat = fs.statSync(fullPath)
            if (!stat.isFile() || stat.size < 512) return
            hotSeen.add(key)
            const bytes = new Uint8Array(fs.readFileSync(fullPath))
            if (win && !win.isDestroyed()) {
              win.webContents.send('ictc:hotfolder-file', { name: filename, bytes })
            }
          } catch {
            /* file may still be locked; next event will pick it up */
          }
        }, 650),
      )
    })
    return { active: true, folder }
  })

  ipcMain.handle('ictc:hotfolder-stop', () => {
    stopHotWatcher()
    return { active: false, folder: null }
  })

  ipcMain.handle('ictc:lrcat-import', async () => {
    const res = await dialog.showOpenDialog(win, {
      title: 'Chọn tệp Catalog Lightroom Classic (.lrcat — Chỉ đọc, không sửa file gốc)',
      filters: [{ name: 'Lightroom Catalog (*.lrcat)', extensions: ['lrcat'] }],
      properties: ['openFile'],
    })
    if (res.canceled || !res.filePaths?.[0]) return { ok: false, canceled: true }
    return readLightroomCatalog(res.filePaths[0])
  })
}
const licenseManager = createLicenseManager(app, APP_VERSION)
const updater = createUpdater(app, APP_VERSION)

/** Resolves the ai-engine folder next to SAC-Studio.exe (packaged) or inside Ma-nguon (dev). */
function resolveAiDir() {
  const packagedDir = path.join(path.dirname(app.getPath('exe')), 'ai-engine')
  const devDir = path.join(__dirname, '..', 'ai-engine')
  if (fs.existsSync(packagedDir)) return packagedDir
  if (fs.existsSync(devDir)) return devDir
  return app.isPackaged ? packagedDir : devDir
}

function findAiBinary(aiDir) {
  const candidates = [
    'realesrgan-ncnn-vulkan.exe',
    'upscayl-bin.exe',
    'realesrgan-ncnn-vulkan',
  ]
  for (const name of candidates) {
    const full = path.join(aiDir, name)
    if (fs.existsSync(full)) return { path: full, name }
  }
  return null
}

function scanAiModels(aiDir) {
  const modelsDir = path.join(aiDir, 'models')
  if (!fs.existsSync(modelsDir)) return { modelsDir, models: [] }
  const files = fs.readdirSync(modelsDir)
  const bins = new Set(
    files.filter((f) => f.toLowerCase().endsWith('.bin')).map((f) => f.slice(0, -4)),
  )
  const models = files
    .filter((f) => f.toLowerCase().endsWith('.param'))
    .map((f) => f.slice(0, -6))
    .filter((name) => bins.has(name))
    .sort()
  return { modelsDir, models }
}

function registerAiIpc() {
  ipcMain.handle('sac:ai-status', () => {
    const aiDir = resolveAiDir()
    const binary = findAiBinary(aiDir)
    const { modelsDir, models } = scanAiModels(aiDir)
    return {
      ready: Boolean(binary && models.length > 0),
      hasBinary: Boolean(binary),
      binaryName: binary?.name ?? null,
      aiDir,
      modelsDir,
      models,
    }
  })

  ipcMain.handle('sac:ai-open-folder', async () => {
    const aiDir = resolveAiDir()
    fs.mkdirSync(path.join(aiDir, 'models'), { recursive: true })
    await shell.openPath(aiDir)
    return aiDir
  })

  ipcMain.handle('sac:ai-cancel', () => {
    if (activeAiProc) {
      try {
        activeAiProc.kill('SIGTERM')
      } catch {
        /* already exited */
      }
      activeAiProc = null
      return true
    }
    return false
  })

  ipcMain.handle('sac:ai-upscale', async (_event, payload) => {
    if (activeAiProc) throw new Error('Đang có tác vụ AI chạy. Hãy chờ hoàn tất hoặc hủy.')
    const aiDir = resolveAiDir()
    const binary = findAiBinary(aiDir)
    const { modelsDir, models } = scanAiModels(aiDir)
    if (!binary) {
      throw new Error('Chưa tìm thấy bộ chạy realesrgan-ncnn-vulkan.exe trong thư mục ai-engine.')
    }

    const model = String(payload?.model ?? '')
    if (!models.includes(model)) {
      throw new Error(`Không tìm thấy mô hình AI "${model}" trong thư mục models.`)
    }

    const scale = payload?.scale === 2 ? 2 : 4
    const tileSize = [0, 100, 200, 400].includes(Number(payload?.tileSize))
      ? Number(payload.tileSize)
      : 0
    const rawBytes = payload?.bytes
    if (!rawBytes || !(rawBytes instanceof Uint8Array) || rawBytes.byteLength === 0) {
      throw new Error('Dữ liệu ảnh đầu vào không hợp lệ.')
    }

    const id = crypto.randomUUID()
    const inPath = path.join(os.tmpdir(), `sac-ai-${id}-in.png`)
    const outPath = path.join(os.tmpdir(), `sac-ai-${id}-out.png`)

    try {
      fs.writeFileSync(inPath, Buffer.from(rawBytes))

      const args = [
        '-i',
        inPath,
        '-o',
        outPath,
        '-s',
        String(scale),
        '-m',
        modelsDir,
        '-n',
        model,
        '-f',
        'png',
      ]
      if (tileSize > 0) args.push('-t', String(tileSize))

      await new Promise((resolve, reject) => {
        const proc = spawn(binary.path, args, {
          cwd: aiDir,
          shell: false,
          windowsHide: true,
        })
        activeAiProc = proc
        let stderrBuf = ''

        const parseProgress = (chunk) => {
          const text = chunk.toString('utf8')
          stderrBuf += text
          const matches = text.matchAll(/(\d{1,3}(?:\.\d+)?)\s*%/g)
          for (const m of matches) {
            const pct = Math.max(0, Math.min(100, Number(m[1])))
            if (win && !win.isDestroyed()) {
              win.setProgressBar(pct / 100)
              win.webContents.send('sac:ai-progress', { percent: pct })
            }
          }
        }

        proc.stderr?.on('data', parseProgress)
        proc.stdout?.on('data', parseProgress)
        proc.on('error', (err) => {
          activeAiProc = null
          if (win && !win.isDestroyed()) win.setProgressBar(-1)
          reject(new Error(`Không khởi chạy được bộ AI: ${err.message}`))
        })
        proc.on('close', (code, signal) => {
          activeAiProc = null
          if (win && !win.isDestroyed()) win.setProgressBar(-1)
          if (signal) {
            reject(new Error('Đã hủy xử lý AI.'))
            return
          }
          if (code !== 0) {
            const detail = stderrBuf.trim().split(/\r?\n/).slice(-3).join(' | ')
            reject(new Error(`Bộ xử lý AI dừng với mã ${code}${detail ? `: ${detail}` : ''}`))
            return
          }
          resolve()
        })
      })

      if (!fs.existsSync(outPath)) {
        throw new Error('Bộ xử lý AI không tạo ra tệp ảnh đầu ra.')
      }
      const outBytes = new Uint8Array(fs.readFileSync(outPath))
      return { bytes: outBytes }
    } finally {
      for (const f of [inPath, outPath]) {
        try {
          if (fs.existsSync(f)) fs.unlinkSync(f)
        } catch {
          /* ignore temp cleanup error */
        }
      }
    }
  })
}

const locked = app.requestSingleInstanceLock()
if (!locked) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore()
      win.show()
      win.focus()
    }
  })
  app.whenReady().then(() => {
    log('ready')
    registerAiIpc()
    registerHotFolderIpc()
    ipcMain.handle('ictc:license-status', () => licenseManager.getStatus())
    ipcMain.handle('ictc:license-activate', (_e, key) => licenseManager.activate(key))
    ipcMain.handle('ictc:license-deactivate', () => licenseManager.deactivate())
    ipcMain.handle('ictc:license-refresh', () => licenseManager.refreshOnline())
    ipcMain.handle('ictc:track-event', (_e, p) => licenseManager.trackEvent(p?.eventType, p?.meta))
    ipcMain.handle('ictc:update-check', () => updater.checkForUpdates())
    ipcMain.handle('ictc:update-download', (_e, payload) =>
      updater.downloadAndInstallUpdate(payload, (progress) => {
        if (win && !win.isDestroyed()) {
          win.setProgressBar(progress.percent >= 100 ? -1 : progress.percent / 100)
          win.webContents.send('ictc:update-progress', progress)
        }
      }),
    )
    ipcMain.handle('ictc:update-open-releases', (_e, url) => updater.openReleasesPage(url))
    // Non-blocking startup verification & heartbeat
    void licenseManager.refreshOnline().then(() => licenseManager.trackEvent('app_open'))
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) =>
      callback(false),
    )
    session.defaultSession.setPermissionCheckHandler(() => false)
    session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
      callback({ cancel: !/^(file:|data:|blob:|devtools:)/.test(details.url) })
    })
    session.defaultSession.on('will-download', (_event, item) => {
      item.setSaveDialogOptions({
        title: 'Lưu ảnh hoặc bộ ảnh ICTC Studio Pro',
        defaultPath: path.join(app.getPath('downloads'), item.getFilename()),
      })
      if (win && !win.isDestroyed()) win.setProgressBar(0.2)
      item.once('done', (_e, state) => {
        if (win && !win.isDestroyed()) win.setProgressBar(-1)
        if (state === 'interrupted') {
          dialog.showErrorBox(
            'Không lưu được ảnh',
            'Hãy kiểm tra đường dẫn và dung lượng trống.',
          )
        }
      })
    })
    win = new BrowserWindow({
      width: 1500,
      height: 980,
      minWidth: 1000,
      minHeight: 680,
      show: false,
      title: `ICTC Studio Pro v${APP_VERSION}`,
      backgroundColor: '#0b0d12',
      icon: path.join(__dirname, '../icon.ico'),
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
        spellcheck: false,
      },
    })
    Menu.setApplicationMenu(null)
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (event, url) => {
      if (!url.startsWith('file:')) event.preventDefault()
    })
    win.webContents.on('did-fail-load', (_e, code, message, url) =>
      log(`load failed ${code} ${message} ${url}`),
    )
    win.webContents.on('did-finish-load', () => log('page loaded'))
    win.webContents.on('render-process-gone', () =>
      dialog.showErrorBox(
        'Cần mở lại ảnh',
        'Bộ xử lý ảnh đã dừng. Hãy mở lại ứng dụng; ảnh gốc không bị thay đổi.',
      ),
    )
    win.once('ready-to-show', () => {
      log('window ready')
      win.show()
    })
    win.loadFile(path.join(__dirname, '../dist/index.html')).catch((error) =>
      log(`loadFile ${error.message}`),
    )
  })
  app.on('window-all-closed', () => {
    stopHotWatcher()
    if (activeAiProc) {
      try {
        activeAiProc.kill('SIGTERM')
      } catch {
        /* ignore */
      }
      activeAiProc = null
    }
    app.quit()
  })
}
