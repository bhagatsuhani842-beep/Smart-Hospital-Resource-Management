import { apiRequest, clearAuthToken, setAuthToken } from './api.js';
import {
  escapeHtml,
  exportCsv,
  formatRelativeTime,
  getInitials,
  getMedicineExpiryStatus,
  getMedicineStockStatus,
  icon,
  showToast,
  todayISO,
} from './utils.js';
import { renderDashboard } from './modules/dashboard.js';
import {
  renderPatientDetailHtml,
  renderPatientFormHtml,
  renderPatients,
} from './modules/patients.js';
import {
  renderDoctorDetailHtml,
  renderDoctorFormHtml,
  renderDoctors,
} from './modules/doctors.js';
import {
  renderAppointmentFormHtml,
  renderAppointments,
} from './modules/appointments.js';
import { renderBedFormHtml, renderBeds } from './modules/beds.js';
import { renderMedicineFormHtml, renderMedicines } from './modules/medicines.js';
import { renderEquipment, renderEquipmentFormHtml } from './modules/equipment.js';
import { renderReports } from './modules/reports.js';
import { renderSettings } from './modules/settings.js';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'patients', label: 'Patients', icon: 'users' },
  { id: 'doctors', label: 'Doctors', icon: 'stethoscope' },
  { id: 'appointments', label: 'Appointments', icon: 'calendar' },
  { id: 'beds', label: 'Bed Management', icon: 'bed' },
  { id: 'medicines', label: 'Medicine Inventory', icon: 'pill' },
  { id: 'equipment', label: 'Medical Equipment', icon: 'activity' },
  { id: 'reports', label: 'Reports & Analytics', icon: 'chart' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

const state = {
  loading: true,
  requiresSetup: false,
  authenticated: false,
  usingEnvOverride: false,
  user: null,
  activeSection: 'dashboard',
  sidebarOpen: false,
  notifOpen: false,
  globalSearch: '',
  patients: [],
  doctors: [],
  appointments: [],
  beds: [],
  medicines: [],
  equipment: [],
  notifications: [],
  settings: {
    hospitalInfo: {
      name: 'SmartCare Regional Medical Center',
      code: 'SC-RMC-01',
      address: '420 Meridian Medical Parkway, Boston, MA 02115',
      phone: '+1 (555) 100-4400',
      email: 'administration@smartcare.org',
      emergencyLine: '+1 (555) 911-4400',
    },
    notificationPreferences: {
      newPatientAlerts: true,
      appointmentAlerts: true,
      lowStockAlerts: true,
      expiryAlerts: true,
      equipmentMaintenanceAlerts: true,
      bedCapacityAlerts: true,
    },
    appearance: {
      themeMode: 'light',
      tableDensity: 'comfortable',
    },
  },
  metrics: {
    totalPatients: 0,
    totalDoctors: 0,
    availableDoctors: 0,
    totalAppointments: 0,
    bookedAppointments: 0,
    completedAppointments: 0,
    cancelledAppointments: 0,
    totalBeds: 0,
    availableBeds: 0,
    occupiedBeds: 0,
    maintenanceBeds: 0,
    totalMedicines: 0,
    lowStockMedicines: 0,
    expiringOrExpiredMedicines: 0,
    totalEquipmentRecords: 0,
    totalEquipmentUnits: 0,
    operationalEquipmentPercent: 100,
  },
  monthlyRegistrations: [],
  weeklyAppointments: [],
  filters: {
    patients: { search: '', gender: 'all', ageGroup: 'all', page: 1 },
    doctors: { search: '', specialization: 'all', availability: 'all', viewMode: 'cards' },
    appointments: {
      search: '',
      status: 'all',
      date: '',
      viewMode: 'table',
      page: 1,
      calendarMonth: todayISO().slice(0, 7),
    },
    beds: { search: '', ward: 'all', status: 'all' },
    medicines: { search: '', alertFilter: 'all' },
    equipment: { search: '', condition: 'all' },
    reports: { activeTab: 'patients', fromDate: '', toDate: '' },
  },
  pendingConfirm: null,
};

function applyAppearance() {
  const html = document.documentElement;
  const ap = state.settings?.appearance || { themeMode: 'light', tableDensity: 'comfortable' };
  html.classList.remove('dark', 'high-contrast', 'density-compact');
  if (ap.themeMode === 'dark') html.classList.add('dark');
  if (ap.themeMode === 'high-contrast') html.classList.add('high-contrast');
  if (ap.tableDensity === 'compact') html.classList.add('density-compact');
}

function getSectionMeta(sectionId) {
  return NAV_ITEMS.find((n) => n.id === sectionId) || NAV_ITEMS[0];
}

function formatCurrentHeaderDate() {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

// =========================================================================
// DATA LOADING
// =========================================================================

async function checkAuthAndBoot() {
  state.loading = true;
  render();
  try {
    const status = await apiRequest('/auth/status');
    state.requiresSetup = Boolean(status.requiresSetup);
    state.authenticated = Boolean(status.authenticated);
    state.usingEnvOverride = Boolean(status.usingEnvOverride);
    state.user = status.user || null;

    if (state.authenticated) {
      await loadBootstrapData();
    }
  } catch (err) {
    showToast(err.message || 'Unable to connect to SmartCare server.', 'error');
  } finally {
    state.loading = false;
    render();
  }
}

async function loadBootstrapData() {
  const data = await apiRequest('/bootstrap');
  state.patients = data.patients || [];
  state.doctors = data.doctors || [];
  state.appointments = data.appointments || [];
  state.beds = data.beds || [];
  state.medicines = data.medicines || [];
  state.equipment = data.equipment || [];
  state.notifications = data.notifications || [];
  if (data.settings) {
    state.settings = data.settings;
  }
  if (data.metrics) {
    state.metrics = data.metrics;
  }
  state.monthlyRegistrations = data.monthlyRegistrations || [];
  state.weeklyAppointments = data.weeklyAppointments || [];
  applyAppearance();
}

// =========================================================================
// MODALS & CONFIRMATION DIALOG
// =========================================================================

function openModal(title, subtitle, bodyHtml) {
  const dialog = document.getElementById('sc-modal');
  if (!dialog) return;
  dialog.innerHTML = `
    <div class="sc-dialog-header">
      <div>
        <h3 class="sc-card-title" style="font-size:18px;">${escapeHtml(title)}</h3>
        ${subtitle ? `<p class="sc-card-sub">${escapeHtml(subtitle)}</p>` : ''}
      </div>
      <button type="button" class="sc-icon-btn" data-action="close-modal" aria-label="Close modal">
        ${icon('x', 18)}
      </button>
    </div>
    <div class="sc-dialog-body">${bodyHtml}</div>
  `;
  if (!dialog.open) dialog.showModal();
}

function closeModal() {
  const dialog = document.getElementById('sc-modal');
  if (dialog && dialog.open) dialog.close();
}

function openConfirmModal(title, message, confirmLabel, onConfirm) {
  state.pendingConfirm = onConfirm;
  const dialog = document.getElementById('sc-confirm-modal');
  if (!dialog) return;
  dialog.innerHTML = `
    <div class="sc-dialog-header">
      <div>
        <h3 class="sc-card-title" style="font-size:17px;">${escapeHtml(title)}</h3>
      </div>
      <button type="button" class="sc-icon-btn" data-action="close-confirm" aria-label="Cancel">${icon('x', 18)}</button>
    </div>
    <div class="sc-dialog-body">
      <p style="font-size:14px;color:var(--sc-ink-muted);line-height:1.6;">${escapeHtml(message)}</p>
    </div>
    <div class="sc-dialog-footer">
      <button type="button" class="sc-btn sc-btn-secondary" data-action="close-confirm">Cancel</button>
      <button type="button" class="sc-btn sc-btn-danger" data-action="execute-confirm">${escapeHtml(confirmLabel || 'Delete')}</button>
    </div>
  `;
  if (!dialog.open) dialog.showModal();
}

function closeConfirmModal() {
  state.pendingConfirm = null;
  const dialog = document.getElementById('sc-confirm-modal');
  if (dialog && dialog.open) dialog.close();
}

function showModalFormError(message) {
  const el = document.getElementById('modal-form-error');
  if (!el) return;
  el.textContent = message;
  el.classList.remove('sc-hidden');
}

// =========================================================================
// GLOBAL SEARCH
// =========================================================================

function getGlobalSearchResults(query) {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const results = [];

  for (const p of state.patients) {
    if (p.fullName.toLowerCase().includes(q) || p.id.toLowerCase().includes(q) || p.healthConcern.toLowerCase().includes(q)) {
      results.push({ type: 'Patient', label: p.fullName, sub: `${p.id} · ${p.healthConcern}`, section: 'patients', search: p.fullName });
    }
  }
  for (const d of state.doctors) {
    if (d.fullName.toLowerCase().includes(q) || d.id.toLowerCase().includes(q) || d.specialization.toLowerCase().includes(q)) {
      results.push({ type: 'Doctor', label: d.fullName, sub: `${d.id} · ${d.specialization}`, section: 'doctors', search: d.fullName });
    }
  }
  for (const a of state.appointments) {
    if (a.id.toLowerCase().includes(q) || a.patientName.toLowerCase().includes(q) || a.doctorName.toLowerCase().includes(q)) {
      results.push({ type: 'Appointment', label: `${a.id} · ${a.patientName}`, sub: `${a.doctorName} · ${a.date}`, section: 'appointments', search: a.id });
    }
  }
  for (const b of state.beds) {
    if (b.bedNumber.toLowerCase().includes(q) || b.wardName.toLowerCase().includes(q)) {
      results.push({ type: 'Bed', label: b.bedNumber, sub: `${b.wardName} · ${b.status}`, section: 'beds', search: b.bedNumber });
    }
  }
  for (const m of state.medicines) {
    if (m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)) {
      results.push({ type: 'Medicine', label: m.name, sub: `${m.id} · Qty ${m.quantity}`, section: 'medicines', search: m.name });
    }
  }
  for (const e of state.equipment) {
    if (e.name.toLowerCase().includes(q) || e.location.toLowerCase().includes(q)) {
      results.push({ type: 'Equipment', label: e.name, sub: `${e.location} · ${e.condition}`, section: 'equipment', search: e.name });
    }
  }
  return results.slice(0, 8);
}

function renderGlobalSearchDropdownHtml() {
  const results = getGlobalSearchResults(state.globalSearch);
  if (!state.globalSearch.trim() || state.globalSearch.trim().length < 2) return '';
  if (results.length === 0) {
    return `<div class="sc-global-search-dropdown"><p style="padding:12px;font-size:13px;color:var(--sc-ink-muted);text-align:center;">No hospital records match "${escapeHtml(state.globalSearch)}"</p></div>`;
  }
  return `
    <div class="sc-global-search-dropdown" role="listbox">
      ${results
        .map(
          (r) => `
        <button type="button" class="sc-search-result-item" data-action="global-search-jump" data-section="${escapeHtml(r.section)}" data-query="${escapeHtml(r.search)}">
          <div style="min-width:0;">
            <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(r.label)}</div>
            <div style="font-size:11.5px;color:var(--sc-ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(r.sub)}</div>
          </div>
          <span class="sc-status info" style="flex-shrink:0;">${escapeHtml(r.type)}</span>
        </button>
      `,
        )
        .join('')}
    </div>
  `;
}

