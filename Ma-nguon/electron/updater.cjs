const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawn } = require('node:child_process')
const { shell } = require('electron')

const DEFAULT_CONFIG = {
  repo: 'huyictc-source/ictc-studio-pro',
  githubToken: '',
  manifestUrl: '',
}

function parseSemver(version) {
  const clean = String(version || '0.0.0').trim().replace(/^v/i, '').split('-')[0]
  const parts = clean.split('.').map((n) => parseInt(n, 10) || 0)
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0]
}

function compareSemver(a, b) {
  const pa = parseSemver(a)
  const pb = parseSemver(b)
  for (let i = 0; i < 3; i++) {
    if (pa[i] > pb[i]) return 1
    if (pa[i] < pb[i]) return -1
  }
  return 0
}

function loadUpdateConfig(app) {
  const candidates = [
    path.join(path.dirname(app.getPath('exe')), 'update-config.json'),
    path.join(__dirname, 'update-config.json'),
  ]
  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
        return {
          repo: String(parsed.repo || DEFAULT_CONFIG.repo).trim(),
          githubToken: String(parsed.githubToken || '').trim(),
          manifestUrl: String(parsed.manifestUrl || '').trim(),
        }
      }
    } catch {
      /* ignore malformed config */
    }
  }
  return { ...DEFAULT_CONFIG }
}

function createUpdater(app, currentVersion) {
  const getConfig = () => loadUpdateConfig(app)

  async function checkForUpdates() {
    const cfg = getConfig()
    const repo = cfg.repo || DEFAULT_CONFIG.repo
    const fallbackUrl = `https://github.com/${repo}/releases`

    try {
      if (cfg.manifestUrl) {
        const res = await fetch(cfg.manifestUrl, {
          headers: { 'User-Agent': `ICTC-Studio-Pro/${currentVersion}` },
        })
        if (!res.ok) throw new Error(`Máy chủ cập nhật phản hồi mã ${res.status}.`)
        const data = await res.json()
        const latestVersion = String(data.version || currentVersion).replace(/^v/i, '')
        return {
          ok: true,
          hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
          currentVersion,
          latestVersion,
          releaseName: String(data.name || `ICTC Studio Pro v${latestVersion}`),
          notes: String(data.notes || ''),
          publishedAt: data.publishedAt || null,
          releaseUrl: String(data.releaseUrl || fallbackUrl),
          downloadUrl: String(data.downloadUrl || ''),
          assetApiUrl: '',
          assetName: String(data.assetName || `ICTC-Studio-Pro-${latestVersion}-win-x64-Setup.exe`),
          assetSize: Number(data.assetSize || 0),
          repo,
        }
      }

      const headers = {
        Accept: 'application/vnd.github+json',
        'User-Agent': `ICTC-Studio-Pro/${currentVersion}`,
      }
      if (cfg.githubToken) {
        headers.Authorization = `Bearer ${cfg.githubToken}`
      }

      const apiUrl = `https://api.github.com/repos/${repo}/releases/latest`
      const res = await fetch(apiUrl, { headers })

      if ((res.status === 404 || res.status === 401 || res.status === 403) && !cfg.githubToken) {
        return {
          ok: false,
          privateRepoBlocked: true,
          currentVersion,
          latestVersion: currentVersion,
          hasUpdate: false,
          repo,
          releaseUrl: fallbackUrl,
          error:
            'Chưa thể kết nối máy chủ cập nhật. Vui lòng kiểm tra kết nối mạng hoặc thử lại sau.',
        }
      }

      if (!res.ok) {
        throw new Error(`Không kiểm tra được bản cập nhật (mã ${res.status}).`)
      }

      const release = await res.json()
      const latestVersion = String(release.tag_name || currentVersion).replace(/^v/i, '')
      const assets = Array.isArray(release.assets) ? release.assets : []
      const exeAsset =
        assets.find((a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.exe')) ||
        null

      return {
        ok: true,
        hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
        currentVersion,
        latestVersion,
        releaseName: String(release.name || `ICTC Studio Pro v${latestVersion}`),
        notes: String(release.body || ''),
        publishedAt: release.published_at || null,
        releaseUrl: String(release.html_url || fallbackUrl),
        downloadUrl: exeAsset?.browser_download_url || '',
        assetApiUrl: exeAsset?.url || '',
        assetName: exeAsset?.name || `ICTC-Studio-Pro-${latestVersion}-win-x64-Setup.exe`,
        assetSize: Number(exeAsset?.size || 0),
        repo,
      }
    } catch (err) {
      return {
        ok: false,
        currentVersion,
        latestVersion: currentVersion,
        hasUpdate: false,
        repo,
        releaseUrl: fallbackUrl,
        error: err instanceof Error ? err.message : 'Không thể kết nối tới máy chủ cập nhật.',
      }
    }
  }

  async function downloadAndInstallUpdate(payload, onProgress) {
    const cfg = getConfig()
    const useApiAsset = Boolean(cfg.githubToken && payload?.assetApiUrl)
    const targetUrl = useApiAsset ? payload.assetApiUrl : payload?.downloadUrl
    if (!targetUrl) {
      throw new Error('Bản phát hành chưa có tệp cài đặt Windows (.exe).')
    }

    const headers = { 'User-Agent': `ICTC-Studio-Pro/${currentVersion}` }
    if (useApiAsset) {
      headers.Authorization = `Bearer ${cfg.githubToken}`
      headers.Accept = 'application/octet-stream'
    }

    const res = await fetch(targetUrl, { headers, redirect: 'follow' })
    if (!res.ok || !res.body) {
      throw new Error(`Tải bộ cài thất bại (HTTP ${res.status}).`)
    }

    const total = Number(res.headers.get('content-length') || payload?.assetSize || 0)
    const safeName = String(payload?.assetName || 'ICTC-Studio-Pro-Setup.exe').replace(
      /[^a-zA-Z0-9._-]/g,
      '_',
    )
    const destPath = path.join(os.tmpdir(), safeName)
    const outStream = fs.createWriteStream(destPath)

    const reader = res.body.getReader()
    let downloaded = 0

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (value) {
          downloaded += value.byteLength
          outStream.write(Buffer.from(value))
          const percent = total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 0
          onProgress?.({ percent, downloaded, total })
        }
      }
      await new Promise((resolve, reject) => {
        outStream.end(() => resolve())
        outStream.on('error', reject)
      })
    } catch (err) {
      outStream.destroy()
      try {
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath)
      } catch {
        /* ignore cleanup error */
      }
      throw err
    }

    onProgress?.({ percent: 100, downloaded, total: total || downloaded })
    try {
      const child = spawn(destPath, [], {
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      })
      child.unref()
    } catch {
      const openErr = await shell.openPath(destPath)
      if (openErr) {
        throw new Error(`Đã tải về ${destPath} nhưng không tự mở được bộ cài: ${openErr}`)
      }
    }

    if (payload?.quitAfterLaunch !== false) {
      setTimeout(() => {
        app.quit()
      }, 650)
    }
    return { ok: true, filePath: destPath }
  }

  async function openReleasesPage(url) {
    const cfg = getConfig()
    const target = url || `https://github.com/${cfg.repo || DEFAULT_CONFIG.repo}/releases`
    if (/^https:\/\//i.test(target)) {
      await shell.openExternal(target)
      return true
    }
    return false
  }

  return {
    checkForUpdates,
    downloadAndInstallUpdate,
    openReleasesPage,
  }
}

module.exports = { createUpdater, compareSemver }
