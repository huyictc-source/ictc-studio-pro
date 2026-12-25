/**
 * Offline Client Proofing Gallery (.html) & Client Selection Matcher (RAW/JPG Sync).
 *
 * Lets a studio export a single self-contained interactive HTML album to send
 * via Zalo/Drive so clients can pick favorite photos and leave per-photo retouch
 * notes on phone or desktop — zero cloud account, zero server, 100% private.
 * When the client sends back the `.ictc-select.json` file (or copied filename list),
 * ICTC Studio Pro automatically matches the exact original RAW/JPG files in Library.
 */

export interface ProofingItem {
  /** Original filename (including extension, e.g. IMG_4821.CR3 or DSCF4253.JPG). */
  fileName: string
  /** Base stem without extension for RAW/JPG cross-matching. */
  stem: string
  /** Embedded data URL (JPEG preview, max 960px, optionally watermarked). */
  dataUrl: string
  /** Optional AI score / pre-flag hint. */
  rating?: number
}

export interface ClientSelectionEntry {
  fileName: string
  stem: string
  note: string
}

export interface ClientSelectionPayload {
  format: 'ictc-client-selection'
  version: 1
  albumTitle: string
  clientName?: string
  exportedAt: string
  selected: ClientSelectionEntry[]
}

export function fileStem(name: string): string {
  return name.trim().replace(/\.[^.]+$/, '').toLowerCase()
}

/** Creates a lightweight watermarked JPEG data URL (max 960px) for proofing galleries. */
export function buildProofingDataUrl(
  bitmap: ImageBitmap,
  watermarkText = 'ICTC STUDIO PRO · ẢNH XEM CHỌN',
  maxEdge = 960,
): string {
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height, 1))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0, w, h)

  if (watermarkText.trim()) {
    ctx.save()
    ctx.translate(w / 2, h / 2)
    ctx.rotate(-Math.PI / 7)
    const fs = Math.max(14, Math.round(Math.min(w, h) * 0.045))
    ctx.font = `600 ${fs}px "Segoe UI", system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(255,255,255,0.22)'
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'
    ctx.lineWidth = 2
    ctx.strokeText(watermarkText, 0, 0)
    ctx.fillText(watermarkText, 0, 0)
    ctx.restore()
  }

  const url = c.toDataURL('image/jpeg', 0.78)
  c.width = 0
  c.height = 0
  return url
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Generates a single standalone responsive Vietnamese HTML proofing gallery. */
export function buildClientProofingHtml(items: ProofingItem[], albumTitle = 'Album Ảnh Chọn Studio'): string {
  const safeTitle = escapeHtml(albumTitle)
  const embedded = JSON.stringify(
    items.map((it) => ({
      fileName: it.fileName,
      stem: it.stem,
      dataUrl: it.dataUrl,
    })),
  ).replace(/<\//g, '<\\/')

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Chọn Ảnh & Ghi Chú</title>
  <style>
    :root{--bg:#0b0d12;--card:#131722;--border:#23293a;--text:#f1f5f9;--muted:#94a3b8;--accent:#7c3aed;--ok:#22c55e}
    *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:14px/1.5 'Segoe UI',system-ui,sans-serif}
    header{position:sticky;top:0;z-index:20;display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:12px 18px;background:rgba(11,13,18,.94);backdrop-filter:blur(8px);border-bottom:1px solid var(--border)}
    h1{margin:0;font-size:16px}.spacer{flex:1}
    .btn{background:var(--card);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:7px 12px;font-size:12.5px;font-weight:600;cursor:pointer}
    .btn.primary{background:var(--accent);border-color:var(--accent);color:#fff}
    .btn.active{border-color:var(--ok);color:#86efac}
    input.client{background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:7px 10px;font-size:12.5px;width:190px}
    main{max-width:1400px;margin:0 auto;padding:16px;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}
    .card{background:var(--card);border:2px solid var(--border);border-radius:10px;overflow:hidden;display:flex;flex-direction:column;transition:border-color .15s}
    .card.picked{border-color:var(--ok)}
    .thumb{position:relative;aspect-ratio:4/3;background:#07090d;cursor:zoom-in;overflow:hidden}
    .thumb img{width:100%;height:100%;object-fit:contain;display:block}
    .pick-btn{position:absolute;top:8px;right:8px;border:none;border-radius:99px;padding:5px 11px;font-size:12px;font-weight:700;cursor:pointer;background:rgba(0,0,0,.68);color:#fff}
    .card.picked .pick-btn{background:var(--ok);color:#052e16}
    .meta{padding:10px;display:flex;flex-direction:column;gap:6px}
    .fname{font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .note{width:100%;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:6px;padding:6px 8px;font-size:12px;resize:none}
    .modal{position:fixed;inset:0;background:rgba(0,0,0,.9);display:none;align-items:center;justify-content:center;z-index:50;padding:20px}
    .modal.open{display:flex}.modal img{max-width:95vw;max-height:88vh;border-radius:8px}
  </style>
</head>
<body>
  <header>
    <h1>${safeTitle}</h1>
    <span id="counter" style="color:var(--muted);font-size:13px">Đã chọn: 0 / ${items.length}</span>
    <span class="spacer"></span>
    <input id="clientName" class="client" placeholder="Tên khách hàng / SĐT..." />
    <button class="btn" id="btnFilter" onclick="toggleFilter()">Chỉ xem ảnh đã chọn</button>
    <button class="btn" onclick="copyZalo()">Copy danh sách gửi Zalo</button>
    <button class="btn primary" onclick="exportSelection()">Tải file chốt ảnh (.json)</button>
  </header>
  <main id="grid"></main>
  <div class="modal" id="modal" onclick="this.classList.remove('open')"><img id="modalImg" alt="" /></div>
  <script>
    const PHOTOS = ${embedded};
    const state = JSON.parse(localStorage.getItem('ictc_proof_${safeTitle}') || '{}');
    let onlyPicked = false;
    function save(){ try{ localStorage.setItem('ictc_proof_${safeTitle}', JSON.stringify(state)); }catch{} }
    function togglePick(i){
      const k = PHOTOS[i].fileName;
      if(!state[k]) state[k] = { picked: true, note: '' };
      else state[k].picked = !state[k].picked;
      save(); render();
    }
    function setNote(i, val){
      const k = PHOTOS[i].fileName;
      if(!state[k]) state[k] = { picked: true, note: val };
      else { state[k].note = val; if(val.trim()) state[k].picked = true; }
      save(); updateCounter();
    }
    function toggleFilter(){ onlyPicked = !onlyPicked; document.getElementById('btnFilter').classList.toggle('active', onlyPicked); render(); }
    function updateCounter(){
      const n = PHOTOS.filter(p => state[p.fileName]?.picked).length;
      document.getElementById('counter').textContent = 'Đã chọn: ' + n + ' / ' + PHOTOS.length;
    }
    function render(){
      const g = document.getElementById('grid');
      g.innerHTML = '';
      PHOTOS.forEach((p, i) => {
        const st = state[p.fileName] || { picked: false, note: '' };
        if(onlyPicked && !st.picked) return;
        const card = document.createElement('div');
        card.className = 'card' + (st.picked ? ' picked' : '');
        card.innerHTML = '<div class="thumb" onclick="openModal(' + i + ')"><img src="' + p.dataUrl + '" loading="lazy" /><button class="pick-btn" onclick="event.stopPropagation();togglePick(' + i + ')">' + (st.picked ? '♥ Đã chọn' : '♡ Chọn') + '</button></div>'
          + '<div class="meta"><div class="fname" title="' + p.fileName + '">' + (i + 1) + '. ' + p.fileName + '</div><input class="note" placeholder="Ghi chú (vd: làm sáng mặt, in 60x90...)" value="' + (st.note || '').replace(/"/g, '&quot;') + '" oninput="setNote(' + i + ', this.value)" /></div>';
        g.appendChild(card);
      });
      updateCounter();
    }
    function openModal(i){ document.getElementById('modalImg').src = PHOTOS[i].dataUrl; document.getElementById('modal').classList.add('open'); }
    function buildPayload(){
      return {
        format: 'ictc-client-selection',
        version: 1,
        albumTitle: ${JSON.stringify(albumTitle)},
        clientName: document.getElementById('clientName').value.trim(),
        exportedAt: new Date().toISOString(),
        selected: PHOTOS.filter(p => state[p.fileName]?.picked).map(p => ({ fileName: p.fileName, stem: p.stem, note: (state[p.fileName]?.note || '').trim() }))
      };
    }
    function exportSelection(){
      const data = buildPayload();
      if(!data.selected.length) return alert('Bạn chưa chọn ảnh nào.');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = 'Chot-Anh-' + (data.clientName || 'Khach-Hang').replace(/[^a-zA-Z0-9_-]/g, '_') + '.ictc-select.json';
      a.click();
    }
    function copyZalo(){
      const data = buildPayload();
      if(!data.selected.length) return alert('Bạn chưa chọn ảnh nào.');
      const lines = ['DANH SÁCH CHỐT ẢNH (' + data.selected.length + ' ảnh)' + (data.clientName ? ' — ' + data.clientName : '')];
      data.selected.forEach((s, idx) => lines.push((idx + 1) + '. ' + s.fileName + (s.note ? ' — Ghi chú: ' + s.note : '')));
      navigator.clipboard.writeText(lines.join('\\n')).then(() => alert('Đã sao chép danh sách ' + data.selected.length + ' ảnh! Hãy dán vào Zalo gửi Studio.'));
    }
    render();
  </script>
</body>
</html>`
}

