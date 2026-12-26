const fs = require('node:fs')
const path = require('node:path')

/**
 * Read-Only Lightroom Classic Catalog (.lrcat) Importer (RAWmakase-inspired).
 *
 * Uses Node's built-in `node:sqlite` (`DatabaseSync` in readOnly mode) so the
 * photographer's Lightroom `.lrcat` file is NEVER modified or locked. Extracts
 * filenames, star ratings (0..5), Pick/Reject flags, and color labels.
 */
function readLightroomCatalog(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return { ok: false, error: 'Không tìm thấy tệp catalog Lightroom (.lrcat).' }
  }
  let DatabaseSync
  try {
    ;({ DatabaseSync } = require('node:sqlite'))
  } catch {
    return {
      ok: false,
      error: 'Môi trường hiện tại chưa hỗ trợ đọc SQLite tích hợp (node:sqlite).',
    }
  }

  let db = null
  try {
    db = new DatabaseSync(filePath, { readOnly: true })
    const rows = db
      .prepare(
        `SELECT
           f.baseName AS baseName,
           f.extension AS extension,
           i.rating AS rating,
           i.pick AS pick,
           i.colorLabels AS colorLabel
         FROM Adobe_images i
         JOIN AgLibraryFile f ON i.rootFile = f.id_local
         LIMIT 50000`,
      )
      .all()

    const entries = rows.map((r) => ({
      stem: String(r.baseName || '').trim().toLowerCase(),
      fileName: r.extension ? `${r.baseName}.${r.extension}` : String(r.baseName || ''),
      rating: Number.isFinite(Number(r.rating)) ? Math.max(0, Math.min(5, Math.round(Number(r.rating)))) : 0,
      flag: Number(r.pick) > 0 ? 'pick' : Number(r.pick) < 0 ? 'reject' : 'none',
      colorLabel: String(r.colorLabel || '').trim(),
    }))

    return {
      ok: true,
      catalogName: path.basename(filePath),
      total: entries.length,
      entries,
    }
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Không đọc được catalog Lightroom (.lrcat): ${err.message}`
          : 'Tệp không phải định dạng Lightroom Classic .lrcat hợp lệ.',
    }
  } finally {
    try {
      db?.close()
    } catch {
      /* ignore */
    }
  }
}

module.exports = { readLightroomCatalog }