// =========================================================================
// AUTH SCREEN RENDERER
// =========================================================================

function renderAuthScreen() {
  const isSetup = state.requiresSetup;
  return `
    <div class="sc-auth-shell">
      <aside class="sc-auth-brand-panel">
        <div class="sc-auth-brand-content">
          <div class="sc-brand-lockup">
            <div class="sc-brand-icon">${icon('hospital', 22)}</div>
            <div>
              <div style="font-family:var(--sc-font-display);font-size:20px;font-weight:700;letter-spacing:-0.01em;">SmartCare</div>
              <div style="font-size:12px;color:#BDD8F4;">Smart Hospital Management System</div>
            </div>
          </div>

          <h1 class="sc-auth-title">Clinical clarity for modern hospital operations.</h1>
          <p class="sc-auth-subtitle">
            Centralize patient intake, doctor schedules, appointment conflict prevention, ward bed availability, pharmacy inventory, and biomedical asset maintenance from one secure command center.
          </p>

          <ul class="sc-auth-features">
            <li>${icon('shield', 18)}<span>Role-protected administration with hashed credentials and verified sessions</span></li>
            <li>${icon('calendar', 18)}<span>Real-time appointment scheduling that prevents overlapping doctor slots</span></li>
            <li>${icon('bed', 18)}<span>Live ward floor occupancy map, low-stock alerts, and printable CSV reports</span></li>
          </ul>
        </div>
        <div style="position:relative;z-index:1;font-size:12.5px;color:rgba(255,255,255,0.7);">
          SmartCare Healthcare Operations Suite · Persistent Database Edition
        </div>
      </aside>

      <main class="sc-auth-form-panel">
        <div class="sc-auth-card">
          <div class="sc-brand-lockup" style="margin-bottom:20px;">
            <div class="sc-brand-icon" style="width:34px;height:34px;">${icon('hospital', 18)}</div>
            <span style="font-family:var(--sc-font-display);font-weight:700;font-size:17px;color:var(--sc-navy);">SmartCare Admin</span>
          </div>

          <h2>${isSetup ? 'Initial Administrator Setup' : 'Admin Sign In'}</h2>
          <p class="sc-auth-card-sub">
            ${
              isSetup
                ? 'Create the primary administrator account to unlock your SmartCare hospital dashboard.'
                : 'Sign in with your administrator credentials to access hospital operations.'
            }
          </p>

          <div id="auth-error-banner" class="sc-error-banner sc-hidden" role="alert" style="margin-bottom:16px;"></div>

          <form id="${isSetup ? 'auth-setup-form' : 'auth-login-form'}" style="display:flex;flex-direction:column;gap:14px;">
            ${
              isSetup
                ? `
              <div class="sc-field">
                <label for="auth-fullName">Administrator Full Name</label>
                <input id="auth-fullName" name="fullName" class="sc-input" type="text" required minlength="2" placeholder="e.g. Dr. Claire Bennett" value="Claire Bennett" />
              </div>
            `
                : ''
            }

            <div class="sc-field">
              <label for="auth-email">Email Address</label>
              <input id="auth-email" name="email" class="sc-input" type="email" required autocomplete="email" placeholder="admin@smartcare.org" />
            </div>

            <div class="sc-field">
              <label for="auth-password">Password</label>
              <div class="sc-password-wrap">
                <input id="auth-password" name="password" class="sc-input" type="password" required ${isSetup ? 'minlength="8"' : ''} autocomplete="${isSetup ? 'new-password' : 'current-password'}" placeholder="${isSetup ? 'Minimum 8 characters' : 'Enter your password'}" />
                <button type="button" class="sc-password-toggle" data-action="toggle-password" data-target="auth-password" aria-label="Show password">
                  ${icon('eye', 17)}
                </button>
              </div>
            </div>

            ${
              isSetup
                ? `
              <div class="sc-field">
                <label for="auth-confirmPassword">Confirm Password</label>
                <div class="sc-password-wrap">
                  <input id="auth-confirmPassword" name="confirmPassword" class="sc-input" type="password" required minlength="8" autocomplete="new-password" placeholder="Re-enter your password" />
                  <button type="button" class="sc-password-toggle" data-action="toggle-password" data-target="auth-confirmPassword" aria-label="Show confirm password">
                    ${icon('eye', 17)}
                  </button>
                </div>
              </div>
            `
                : ''
            }

            <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--sc-ink-muted);cursor:pointer;">
              <input id="auth-remember" name="rememberMe" type="checkbox" checked style="width:16px;height:16px;accent-color:var(--sc-blue);" />
              <span>Remember me on this device (7 days)</span>
            </label>

            <button type="submit" id="auth-submit-btn" class="sc-btn sc-btn-primary" style="width:100%;margin-top:6px;">
              ${isSetup ? 'Create Admin Account & Launch' : 'Sign In to SmartCare'}
            </button>
          </form>
        </div>
      </main>
    </div>
  `;
}