/**
 * Parses either a `.ictc-select.json` file or a plain-text filename list (from Zalo)
 * into a Map<normalizedStem, ClientSelectionEntry> for instant RAW/JPG matching.
 */
export function parseClientSelection(text: string): Map<string, ClientSelectionEntry> {
  const map = new Map<string, ClientSelectionEntry>()
  const trimmed = text.trim()
  if (!trimmed) return map

  try {
    const parsed = JSON.parse(trimmed) as Partial<ClientSelectionPayload>
    if (parsed && parsed.format === 'ictc-client-selection' && Array.isArray(parsed.selected)) {
      for (const entry of parsed.selected) {
        if (!entry || typeof entry.fileName !== 'string') continue
        const stem = fileStem(entry.stem || entry.fileName)
        map.set(stem, {
          fileName: entry.fileName,
          stem,
          note: typeof entry.note === 'string' ? entry.note.trim() : '',
        })
      }
      return map
    }
  } catch {
    /* fall through to plain-text Zalo parser */
  }

  // Fallback: extract filenames from pasted Zalo lines ("1. DSCF4253.JPG — Ghi chú: ...")
  for (const rawLine of trimmed.split(/\r?\n/)) {
    const m = rawLine.match(/([A-Za-z0-9_\-.]+\.(?:jpe?g|png|webp|heic|cr2|cr3|nef|arw|dng|raf|orf|rw2))/i)
    if (!m) continue
    const fileName = m[1]
    const stem = fileStem(fileName)
    const noteMatch = rawLine.match(/Ghi chú:\s*(.+)$/i)
    map.set(stem, { fileName, stem, note: noteMatch ? noteMatch[1].trim() : '' })
  }
  return map
}
