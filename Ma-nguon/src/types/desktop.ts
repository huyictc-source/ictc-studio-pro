export interface AiStatus {
  ready: boolean
  hasBinary: boolean
  binaryName: string | null
  aiDir: string
  modelsDir: string
  models: string[]
}

export interface AiUpscaleRequest {
  bytes: Uint8Array
  scale: 2 | 4
  model: string
  tileSize: 0 | 100 | 200 | 400
}

export interface LicenseInfo {
  licenseKey: string
  customerName: string
  studioName: string
  plan: string
  expiresAt: string | null
  devicesUsed: number
  maxDevices: number
  verifiedAt: number | null
}

export interface LicenseStatus {
  activated: boolean
  locked: boolean
  trialActive: boolean
  trialExpired: boolean
  trialDaysLeft: number
  trialEndsAt: string | null
  trialTotalDays: number
  serverConfigured: boolean
  offlineExpired: boolean
  hwid: string
  machineName: string
  appVersion: string
  license: LicenseInfo | null
}

export interface UpdateCheckResult {
  ok: boolean
  hasUpdate: boolean
  privateRepoBlocked?: boolean
  currentVersion: string
  latestVersion: string
  releaseName?: string
  notes?: string
  publishedAt?: string | null
  releaseUrl: string
  downloadUrl?: string
  assetApiUrl?: string
  assetName?: string
  assetSize?: number
  repo: string
  error?: string
}

export interface UpdateDownloadRequest {
  downloadUrl?: string
  assetApiUrl?: string
  assetName?: string
  assetSize?: number
  quitAfterLaunch?: boolean
}

export interface UpdateProgress {
  percent: number
  downloaded: number
  total: number
}

export interface LrcatEntry {
  stem: string
  fileName: string
  rating: number
  flag: 'pick' | 'reject' | 'none'
  colorLabel: string
}

export interface LrcatImportResult {
  ok: boolean
  canceled?: boolean
  catalogName?: string
  total?: number
  entries?: LrcatEntry[]
  error?: string
}

export interface SacDesktopBridge {
  getAiStatus: () => Promise<AiStatus>
  runAiUpscale: (payload: AiUpscaleRequest) => Promise<{ bytes: Uint8Array }>
  cancelAiUpscale: () => Promise<boolean>
  openAiFolder: () => Promise<string>
  onAiProgress: (listener: (data: { percent: number }) => void) => () => void
  getLicenseStatus: () => Promise<LicenseStatus>
  activateLicense: (key: string) => Promise<{ ok: boolean; error?: string; localOnly?: boolean; status?: LicenseStatus }>
  deactivateLicense: () => Promise<LicenseStatus>
  refreshLicense: () => Promise<LicenseStatus>
  trackEvent: (eventType: string, meta?: Record<string, unknown>) => Promise<boolean>
  startHotFolder: () => Promise<{ active: boolean; folder: string | null }>
  stopHotFolder: () => Promise<{ active: boolean; folder: string | null }>
  onHotFolderFile: (listener: (data: { name: string; bytes: Uint8Array }) => void) => () => void
  importLightroomCatalog: () => Promise<LrcatImportResult>
  checkForUpdates: () => Promise<UpdateCheckResult>
  downloadAndInstallUpdate: (payload: UpdateDownloadRequest) => Promise<{ ok: boolean; filePath: string }>
  openReleasesPage: (url?: string) => Promise<boolean>
  onUpdateProgress: (listener: (data: UpdateProgress) => void) => () => void
}

declare global {
  interface Window {
    sacDesktop?: SacDesktopBridge
  }
}
