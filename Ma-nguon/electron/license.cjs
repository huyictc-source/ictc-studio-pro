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

const TRIAL_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000
const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const KEY_SIGN_SECRET = 'ICTC-PRO-2026-KEY::STUDIO-SIGN-V1'
const TRIAL_SIGN_SECRET = 'ICTC-TRIAL-2026::HWID-GUARD-V1'

function computeKeyCheck(seg1, seg2) {
  const input = `${KEY_SIGN_SECRET}:${seg1}-${seg2}`
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul((h2 + c) ^ (h1 >>> 13), 0x85ebca6b) >>> 0
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 0x85ebca6b) >>> 0
  h2 = Math.imul(h2 ^ (h2 >>> 15), 0xc2b2ae35) >>> 0
  let out = ''
  let v = (h1 ^ h2) >>> 0
  for (let i = 0; i < 4; i++) {
    out += KEY_ALPHABET[(v >>> (i * 5)) & 31]
  }
  return out
}

function isValidSignedKey(key) {
  const m = /^ICTC-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})$/.exec(key)
  if (!m) return false
  return computeKeyCheck(m[1], m[2]) === m[3]
}

function signTrial(hwid, startedAt, lastSeenAt) {
  return crypto
    .createHmac('sha256', TRIAL_SIGN_SECRET)
    .update(`${hwid}|${startedAt}|${lastSeenAt}`)
    .digest('hex')
    .slice(0, 32)
}

function trialStorePath(app) {
  return path.join(app.getPath('userData'), 'ictc-trial.json')
}

function readOrInitTrial(app, hwid) {
  const file = trialStorePath(app)
  const now = Date.now()
  try {
    if (fs.existsSync(file)) {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'))
      const startedAt = Number(data.startedAt)
      const lastSeenAt = Number(data.lastSeenAt)
      const valid =
        data.hwid === hwid &&
        Number.isFinite(startedAt) &&
        Number.isFinite(lastSeenAt) &&
        data.sig === signTrial(hwid, startedAt, lastSeenAt)
      if (!valid) {
        return { startedAt: 0, lastSeenAt: now, endsAt: 0, daysLeft: 0, active: false, expired: true, tampered: true }
      }
      // Guard against system clock rollback (> 2 hours)
      const clockRolledBack = now + 2 * 60 * 60 * 1000 < lastSeenAt
      const effectiveNow = Math.max(now, lastSeenAt)
      if (effectiveNow > lastSeenAt) {
        const next = { hwid, startedAt, lastSeenAt: effectiveNow, sig: signTrial(hwid, startedAt, effectiveNow) }
        try {
          fs.writeFileSync(file, JSON.stringify(next, null, 2))
        } catch {
          /* ignore */
        }
      }
      const endsAt = startedAt + TRIAL_DAYS * DAY_MS
      const msLeft = clockRolledBack ? 0 : Math.max(0, endsAt - effectiveNow)
      const daysLeft = msLeft > 0 ? Math.ceil(msLeft / DAY_MS) : 0
      return {
        startedAt,
        lastSeenAt: effectiveNow,
        endsAt,
        daysLeft,
        active: msLeft > 0,
        expired: msLeft <= 0,
        tampered: clockRolledBack,
      }
    }
  } catch {
    return { startedAt: 0, lastSeenAt: now, endsAt: 0, daysLeft: 0, active: false, expired: true, tampered: true }
  }

  const init = { hwid, startedAt: now, lastSeenAt: now, sig: signTrial(hwid, now, now) }
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify(init, null, 2))
  } catch {
    /* ignore */
  }
  return {
    startedAt: now,
    lastSeenAt: now,
    endsAt: now + TRIAL_DAYS * DAY_MS,
    daysLeft: TRIAL_DAYS,
    active: true,
    expired: false,
    tampered: false,
  }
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
          requireActivation: parsed.requireActivation !== undefined ? Boolean(parsed.requireActivation) : true,
          offlineGraceDays: Number(parsed.offlineGraceDays) || 14,
        }
      }
    } catch {
      /* try next candidate */
    }
  }
  return { supabaseUrl: '', supabaseAnonKey: '', requireActivation: true, offlineGraceDays: 14 }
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
    const trial = readOrInitTrial(app, hwid)
    let activated = false
    let offlineExpired = false

    if (stored && stored.hwid === hwid && stored.license_key) {
      const lastVerified = Number(stored.verifiedAt || 0)
      const graceMs = cfg.offlineGraceDays * 24 * 60 * 60 * 1000
      const notExpired = !stored.expires_at || new Date(stored.expires_at).getTime() > Date.now()
      offlineExpired = serverConfigured && Date.now() - lastVerified > graceMs
      const keyValid = serverConfigured || isValidSignedKey(stored.license_key)
      activated = keyValid && notExpired && !offlineExpired
    }

    const trialActive = !activated && trial.active
    const trialExpired = !activated && trial.expired

    return {
      activated,
      locked: cfg.requireActivation && !activated && trialExpired,
      trialActive,
      trialExpired,
      trialDaysLeft: activated ? 0 : trial.daysLeft,
      trialEndsAt: activated ? null : trial.endsAt ? new Date(trial.endsAt).toISOString() : null,
      trialTotalDays: TRIAL_DAYS,
      serverConfigured,
      offlineExpired,
      hwid,
      machineName,
      appVersion,
      license: stored && activated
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
      if (!isValidSignedKey(key)) {
        return {
          ok: false,
          error: 'Mã bản quyền không đúng hoặc chưa được cấp phép. Vui lòng mua bản Pro chính thức để nhận Key hợp lệ.',
        }
      }
      writeStoredLicense(app, {
        license_key: key,
        customer_name: 'Khách hàng Pro',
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