// =========================================================================
// MAIN APP SHELL RENDERER
// =========================================================================

function renderActiveSectionContent() {
  switch (state.activeSection) {
    case 'patients':
      return renderPatients(state);
    case 'doctors':
      return renderDoctors(state);
    case 'appointments':
      return renderAppointments(state);
    case 'beds':
      return renderBeds(state);
    case 'medicines':
      return renderMedicines(state);
    case 'equipment':
      return renderEquipment(state);
    case 'reports':
      return renderReports(state);
    case 'settings':
      return renderSettings(state);
    case 'dashboard':
    default:
      return renderDashboard(state);
  }
}

function renderNotificationsPopoverHtml() {
  if (!state.notifOpen) return '';
  const unreadCount = state.notifications.filter((n) => !n.read).length;
  return `
    <div class="sc-notif-popover" role="region" aria-label="Notifications">
      <div class="sc-notif-header">
        <div>
          <strong style="font-size:14px;">Notifications</strong>
          <span style="font-size:12px;color:var(--sc-ink-muted);margin-left:6px;">${unreadCount} unread</span>
        </div>
        ${
          unreadCount > 0
            ? `<button type="button" class="sc-btn-link" data-action="mark-all-notifs">Mark all read</button>`
            : ''
        }
      </div>
      <ul class="sc-notif-list">
        ${
          state.notifications.length === 0
            ? `<li style="padding:24px;text-align:center;color:var(--sc-ink-muted);font-size:13px;">All caught up. No alerts right now.</li>`
            : state.notifications
                .slice(0, 12)
                .map(
                  (n) => `
              <li class="sc-notif-item ${n.read ? '' : 'unread'}" data-action="mark-notif-read" data-id="${escapeHtml(n.id)}">
                <div style="width:8px;height:8px;border-radius:999px;margin-top:6px;flex-shrink:0;background:${n.read ? 'transparent' : 'var(--sc-blue)'};"></div>
                <div style="flex:1;min-width:0;">
                  <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline;">
                    <strong style="font-size:13px;">${escapeHtml(n.title)}</strong>
                    <span style="font-size:11px;color:var(--sc-ink-muted);white-space:nowrap;">${escapeHtml(formatRelativeTime(n.createdAt))}</span>
                  </div>
                  <p style="font-size:12.5px;color:var(--sc-ink-muted);margin-top:2px;">${escapeHtml(n.message)}</p>
                </div>
              </li>
            `,
                )
                .join('')
        }
      </ul>
    </div>
  `;
}

