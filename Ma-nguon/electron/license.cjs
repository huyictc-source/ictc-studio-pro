const os = require('node:os')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

/**
 * ICTC Studio Pro — Level 2 License, Hardware ID & Telemetry Engine.
 * Runs in Electron Main Process only; never transmits images or file names.
 */

function computeHwid() {
  const cpus = os.cpus()
  const cpuModel = cpus?.[0]?.model ?? 'unknown-cpu'
  const nets = os.networkInterfaces()
  let mac = ''
  for (const list of Object.values(nets)) {
    for (const iface of list || []) {
      if (!iface.internal && iface.mac && iface.mac !== '00:00:00:00:00:00') {
        mac = iface.mac
        break
      }
    }
    if (mac) break
  }
  const seed = `${os.hostname()}|${os.platform()}|${os.arch()}|${cpuModel}|${mac}`
  return crypto.createHash('sha256').update(seed).digest('hex').slice(0, 32).toUpperCase()
}

function getOsLabel() {
  return `${os.type()} ${os.release()} (${os.arch()})`
}

function loadConfig(app) {
  const candidates = [
    path.join(path.dirname(app.getPath('exe')), 'license-config.json'),
    path.join(__dirname, 'license-config.json'),
  ]
  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
        return {
          supabaseUrl: String(parsed.supabaseUrl || '').trim().replace(/\/$/, ''),
          supabaseAnonKey: String(parsed.supabaseAnonKey || '').trim(),
          requireActivation: Boolean(parsed.requireActivation),
          offlineGraceDays: Number(parsed.offlineGraceDays) || 14,
        }
      }
    } catch {
      /* try next candidate */
    }
  }
  return { supabaseUrl: '', supabaseAnonKey: '', requireActivation: false, offlineGraceDays: 14 }
}

function licenseStorePath(app) {
  return path.join(app.getPath('userData'), 'ictc-license.json')
}

function readStoredLicense(app) {
  try {
    const file = licenseStorePath(app)
    if (!fs.existsSync(file)) return null
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

function writeStoredLicense(app, data) {
  const file = licenseStorePath(app)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(data, null, 2))
}

function clearStoredLicense(app) {
  try {
    const file = licenseStorePath(app)
    if (fs.existsSync(file)) fs.unlinkSync(file)
  } catch {
    /* ignore */
  }
}

async function callSupabaseRpc(cfg, fnName, body) {
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    return { ok: false, unconfigured: true, error: 'Chưa cấu hình máy chủ quản trị Supabase (license-config.json).' }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 7000)
  try {
    const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        apikey: cfg.supabaseAnonKey,
        Authorization: `Bearer ${cfg.supabaseAnonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      return { ok: false, error: `Máy chủ phản hồi lỗi HTTP ${res.status}.` }
    }
    return await res.json()
  } catch (err) {
    return {
      ok: false,
      networkError: true,
      error: err?.name === 'AbortError' ? 'Hết thời gian kết nối máy chủ.' : 'Không có kết nối mạng tới máy chủ bản quyền.',
    }
  } finally {
    clearTimeout(timer)
  }
}

function createLicenseManager(app, appVersion) {
  const hwid = computeHwid()
  const machineName = os.hostname()
  const osInfo = getOsLabel()

  function getStatus() {
    const cfg = loadConfig(app)
    const stored = readStoredLicense(app)
    const serverConfigured = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey)
    let activated = false
    let offlineExpired = false

    if (stored && stored.hwid === hwid && stored.license_key) {
      const lastVerified = Number(stored.verifiedAt || 0)
      const graceMs = cfg.offlineGraceDays * 24 * 60 * 60 * 1000
      const notExpired = !stored.expires_at || new Date(stored.expires_at).getTime() > Date.now()
      offlineExpired = serverConfigured && Date.now() - lastVerified > graceMs
      activated = notExpired && !offlineExpired
    }

    return {
      activated,
      locked: cfg.requireActivation && serverConfigured && !activated,
      serverConfigured,
      offlineExpired,
      hwid,
      machineName,
      appVersion,
      license: stored
        ? {
            licenseKey: stored.license_key,
            customerName: stored.customer_name || '',
            studioName: stored.studio_name || '',
            plan: stored.plan || 'pro',
            expiresAt: stored.expires_at || null,
            devicesUsed: stored.devices_used || 1,
            maxDevices: stored.max_devices || 2,
            verifiedAt: stored.verifiedAt || null,
          }
        : null,
    }
  }

  async function activate(rawKey) {
    const key = String(rawKey || '').trim().toUpperCase()
    if (!/^ICTC-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(key)) {
      return { ok: false, error: 'Định dạng mã không hợp lệ. Mẫu chuẩn: ICTC-XXXX-XXXX-XXXX.' }
    }
    const cfg = loadConfig(app)
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) {
      // Offline local activation mode when no Supabase backend is configured yet
      writeStoredLicense(app, {
        license_key: key,
        customer_name: 'Người dùng nội bộ',
        studio_name: machineName,
        plan: 'pro',
        expires_at: null,
        devices_used: 1,
        max_devices: 2,
        hwid,
        verifiedAt: Date.now(),
      })
      return { ok: true, localOnly: true, status: getStatus() }
    }

    const res = await callSupabaseRpc(cfg, 'activate_license', {
      p_key: key,
      p_hwid: hwid,
      p_machine: machineName,
      p_os: osInfo,
      p_version: appVersion,
    })

    if (!res?.ok) {
      return { ok: false, error: res?.error || 'Kích hoạt bản quyền thất bại.' }
    }

    writeStoredLicense(app, {
      ...res,
      hwid,
      verifiedAt: Date.now(),
    })
    return { ok: true, status: getStatus() }
  }

  async function refreshOnline() {
    const stored = readStoredLicense(app)
    const cfg = loadConfig(app)
    if (!stored?.license_key || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return getStatus()
    const res = await callSupabaseRpc(cfg, 'activate_license', {
      p_key: stored.license_key,
      p_hwid: hwid,
      p_machine: machineName,
      p_os: osInfo,
      p_version: appVersion,
    })
    if (res?.ok) {
      writeStoredLicense(app, { ...res, hwid, verifiedAt: Date.now() })
    } else if (res && !res.networkError && !res.unconfigured) {
      // License was explicitly revoked or expired on server
      clearStoredLicense(app)
    }
    return getStatus()
  }

  function deactivate() {
    clearStoredLicense(app)
    return getStatus()
  }

  async function trackEvent(eventType, meta = {}) {
    const cfg = loadConfig(app)
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) return false
    const stored = readStoredLicense(app)
    await callSupabaseRpc(cfg, 'log_usage_event', {
      p_key: stored?.license_key || '',
      p_hwid: hwid,
      p_event: String(eventType || 'heartbeat').slice(0, 48),
      p_version: appVersion,
      p_meta: meta && typeof meta === 'object' ? meta : {},
    })
    return true
  }

  return { getStatus, activate, refreshOnline, deactivate, trackEvent }
}

module.exports = { createLicenseManager }
