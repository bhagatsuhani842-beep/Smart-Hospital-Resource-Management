// Shared utilities: HTML escaping, icons, charts, CSV export, toasts

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafeHttpUrl(url) {
  if (!url || !String(url).trim()) return false;
  try {
    const parsed = new URL(String(url).trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getInitials(name) {
  const parts = String(name || 'SC')
    .replace(/^Dr\.\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatTime12(time24) {
  if (!/^\d{2}:\d{2}$/.test(String(time24 || ''))) return time24 || '';
  const [hStr, mStr] = time24.split(':');
  const h = Number.parseInt(hStr, 10);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${period}`;
}

export function formatDateReadable(isoDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate || ''))) return isoDate || '';
  const d = new Date(`${isoDate}T00:00:00Z`);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatRelativeTime(isoTimestamp) {
  const diffMs = Date.now() - new Date(isoTimestamp).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60000) return 'Just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function getMedicineStockStatus(med) {
  if (med.quantity <= 0) return 'Out of Stock';
  const threshold = med.lowStockThreshold > 0 ? med.lowStockThreshold : 25;
  if (med.quantity <= threshold) return 'Low Stock';
  return 'Normal';
}

export function getMedicineExpiryStatus(expiryDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(expiryDate || ''))) return 'Valid';
  const exp = new Date(`${expiryDate}T00:00:00Z`).getTime();
  const now = new Date(`${todayISO()}T00:00:00Z`).getTime();
  const diffDays = Math.floor((exp - now) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'Expired';
  if (diffDays <= 60) return 'Expiring Soon';
  return 'Valid';
}

export function showToast(message, type = 'success') {
  const container = document.getElementById('sc-toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `sc-toast ${type === 'error' ? 'error' : ''}`;
  toast.setAttribute('role', 'status');
  toast.innerHTML = `
    ${icon(type === 'error' ? 'alert-circle' : 'check-circle')}
    <span>${escapeHtml(message)}</span>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 3600);
}

export function exportCsv(filename, headers, rows) {
  const escapeCell = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    if (/[",\n\r]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
    return safe;
  };
  const csv = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\r\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// Crisp inline SVG icon library (Lucide-compatible strokes)
const ICONS = {
  hospital: '<path d="M12 6v4"/><path d="M14 14h-4"/><path d="M14 18h-4"/><path d="M14 8h-4"/><path d="M18 12h2a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h2"/><path d="M18 22V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v18"/>',
  dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  stethoscope: '<path d="M11 2v2"/><path d="M5 2v2"/><path d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1"/><path d="M8 15a6 6 0 0 0 12 0v-3"/><circle cx="20" cy="10" r="2"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  bed: '<path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>',
  pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
  activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
  chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="m19 9-5 5-4-4-3 3"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  menu: '<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  'eye-off': '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
  edit: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  'check-circle': '<path d="M21.801 10A10 10 0 1 1 17 3.335"/><path d="m9 11 3 3L22 4"/>',
  'alert-circle': '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  printer: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
};

export function icon(name, size = 18) {
  const path = ICONS[name] || ICONS.activity;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

// =========================================================================
// INTERACTIVE SVG CHARTS (Zero external dependencies, crisp at any DPR)
// =========================================================================

export function renderLineChartSvg(series) {
  const w = 480;
  const h = 200;
  const padL = 36;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxVal = Math.max(4, ...series.map((d) => d.registrations));
  const yMax = Math.ceil(maxVal / 2) * 2;

  const points = series.map((d, i) => {
    const x = padL + (i / Math.max(1, series.length - 1)) * plotW;
    const y = padT + plotH - (d.registrations / yMax) * plotH;
    return { ...d, x, y };
  });

  const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = `${polyline} ${points[points.length - 1].x.toFixed(1)},${padT + plotH} ${points[0].x.toFixed(1)},${padT + plotH}`;

  const gridLines = [0, 0.5, 1].map((ratio) => {
    const y = padT + plotH - ratio * plotH;
    const label = Math.round(yMax * ratio);
    return `
      <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="var(--sc-border)" stroke-dasharray="${ratio === 0 ? '' : '3 3'}"/>
      <text x="4" y="${y + 4}" fill="var(--sc-ink-muted)" font-size="11">${label}</text>
    `;
  }).join('');

  const xLabels = points
    .filter((_, idx) => idx % 2 === 0 || idx === points.length - 1)
    .map((p) => `<text x="${p.x}" y="${h - 8}" text-anchor="middle" fill="var(--sc-ink-muted)" font-size="11">${escapeHtml(p.month)}</text>`)
    .join('');

  const dots = points
    .map(
      (p) => `
      <circle cx="${p.x}" cy="${p.y}" r="4.5" fill="var(--sc-surface)" stroke="#147DA5" stroke-width="2.2"
        class="sc-chart-pt" data-tip="${escapeHtml(`${p.month}: ${p.registrations} registered`)}">
        <title>${escapeHtml(`${p.month}: ${p.registrations} patients`)}</title>
      </circle>
    `,
    )
    .join('');

  return `
    <div class="sc-chart-wrap">
      <svg viewBox="0 0 ${w} ${h}" class="sc-chart-svg" role="img" aria-label="Monthly patient registration trend chart">
        ${gridLines}
        <polygon points="${area}" fill="#147DA5" fill-opacity="0.12"/>
        <polyline fill="none" stroke="#147DA5" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${polyline}"/>
        ${dots}
        ${xLabels}
      </svg>
    </div>
  `;
}

export function renderGroupedBarChartSvg(series) {
  const w = 400;
  const h = 200;
  const padL = 30;
  const padR = 14;
  const padT = 18;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxVal = Math.max(3, ...series.flatMap((d) => [d.booked, d.completed]));

  const gridLines = [0, 0.5, 1].map((ratio) => {
    const y = padT + plotH - ratio * plotH;
    const label = Math.round(maxVal * ratio);
    return `
      <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="var(--sc-border)" stroke-dasharray="${ratio === 0 ? '' : '3 3'}"/>
      <text x="4" y="${y + 4}" fill="var(--sc-ink-muted)" font-size="11">${label}</text>
    `;
  }).join('');

  const slotW = plotW / Math.max(1, series.length);
  const barW = Math.min(14, slotW * 0.28);

  const bars = series
    .map((d, i) => {
      const cx = padL + i * slotW + slotW / 2;
      const bH = d.booked > 0 ? Math.max(4, (d.booked / maxVal) * plotH) : 0;
      const cH = d.completed > 0 ? Math.max(4, (d.completed / maxVal) * plotH) : 0;
      return `
        ${
          bH > 0
            ? `<rect x="${cx - barW - 2}" y="${padT + plotH - bH}" width="${barW}" height="${bH}" rx="3" fill="#12365A"><title>${escapeHtml(`${d.day} Booked: ${d.booked}`)}</title></rect>`
            : ''
        }
        ${
          cH > 0
            ? `<rect x="${cx + 2}" y="${padT + plotH - cH}" width="${barW}" height="${cH}" rx="3" fill="#16A6C2"><title>${escapeHtml(`${d.day} Completed: ${d.completed}`)}</title></rect>`
            : ''
        }
        <text x="${cx}" y="${h - 8}" text-anchor="middle" fill="var(--sc-ink-muted)" font-size="11">${escapeHtml(d.day)}</text>
      `;
    })
    .join('');

  return `
    <div class="sc-chart-wrap">
      <svg viewBox="0 0 ${w} ${h}" class="sc-chart-svg" role="img" aria-label="Weekly appointment statistics chart">
        ${gridLines}
        ${bars}
      </svg>
    </div>
  `;
}

export function renderDonutChartSvg(occupied, available, maintenance) {
  const total = occupied + available + maintenance;
  const r = 56;
  const c = 2 * Math.PI * r;
  const occPct = total > 0 ? Math.round((occupied / total) * 100) : 0;

  const occLen = total > 0 ? (occupied / total) * c : 0;
  const availLen = total > 0 ? (available / total) * c : 0;
  const maintLen = total > 0 ? (maintenance / total) * c : 0;

  return `
    <svg viewBox="0 0 160 160" width="164" height="164" style="display:block;margin:0 auto;" role="img" aria-label="Bed occupancy donut chart: ${occPct}% occupied">
      <circle cx="80" cy="80" r="${r}" fill="none" stroke="var(--sc-surface-hover)" stroke-width="18"/>
      <circle cx="80" cy="80" r="${r}" fill="none" stroke="#147DA5" stroke-width="18"
        stroke-dasharray="${occLen.toFixed(1)} ${c.toFixed(1)}" stroke-dashoffset="0" transform="rotate(-90 80 80)"/>
      <circle cx="80" cy="80" r="${r}" fill="none" stroke="#15803D" stroke-width="18"
        stroke-dasharray="${availLen.toFixed(1)} ${c.toFixed(1)}" stroke-dashoffset="-${occLen.toFixed(1)}" transform="rotate(-90 80 80)"/>
      <circle cx="80" cy="80" r="${r}" fill="none" stroke="#B45309" stroke-width="18"
        stroke-dasharray="${maintLen.toFixed(1)} ${c.toFixed(1)}" stroke-dashoffset="-${(occLen + availLen).toFixed(1)}" transform="rotate(-90 80 80)"/>
      <text x="80" y="77" text-anchor="middle" fill="var(--sc-ink)" font-size="22" font-weight="700" font-family="Poppins, sans-serif">${occPct}%</text>
      <text x="80" y="95" text-anchor="middle" fill="var(--sc-ink-muted)" font-size="11">Occupied</text>
    </svg>
  `;
}

export function renderPaginationBar(totalItems, page, pageSize) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  return `
    <div class="sc-pagination">
      <span>Showing <strong class="sc-num">${start}–${end}</strong> of <strong class="sc-num">${totalItems}</strong> records</span>
      <div class="sc-btn-group">
        <button type="button" class="sc-btn sc-btn-secondary sc-btn-sm" data-action="page-prev" ${safePage <= 1 ? 'disabled' : ''}>Previous</button>
        <span class="sc-num" style="padding:0 6px;">Page ${safePage} / ${totalPages}</span>
        <button type="button" class="sc-btn sc-btn-secondary sc-btn-sm" data-action="page-next" ${safePage >= totalPages ? 'disabled' : ''}>Next</button>
      </div>
    </div>
  `;
}