function renderAppShell() {
  const meta = getSectionMeta(state.activeSection);
  const unreadCount = state.notifications.filter((n) => !n.read).length;

  return `
    <div class="sc-app-shell">
      ${state.sidebarOpen ? `<div class="sc-sidebar-backdrop" data-action="close-sidebar"></div>` : ''}

      <aside class="sc-sidebar ${state.sidebarOpen ? 'open' : ''}" aria-label="Primary Navigation">
        <div style="display:flex;flex-direction:column;min-height:0;flex:1;">
          <div class="sc-sidebar-brand">
            <div class="sc-brand-icon">${icon('hospital', 20)}</div>
            <div>
              <span class="sc-sidebar-brand-title">SmartCare</span>
              <span class="sc-sidebar-brand-sub">Hospital Management</span>
            </div>
          </div>

          <nav class="sc-nav">
            ${NAV_ITEMS.map(
              (item) => `
              <button type="button" class="sc-nav-btn ${state.activeSection === item.id ? 'active' : ''}" data-nav="${item.id}" aria-current="${state.activeSection === item.id ? 'page' : 'false'}">
                ${icon(item.icon, 18)}
                <span>${escapeHtml(item.label)}</span>
              </button>
            `,
            ).join('')}
          </nav>
        </div>

        <div class="sc-sidebar-footer">
          <button type="button" class="sc-nav-btn" data-action="logout">
            ${icon('logout', 18)}
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div class="sc-workspace">
        <header class="sc-header">
          <div class="sc-header-left">
            <button type="button" class="sc-menu-toggle" data-action="toggle-sidebar" aria-label="Open navigation menu">
              ${icon('menu', 20)}
            </button>
            <div style="min-width:0;">
              <div class="sc-breadcrumb">
                <span>SmartCare</span>
                <span>/</span>
                <span class="sc-breadcrumb-current">${escapeHtml(meta.label)}</span>
              </div>
              <h1 class="sc-page-title">${escapeHtml(meta.label)}</h1>
            </div>
          </div>

          <div class="sc-header-right">
            <div class="sc-global-search-wrap" id="global-search-container">
              <div class="sc-search-input-box">
                ${icon('search', 16)}
                <input type="search" id="global-search-input" placeholder="Search patients, doctors, beds..." value="${escapeHtml(state.globalSearch)}" aria-label="Global hospital search" autocomplete="off" />
              </div>
              <div id="global-search-results">${renderGlobalSearchDropdownHtml()}</div>
            </div>

            <div class="sc-header-date">
              ${icon('calendar', 15)}
              <span>${escapeHtml(formatCurrentHeaderDate())}</span>
            </div>

            <div style="position:relative;" id="notif-container">
              <button type="button" class="sc-icon-btn" data-action="toggle-notifs" aria-label="Notifications" aria-expanded="${state.notifOpen}">
                ${icon('bell', 19)}
                ${unreadCount > 0 ? `<span class="sc-notif-count">${unreadCount > 9 ? '9+' : unreadCount}</span>` : ''}
              </button>
              <div id="notif-popover-slot">${renderNotificationsPopoverHtml()}</div>
            </div>

            <div class="sc-admin-pill">
              <div class="sc-avatar">${escapeHtml(getInitials(state.user?.fullName || 'Admin'))}</div>
              <div class="sc-admin-meta">
                <div style="font-size:13px;font-weight:600;line-height:1.25;">${escapeHtml(state.user?.fullName || 'Admin')}</div>
                <div style="font-size:11.5px;color:var(--sc-ink-muted);">${escapeHtml(state.user?.role || 'Administrator')}</div>
              </div>
            </div>
          </div>
        </header>

        <main class="sc-main" id="sc-main-content">
          ${renderActiveSectionContent()}
        </main>
      </div>
    </div>
  `;
}

function render(preserveFocus = false) {
  const root = document.getElementById('sc-root');
  if (!root) return;

  const activeEl = preserveFocus ? document.activeElement : null;
  const activeId = activeEl?.id || '';
  const selStart = typeof activeEl?.selectionStart === 'number' ? activeEl.selectionStart : null;
  const selEnd = typeof activeEl?.selectionEnd === 'number' ? activeEl.selectionEnd : null;

  if (state.loading) {
    root.innerHTML = `
      <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:var(--sc-bg);">
        <div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:12px;">
          <div class="sc-brand-icon" style="width:48px;height:48px;">${icon('hospital', 24)}</div>
          <p style="font-family:var(--sc-font-display);font-weight:600;color:var(--sc-navy);">Loading SmartCare...</p>
        </div>
      </div>
    `;
    return;
  }

  root.innerHTML = state.authenticated ? renderAppShell() : renderAuthScreen();

  if (preserveFocus && activeId) {
    const restored = document.getElementById(activeId);
    if (restored && typeof restored.focus === 'function') {
      restored.focus();
      if (selStart !== null && typeof restored.setSelectionRange === 'function') {
        try {
          restored.setSelectionRange(selStart, selEnd ?? selStart);
        } catch {
          // Input type like date/search may not support selection range
        }
      }
    }
  }
}

function renderMainOnly(preserveFocus = false) {
  const main = document.getElementById('sc-main-content');
  if (!main) {
    render(preserveFocus);
    return;
  }
  const activeEl = preserveFocus ? document.activeElement : null;
  const activeId = activeEl?.id || '';
  const selStart = typeof activeEl?.selectionStart === 'number' ? activeEl.selectionStart : null;
  const selEnd = typeof activeEl?.selectionEnd === 'number' ? activeEl.selectionEnd : null;

  main.innerHTML = renderActiveSectionContent();

  if (preserveFocus && activeId) {
    const restored = document.getElementById(activeId);
    if (restored && typeof restored.focus === 'function') {
      restored.focus();
      if (selStart !== null && typeof restored.setSelectionRange === 'function') {
        try {
          restored.setSelectionRange(selStart, selEnd ?? selStart);
        } catch {
          // ignore
        }
      }
    }
  }
}

// =========================================================================
// REPORT CSV EXPORT
// =========================================================================

function handleExportReportCsv() {
  const rf = state.filters.reports;
  const inRange = (d) => (!rf.fromDate || d >= rf.fromDate) && (!rf.toDate || d <= rf.toDate);
  const stamp = todayISO();

  if (rf.activeTab === 'patients') {
    const rows = state.patients
      .filter((p) => inRange(p.registrationDate))
      .map((p) => [p.id, p.fullName, p.age, p.gender, p.mobile, p.email, p.healthConcern, p.address, p.registrationDate]);
    exportCsv(
      `smartcare-patients-${stamp}.csv`,
      ['Patient ID', 'Full Name', 'Age', 'Gender', 'Mobile', 'Email', 'Health Concern', 'Address', 'Registration Date'],
      rows,
    );
  } else if (rf.activeTab === 'doctors') {
    const rows = state.doctors.map((d) => [d.id, d.fullName, d.specialization, d.qualification, d.mobile, d.email, d.availability]);
    exportCsv(
      `smartcare-doctors-${stamp}.csv`,
      ['Doctor ID', 'Full Name', 'Specialization', 'Qualification', 'Mobile', 'Email', 'Availability'],
      rows,
    );
  } else if (rf.activeTab === 'appointments') {
    const rows = state.appointments
      .filter((a) => inRange(a.date))
      .map((a) => [a.id, a.patientId, a.patientName, a.doctorId, a.doctorName, a.date, a.time, a.reason, a.status]);
    exportCsv(
      `smartcare-appointments-${stamp}.csv`,
      ['Appointment ID', 'Patient ID', 'Patient Name', 'Doctor ID', 'Doctor Name', 'Date', 'Time', 'Reason', 'Status'],
      rows,
    );
  } else if (rf.activeTab === 'beds') {
    const rows = state.beds.map((b) => [b.id, b.bedNumber, b.wardName, b.status, b.assignedPatientName || '']);
    exportCsv(
      `smartcare-beds-${stamp}.csv`,
      ['Bed ID', 'Bed Number', 'Ward Name', 'Status', 'Assigned Patient'],
      rows,
    );
  } else if (rf.activeTab === 'medicines') {
    const rows = state.medicines.map((m) => [
      m.id,
      m.name,
      m.quantity,
      getMedicineStockStatus(m),
      m.expiryDate,
      getMedicineExpiryStatus(m.expiryDate),
      m.supplierName,
      m.dateAdded,
    ]);
    exportCsv(
      `smartcare-medicines-${stamp}.csv`,
      ['Medicine ID', 'Name', 'Quantity', 'Stock Status', 'Expiry Date', 'Expiry Status', 'Supplier', 'Date Added'],
      rows,
    );
  } else {
    const rows = state.equipment.map((e) => [e.id, e.name, e.quantity, e.condition, e.location]);
    exportCsv(
      `smartcare-equipment-${stamp}.csv`,
      ['Equipment ID', 'Name', 'Quantity', 'Condition', 'Location'],
      rows,
    );
  }
  showToast('Report exported as CSV.');
}

