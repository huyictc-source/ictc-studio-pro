const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('sacDesktop', {
  getAiStatus: () => ipcRenderer.invoke('sac:ai-status'),
  runAiUpscale: (payload) => ipcRenderer.invoke('sac:ai-upscale', payload),
  cancelAiUpscale: () => ipcRenderer.invoke('sac:ai-cancel'),
  openAiFolder: () => ipcRenderer.invoke('sac:ai-open-folder'),
  onAiProgress: (listener) => {
    const handler = (_event, data) => listener(data)
    ipcRenderer.on('sac:ai-progress', handler)
    return () => ipcRenderer.removeListener('sac:ai-progress', handler)
  },
  // Level 2 License Management & Usage Telemetry
  getLicenseStatus: () => ipcRenderer.invoke('ictc:license-status'),
  activateLicense: (key) => ipcRenderer.invoke('ictc:license-activate', key),
  deactivateLicense: () => ipcRenderer.invoke('ictc:license-deactivate'),
  refreshLicense: () => ipcRenderer.invoke('ictc:license-refresh'),
  trackEvent: (eventType, meta) => ipcRenderer.invoke('ictc:track-event', { eventType, meta }),
  // Studio Hot Folder (Live Tether)
  startHotFolder: () => ipcRenderer.invoke('ictc:hotfolder-start'),
  stopHotFolder: () => ipcRenderer.invoke('ictc:hotfolder-stop'),
  onHotFolderFile: (listener) => {
    const handler = (_event, data) => listener(data)
    ipcRenderer.on('ictc:hotfolder-file', handler)
    return () => ipcRenderer.removeListener('ictc:hotfolder-file', handler)
  },
  // Lightroom Classic Catalog (.lrcat) Read-Only Importer
  importLightroomCatalog: () => ipcRenderer.invoke('ictc:lrcat-import'),
  // GitHub Releases Auto-Updater
  checkForUpdates: () => ipcRenderer.invoke('ictc:update-check'),
  downloadAndInstallUpdate: (payload) => ipcRenderer.invoke('ictc:update-download', payload),
  openReleasesPage: (url) => ipcRenderer.invoke('ictc:update-open-releases', url),
  onUpdateProgress: (listener) => {
    const handler = (_event, data) => listener(data)
    ipcRenderer.on('ictc:update-progress', handler)
    return () => ipcRenderer.removeListener('ictc:update-progress', handler)
  },
})