// =========================================================================
// CALENDAR MONTH SHIFT
// =========================================================================

function shiftCalendarMonth(delta) {
  const cur = state.filters.appointments.calendarMonth || todayISO().slice(0, 7);
  const [y, m] = cur.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  state.filters.appointments.calendarMonth = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
  renderMainOnly();
}

// =========================================================================
// DELEGATED CLICK HANDLER
// =========================================================================

document.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-nav], [data-action]');

  // Close popovers when clicking outside
  if (!event.target.closest('#notif-container') && state.notifOpen) {
    state.notifOpen = false;
    const slot = document.getElementById('notif-popover-slot');
    if (slot) slot.innerHTML = '';
  }
  if (!event.target.closest('#global-search-container') && state.globalSearch) {
    const resultsSlot = document.getElementById('global-search-results');
    if (resultsSlot) resultsSlot.innerHTML = '';
  }

  if (!target) return;

  // Navigation buttons
  if (target.dataset.nav) {
    state.activeSection = target.dataset.nav;
    state.sidebarOpen = false;
    state.notifOpen = false;
    render();
    return;
  }

  const action = target.dataset.action;
  const id = target.dataset.id;

  try {
    switch (action) {
      case 'toggle-password': {
        const inputId = target.dataset.target;
        const input = document.getElementById(inputId);
        if (input) {
          const isPassword = input.type === 'password';
          input.type = isPassword ? 'text' : 'password';
          target.innerHTML = icon(isPassword ? 'eye-off' : 'eye', 17);
          target.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
        }
        break;
      }

      case 'toggle-sidebar':
        state.sidebarOpen = !state.sidebarOpen;
        render();
        break;

      case 'close-sidebar':
        state.sidebarOpen = false;
        render();
        break;

      case 'toggle-notifs':
        state.notifOpen = !state.notifOpen;
        const slot = document.getElementById('notif-popover-slot');
        if (slot) slot.innerHTML = renderNotificationsPopoverHtml();
        break;

      case 'mark-notif-read': {
        if (!id) break;
        await apiRequest(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PUT' });
        await loadBootstrapData();
        render();
        break;
      }

      case 'mark-all-notifs': {
        await apiRequest('/notifications/read-all', { method: 'PUT' });
        await loadBootstrapData();
        render();
        showToast('All notifications marked as read.');
        break;
      }

      case 'global-search-jump': {
        const sec = target.dataset.section;
        const q = target.dataset.query || '';
        state.activeSection = sec;
        state.globalSearch = '';
        if (state.filters[sec] && 'search' in state.filters[sec]) {
          state.filters[sec].search = q;
          if ('page' in state.filters[sec]) state.filters[sec].page = 1;
        }
        render();
        break;
      }

      case 'logout': {
        try {
          await apiRequest('/auth/logout', { method: 'POST' });
        } catch {
          // Clear client state even if session already expired
        }
        clearAuthToken();
        state.authenticated = false;
        state.user = null;
        state.activeSection = 'dashboard';
        state.notifOpen = false;
        state.sidebarOpen = false;
        render();
        showToast('You have been signed out safely.');
        break;
      }

      case 'close-modal':
        closeModal();
        break;

      case 'close-confirm':
        closeConfirmModal();
        break;

      case 'execute-confirm': {
        const fn = state.pendingConfirm;
        closeConfirmModal();
        if (typeof fn === 'function') {
          await fn();
        }
        break;
      }

      // Quick actions from Dashboard
      case 'quick-add-patient':
      case 'open-patient-form':
        openModal('Add New Patient', 'Patient ID is generated automatically upon registration.', renderPatientFormHtml(null));
        break;

      case 'view-patient': {
        const p = state.patients.find((x) => x.id === id);
        if (p) openModal('Patient Profile', `Clinical record ${p.id}`, renderPatientDetailHtml(p, state.appointments));
        break;
      }

      case 'edit-patient': {
        const p = state.patients.find((x) => x.id === id);
        if (p) openModal('Edit Patient Details', `Updating record ${p.id}`, renderPatientFormHtml(p));
        break;
      }

      case 'delete-patient': {
        const p = state.patients.find((x) => x.id === id);
        if (!p) break;
        openConfirmModal(
          'Delete Patient Record',
          `Are you sure you want to delete ${p.fullName} (${p.id})? Any active booked appointments for this patient will be cancelled.`,
          'Delete Patient',
          async () => {
            await apiRequest(`/patients/${encodeURIComponent(p.id)}`, { method: 'DELETE' });
            await loadBootstrapData();
            render();
            showToast(`Patient ${p.fullName} removed.`);
          },
        );
        break;
      }

      // Doctors
      case 'doctor-view-mode':
        state.filters.doctors.viewMode = target.dataset.mode || 'cards';
        renderMainOnly();
        break;

      case 'quick-add-doctor':
      case 'open-doctor-form':
        openModal('Add New Doctor', 'Add a specialist to the SmartCare medical directory.', renderDoctorFormHtml(null));
        break;

      case 'view-doctor': {
        const d = state.doctors.find((x) => x.id === id);
        if (d) openModal('Doctor Profile', `Directory record ${d.id}`, renderDoctorDetailHtml(d, state.appointments));
        break;
      }

      case 'edit-doctor': {
        const d = state.doctors.find((x) => x.id === id);
        if (d) openModal('Edit Doctor Details', `Updating ${d.id}`, renderDoctorFormHtml(d));
        break;
      }

      case 'toggle-doctor-avail': {
        const d = state.doctors.find((x) => x.id === id);
        if (!d) break;
        const nextAvail = d.availability === 'Available' ? 'Unavailable' : 'Available';
        await apiRequest(`/doctors/${encodeURIComponent(d.id)}`, {
          method: 'PUT',
          body: { ...d, availability: nextAvail },
        });
        await loadBootstrapData();
        render();
        showToast(`${d.fullName} marked as ${nextAvail}.`);
        break;
      }

      case 'delete-doctor': {
        const d = state.doctors.find((x) => x.id === id);
        if (!d) break;
        openConfirmModal(
          'Delete Doctor Profile',
          `Remove ${d.fullName} (${d.id}) from the hospital directory?`,
          'Delete Doctor',
          async () => {
            await apiRequest(`/doctors/${encodeURIComponent(d.id)}`, { method: 'DELETE' });
            await loadBootstrapData();
            render();
            showToast(`${d.fullName} removed from directory.`);
          },
        );
        break;
      }

      // Appointments
      case 'apt-view-mode':
        state.filters.appointments.viewMode = target.dataset.mode || 'table';
        renderMainOnly();
        break;

      case 'cal-prev-month':
        shiftCalendarMonth(-1);
        break;

      case 'cal-next-month':
        shiftCalendarMonth(1);
        break;

      case 'clear-apt-date':
        state.filters.appointments.date = '';
        state.filters.appointments.page = 1;
        renderMainOnly();
        break;

      case 'quick-book-apt':
      case 'open-apt-form':
        openModal(
          'Book Appointment',
          'Select a registered patient and an available doctor. Overlapping slots are automatically blocked.',
          renderAppointmentFormHtml(null, state.patients, state.doctors),
        );
        break;

      case 'edit-apt': {
        const a = state.appointments.find((x) => x.id === id);
        if (a) {
          openModal(
            'Edit Appointment',
            `Updating booking ${a.id}`,
            renderAppointmentFormHtml(a, state.patients, state.doctors),
          );
        }
        break;
      }

      case 'complete-apt': {
        const a = state.appointments.find((x) => x.id === id);
        if (!a) break;
        await apiRequest(`/appointments/${encodeURIComponent(a.id)}`, {
          method: 'PUT',
          body: { status: 'Completed' },
        });
        await loadBootstrapData();
        render();
        showToast(`Appointment ${a.id} marked Completed.`);
        break;
      }

      case 'cancel-apt': {
        const a = state.appointments.find((x) => x.id === id);
        if (!a) break;
        openConfirmModal(
          'Cancel Appointment',
          `Cancel appointment ${a.id} for ${a.patientName} with ${a.doctorName}?`,
          'Cancel Appointment',
          async () => {
            await apiRequest(`/appointments/${encodeURIComponent(a.id)}`, {
              method: 'PUT',
              body: { status: 'Cancelled' },
            });
            await loadBootstrapData();
            render();
            showToast(`Appointment ${a.id} cancelled.`);
          },
        );
        break;
      }

      case 'delete-apt': {
        const a = state.appointments.find((x) => x.id === id);
        if (!a) break;
        openConfirmModal(
          'Delete Appointment',
          `Permanently delete appointment ${a.id} (${a.patientName})?`,
          'Delete',
          async () => {
            await apiRequest(`/appointments/${encodeURIComponent(a.id)}`, { method: 'DELETE' });
            await loadBootstrapData();
            render();
            showToast(`Appointment ${a.id} deleted.`);
          },
        );
        break;
      }

      // Beds
      case 'open-bed-form':
        openModal('Add New Bed', 'Bed numbers must be unique across all wards.', renderBedFormHtml(null, state.patients));
        break;

      case 'edit-bed': {
        const b = state.beds.find((x) => x.id === id);
        if (b) openModal('Edit Bed Allocation', `Bed ${b.bedNumber} · ${b.wardName}`, renderBedFormHtml(b, state.patients));
        break;
      }

      case 'delete-bed': {
        const b = state.beds.find((x) => x.id === id);
        if (!b) break;
        openConfirmModal(
          'Delete Bed',
          `Remove bed ${b.bedNumber} (${b.wardName}) from hospital capacity?`,
          'Delete Bed',
          async () => {
            await apiRequest(`/beds/${encodeURIComponent(b.id)}`, { method: 'DELETE' });
            await loadBootstrapData();
            render();
            showToast(`Bed ${b.bedNumber} removed.`);
          },
        );
        break;
      }

      // Medicines
      case 'open-med-form':
        openModal('Add Medicine', 'Add a new pharmacy batch with stock threshold and expiry date.', renderMedicineFormHtml(null));
        break;

      case 'edit-med': {
        const m = state.medicines.find((x) => x.id === id);
        if (m) openModal('Edit Medicine', `Updating batch ${m.id}`, renderMedicineFormHtml(m));
        break;
      }

      case 'med-stock-delta': {
        const m = state.medicines.find((x) => x.id === id);
        if (!m) break;
        const delta = Number.parseInt(target.dataset.delta || '0', 10);
        const nextQty = Math.max(0, m.quantity + delta);
        await apiRequest(`/medicines/${encodeURIComponent(m.id)}`, {
          method: 'PUT',
          body: { quantity: nextQty },
        });
        await loadBootstrapData();
        render();
        showToast(`${m.name} stock updated to ${nextQty}.`);
        break;
      }

      case 'delete-med': {
        const m = state.medicines.find((x) => x.id === id);
        if (!m) break;
        openConfirmModal(
          'Delete Medicine Record',
          `Remove ${m.name} (${m.id}) from pharmacy inventory?`,
          'Delete Medicine',
          async () => {
            await apiRequest(`/medicines/${encodeURIComponent(m.id)}`, { method: 'DELETE' });
            await loadBootstrapData();
            render();
            showToast(`${m.name} deleted.`);
          },
        );
        break;
      }

      // Medical Equipment
      case 'open-eqp-form':
        openModal('Add Medical Equipment', 'Register biomedical hardware and ward location.', renderEquipmentFormHtml(null));
        break;

      case 'edit-eqp': {
        const e = state.equipment.find((x) => x.id === id);
        if (e) openModal('Edit Equipment', `Updating asset ${e.id}`, renderEquipmentFormHtml(e));
        break;
      }

      case 'delete-eqp': {
        const e = state.equipment.find((x) => x.id === id);
        if (!e) break;
        openConfirmModal(
          'Delete Medical Equipment',
          `Remove ${e.name} (${e.id}) from equipment registry?`,
          'Delete Equipment',
          async () => {
            await apiRequest(`/equipment/${encodeURIComponent(e.id)}`, { method: 'DELETE' });
            await loadBootstrapData();
            render();
            showToast(`${e.name} removed.`);
          },
        );
        break;
      }

      // Reports
      case 'report-tab':
        state.filters.reports.activeTab = target.dataset.tab || 'patients';
        renderMainOnly();
        break;

      case 'print-report':
        window.print();
        break;

      case 'export-report-csv':
        handleExportReportCsv();
        break;

      // Pagination
      case 'page-prev':
        if (state.activeSection === 'patients' && state.filters.patients.page > 1) {
          state.filters.patients.page -= 1;
          renderMainOnly();
        } else if (state.activeSection === 'appointments' && state.filters.appointments.page > 1) {
          state.filters.appointments.page -= 1;
          renderMainOnly();
        }
        break;

      case 'page-next':
        if (state.activeSection === 'patients') {
          state.filters.patients.page += 1;
          renderMainOnly();
        } else if (state.activeSection === 'appointments') {
          state.filters.appointments.page += 1;
          renderMainOnly();
        }
        break;

      default:
        break;
    }
  } catch (err) {
    showToast(err.message || 'Action failed. Please try again.', 'error');
  }
});

// =========================================================================
// DELEGATED INPUT & CHANGE HANDLERS (Search, Filters, Inline Status Selects)
// =========================================================================

document.addEventListener('input', (event) => {
  const el = event.target;
  if (!el || !el.id) return;

  if (el.id === 'global-search-input') {
    state.globalSearch = el.value;
    const slot = document.getElementById('global-search-results');
    if (slot) slot.innerHTML = renderGlobalSearchDropdownHtml();
    return;
  }

  if (el.id === 'patients-search-input') {
    state.filters.patients.search = el.value;
    state.filters.patients.page = 1;
    renderMainOnly(true);
  } else if (el.id === 'doctors-search-input') {
    state.filters.doctors.search = el.value;
    renderMainOnly(true);
  } else if (el.id === 'apt-search-input') {
    state.filters.appointments.search = el.value;
    state.filters.appointments.page = 1;
    renderMainOnly(true);
  } else if (el.id === 'beds-search-input') {
    state.filters.beds.search = el.value;
    renderMainOnly(true);
  } else if (el.id === 'meds-search-input') {
    state.filters.medicines.search = el.value;
    renderMainOnly(true);
  } else if (el.id === 'eqp-search-input') {
    state.filters.equipment.search = el.value;
    renderMainOnly(true);
  }
});

document.addEventListener('change', async (event) => {
  const el = event.target;
  if (!el) return;

  if (el.dataset.action === 'quick-bed-status') {
    const id = el.dataset.id;
    try {
      await apiRequest(`/beds/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: { status: el.value },
      });
      await loadBootstrapData();
      render();
      showToast(`Bed status updated to ${el.value}.`);
    } catch (err) {
      showToast(err.message || 'Failed to update bed status.', 'error');
      renderMainOnly();
    }
    return;
  }

  if (el.dataset.action === 'quick-eqp-condition') {
    const id = el.dataset.id;
    try {
      await apiRequest(`/equipment/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: { condition: el.value },
      });
      await loadBootstrapData();
      render();
      showToast(`Equipment condition updated to ${el.value}.`);
    } catch (err) {
      showToast(err.message || 'Failed to update equipment condition.', 'error');
      renderMainOnly();
    }
    return;
  }

  switch (el.id) {
    case 'patients-gender-filter':
      state.filters.patients.gender = el.value;
      state.filters.patients.page = 1;
      renderMainOnly();
      break;
    case 'patients-age-filter':
      state.filters.patients.ageGroup = el.value;
      state.filters.patients.page = 1;
      renderMainOnly();
      break;
    case 'doctors-spec-filter':
      state.filters.doctors.specialization = el.value;
      renderMainOnly();
      break;
    case 'doctors-avail-filter':
      state.filters.doctors.availability = el.value;
      renderMainOnly();
      break;
    case 'apt-date-filter':
      state.filters.appointments.date = el.value;
      state.filters.appointments.page = 1;
      renderMainOnly();
      break;
    case 'apt-status-filter':
      state.filters.appointments.status = el.value;
      state.filters.appointments.page = 1;
      renderMainOnly();
      break;
    case 'beds-ward-filter':
      state.filters.beds.ward = el.value;
      renderMainOnly();
      break;
    case 'beds-status-filter':
      state.filters.beds.status = el.value;
      renderMainOnly();
      break;
    case 'meds-alert-filter':
      state.filters.medicines.alertFilter = el.value;
      renderMainOnly();
      break;
    case 'eqp-condition-filter':
      state.filters.equipment.condition = el.value;
      renderMainOnly();
      break;
    case 'report-from-date':
      state.filters.reports.fromDate = el.value;
      renderMainOnly();
      break;
    case 'report-to-date':
      state.filters.reports.toDate = el.value;
      renderMainOnly();
      break;
    default:
      break;
  }
});

// =========================================================================
// DELEGATED FORM SUBMIT HANDLERS
// =========================================================================

document.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!form || !form.id) return;
  event.preventDefault();

  const fd = new FormData(form);
  const editId = form.dataset.editId || '';

  // Auth Setup Form
  if (form.id === 'auth-setup-form') {
    const errBox = document.getElementById('auth-error-banner');
    const fullName = String(fd.get('fullName') || '').trim();
    const email = String(fd.get('email') || '').trim();
    const password = String(fd.get('password') || '');
    const confirmPassword = String(fd.get('confirmPassword') || '');
    const rememberMe = fd.get('rememberMe') === 'on';

    if (password !== confirmPassword) {
      if (errBox) {
        errBox.textContent = 'Passwords do not match. Please verify both fields.';
        errBox.classList.remove('sc-hidden');
      }
      return;
    }

    try {
      const res = await apiRequest('/auth/setup', {
        method: 'POST',
        body: { fullName, email, password, rememberMe },
      });
      setAuthToken(res.token);
      state.user = res.user;
      state.requiresSetup = false;
      state.authenticated = true;
      await loadBootstrapData();
      render();
      showToast('Administrator account created. Welcome to SmartCare!');
    } catch (err) {
      if (errBox) {
        errBox.textContent = err.message || 'Unable to complete administrator setup.';
        errBox.classList.remove('sc-hidden');
      }
    }
    return;
  }

  // Auth Login Form
  if (form.id === 'auth-login-form') {
    const errBox = document.getElementById('auth-error-banner');
    const email = String(fd.get('email') || '').trim();
    const password = String(fd.get('password') || '');
    const rememberMe = fd.get('rememberMe') === 'on';

    try {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: { email, password, rememberMe },
      });
      setAuthToken(res.token);
      state.user = res.user;
      state.authenticated = true;
      await loadBootstrapData();
      render();
      showToast(`Welcome back, ${res.user.fullName}!`);
    } catch (err) {
      if (errBox) {
        errBox.textContent = err.message || 'Invalid credentials.';
        errBox.classList.remove('sc-hidden');
      }
    }
    return;
  }

  // CRUD Modal Forms
  try {
    if (form.id === 'patient-form') {
      const payload = {
        fullName: String(fd.get('fullName') || '').trim(),
        age: Number(fd.get('age')),
        gender: String(fd.get('gender') || 'Female'),
        mobile: String(fd.get('mobile') || '').trim(),
        email: String(fd.get('email') || '').trim(),
        healthConcern: String(fd.get('healthConcern') || '').trim(),
        address: String(fd.get('address') || '').trim(),
      };
      if (editId) {
        await apiRequest(`/patients/${encodeURIComponent(editId)}`, { method: 'PUT', body: payload });
        showToast('Patient record updated.');
      } else {
        const res = await apiRequest('/patients', { method: 'POST', body: payload });
        showToast(`Patient registered with ID ${res.patient.id}.`);
      }
      closeModal();
      await loadBootstrapData();
      render();
      return;
    }

    if (form.id === 'doctor-form') {
      const payload = {
        fullName: String(fd.get('fullName') || '').trim(),
        specialization: String(fd.get('specialization') || '').trim(),
        qualification: String(fd.get('qualification') || '').trim(),
        mobile: String(fd.get('mobile') || '').trim(),
        email: String(fd.get('email') || '').trim(),
        availability: String(fd.get('availability') || 'Available'),
        profileImage: String(fd.get('profileImage') || '').trim(),
      };
      if (editId) {
        await apiRequest(`/doctors/${encodeURIComponent(editId)}`, { method: 'PUT', body: payload });
        showToast('Doctor profile updated.');
      } else {
        const res = await apiRequest('/doctors', { method: 'POST', body: payload });
        showToast(`Doctor added with ID ${res.doctor.id}.`);
      }
      closeModal();
      await loadBootstrapData();
      render();
      return;
    }

    if (form.id === 'appointment-form') {
      const payload = {
        patientId: String(fd.get('patientId') || ''),
        doctorId: String(fd.get('doctorId') || ''),
        date: String(fd.get('date') || ''),
        time: String(fd.get('time') || ''),
        reason: String(fd.get('reason') || '').trim(),
      };
      if (editId) {
        payload.status = String(fd.get('status') || 'Booked');
        await apiRequest(`/appointments/${encodeURIComponent(editId)}`, { method: 'PUT', body: payload });
        showToast('Appointment updated.');
      } else {
        const res = await apiRequest('/appointments', { method: 'POST', body: payload });
        showToast(`Appointment booked (${res.appointment.id}).`);
      }
      closeModal();
      await loadBootstrapData();
      render();
      return;
    }

    if (form.id === 'bed-form') {
      const payload = {
        bedNumber: String(fd.get('bedNumber') || '').trim(),
        wardName: String(fd.get('wardName') || '').trim(),
        status: String(fd.get('status') || 'Available'),
        assignedPatientName: String(fd.get('assignedPatientName') || '').trim(),
      };
      if (editId) {
        await apiRequest(`/beds/${encodeURIComponent(editId)}`, { method: 'PUT', body: payload });
        showToast('Bed record updated.');
      } else {
        const res = await apiRequest('/beds', { method: 'POST', body: payload });
        showToast(`Bed ${res.bed.bedNumber} added.`);
      }
      closeModal();
      await loadBootstrapData();
      render();
      return;
    }

    if (form.id === 'medicine-form') {
      const payload = {
        name: String(fd.get('name') || '').trim(),
        quantity: Number(fd.get('quantity')),
        lowStockThreshold: Number(fd.get('lowStockThreshold')),
        expiryDate: String(fd.get('expiryDate') || ''),
        supplierName: String(fd.get('supplierName') || '').trim(),
      };
      if (editId) {
        await apiRequest(`/medicines/${encodeURIComponent(editId)}`, { method: 'PUT', body: payload });
        showToast('Medicine inventory updated.');
      } else {
        const res = await apiRequest('/medicines', { method: 'POST', body: payload });
        showToast(`Medicine added (${res.medicine.id}).`);
      }
      closeModal();
      await loadBootstrapData();
      render();
      return;
    }

    if (form.id === 'equipment-form') {
      const payload = {
        name: String(fd.get('name') || '').trim(),
        quantity: Number(fd.get('quantity')),
        condition: String(fd.get('condition') || 'Working'),
        location: String(fd.get('location') || '').trim(),
      };
      if (editId) {
        await apiRequest(`/equipment/${encodeURIComponent(editId)}`, { method: 'PUT', body: payload });
        showToast('Equipment record updated.');
      } else {
        const res = await apiRequest('/equipment', { method: 'POST', body: payload });
        showToast(`Equipment registered (${res.equipment.id}).`);
      }
      closeModal();
      await loadBootstrapData();
      render();
      return;
    }

    // Settings forms
    if (form.id === 'settings-profile-form') {
      const res = await apiRequest('/auth/profile', {
        method: 'PUT',
        body: {
          fullName: String(fd.get('fullName') || '').trim(),
          email: String(fd.get('email') || '').trim(),
          phone: String(fd.get('phone') || '').trim(),
        },
      });
      state.user = res.user;
      render();
      showToast('Administrator profile saved.');
      return;
    }

    if (form.id === 'settings-password-form') {
      const currentPassword = String(fd.get('currentPassword') || '');
      const newPassword = String(fd.get('newPassword') || '');
      const confirmPassword = String(fd.get('confirmPassword') || '');
      if (newPassword !== confirmPassword) {
        showToast('New password and confirmation do not match.', 'error');
        return;
      }
      await apiRequest('/auth/password', {
        method: 'PUT',
        body: { currentPassword, newPassword },
      });
      form.reset();
      showToast('Administrator password updated successfully.');
      return;
    }

    if (form.id === 'settings-hospital-form') {
      const res = await apiRequest('/settings', {
        method: 'PUT',
        body: {
          hospitalInfo: {
            name: String(fd.get('name') || '').trim(),
            code: String(fd.get('code') || '').trim(),
            phone: String(fd.get('phone') || '').trim(),
            emergencyLine: String(fd.get('emergencyLine') || '').trim(),
            email: String(fd.get('email') || '').trim(),
            address: String(fd.get('address') || '').trim(),
          },
        },
      });
      state.settings = res.settings;
      render();
      showToast('Hospital information saved.');
      return;
    }

    if (form.id === 'settings-notif-form') {
      const res = await apiRequest('/settings', {
        method: 'PUT',
        body: {
          notificationPreferences: {
            newPatientAlerts: fd.get('newPatientAlerts') === 'on',
            appointmentAlerts: fd.get('appointmentAlerts') === 'on',
            lowStockAlerts: fd.get('lowStockAlerts') === 'on',
            expiryAlerts: fd.get('expiryAlerts') === 'on',
            equipmentMaintenanceAlerts: fd.get('equipmentMaintenanceAlerts') === 'on',
            bedCapacityAlerts: fd.get('bedCapacityAlerts') === 'on',
          },
        },
      });
      state.settings = res.settings;
      showToast('Notification preferences updated.');
      return;
    }

    if (form.id === 'settings-appearance-form') {
      const res = await apiRequest('/settings', {
        method: 'PUT',
        body: {
          appearance: {
            themeMode: String(fd.get('themeMode') || 'light'),
            tableDensity: String(fd.get('tableDensity') || 'comfortable'),
          },
        },
      });
      state.settings = res.settings;
      applyAppearance();
      render();
      showToast('Appearance preferences applied.');
      return;
    }
  } catch (err) {
    if (document.getElementById('modal-form-error')) {
      showModalFormError(err.message || 'Please check the form fields and try again.');
    } else {
      showToast(err.message || 'Unable to save changes.', 'error');
    }
  }
});

// Close modal on backdrop click
for (const dialogId of ['sc-modal', 'sc-confirm-modal']) {
  const dlg = document.getElementById(dialogId);
  if (dlg) {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) {
        dlg.close();
      }
    });
  }
}

// Boot the application
checkAuthAndBoot();
