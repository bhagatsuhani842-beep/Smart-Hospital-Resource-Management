import {
  escapeHtml,
  formatDateReadable,
  formatTime12,
  icon,
  renderPaginationBar,
  todayISO,
} from '../utils.js';

export function renderAppointments(state) {
  const f = state.filters.appointments;
  const q = f.search.trim().toLowerCase();

  const total = state.appointments.length;
  const booked = state.appointments.filter((a) => a.status === 'Booked').length;
  const completed = state.appointments.filter((a) => a.status === 'Completed').length;
  const cancelled = state.appointments.filter((a) => a.status === 'Cancelled').length;

  const filtered = state.appointments.filter((a) => {
    const matchQ =
      !q ||
      a.id.toLowerCase().includes(q) ||
      a.patientName.toLowerCase().includes(q) ||
      a.doctorName.toLowerCase().includes(q) ||
      a.reason.toLowerCase().includes(q);
    const matchS = f.status === 'all' || a.status === f.status;
    const matchD = !f.date || a.date === f.date;
    return matchQ && matchS && matchD;
  });

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(Math.max(1, f.page), totalPages);
  const pageItems = filtered.slice((page - 1) * pageSize, page * pageSize);

  return `
    <section class="sc-section-header">
      <div>
        <h2 class="sc-section-title">Appointment Management</h2>
        <p class="sc-section-sub">Book consultations for registered patients with available doctors and prevent double-bookings.</p>
      </div>
      <div class="sc-btn-group">
        <div class="sc-segmented" role="group" aria-label="Appointment view mode">
          <button type="button" class="sc-seg-btn ${f.viewMode === 'table' ? 'active' : ''}" data-action="apt-view-mode" data-mode="table">Table View</button>
          <button type="button" class="sc-seg-btn ${f.viewMode === 'calendar' ? 'active' : ''}" data-action="apt-view-mode" data-mode="calendar">Calendar View</button>
        </div>
        <button type="button" class="sc-btn sc-btn-primary" data-action="open-apt-form">
          ${icon('plus', 16)} Book Appointment
        </button>
      </div>
    </section>

    <section class="sc-kpi-grid-4">
      <article class="sc-card sc-kpi-card">
        <div class="sc-kpi-top"><span class="sc-kpi-label">Total Scheduled</span><div class="sc-kpi-icon" style="background:var(--sc-surface-hover);color:var(--sc-navy);">${icon('calendar', 18)}</div></div>
        <p class="sc-kpi-value">${total}</p>
      </article>
      <article class="sc-card sc-kpi-card">
        <div class="sc-kpi-top"><span class="sc-kpi-label">Booked</span><div class="sc-kpi-icon" style="background:var(--sc-info-bg);color:var(--sc-info);">${icon('calendar', 18)}</div></div>
        <p class="sc-kpi-value" style="color:var(--sc-info);">${booked}</p>
      </article>
      <article class="sc-card sc-kpi-card">
        <div class="sc-kpi-top"><span class="sc-kpi-label">Completed</span><div class="sc-kpi-icon" style="background:var(--sc-success-bg);color:var(--sc-success);">${icon('check-circle', 18)}</div></div>
        <p class="sc-kpi-value" style="color:var(--sc-success);">${completed}</p>
      </article>
      <article class="sc-card sc-kpi-card">
        <div class="sc-kpi-top"><span class="sc-kpi-label">Cancelled</span><div class="sc-kpi-icon" style="background:var(--sc-danger-bg);color:var(--sc-danger);">${icon('x', 18)}</div></div>
        <p class="sc-kpi-value" style="color:var(--sc-danger);">${cancelled}</p>
      </article>
    </section>

    <section class="sc-card sc-toolbar">
      <div class="sc-search-input-box" style="flex:1;max-width:400px;min-width:220px;">
        ${icon('search', 16)}
        <input type="search" id="apt-search-input" placeholder="Search appointment ID, patient, doctor, or reason..." value="${escapeHtml(f.search)}" aria-label="Search appointments" />
      </div>
      <div class="sc-toolbar-filters">
        <input type="date" id="apt-date-filter" class="sc-input" style="width:auto;" value="${escapeHtml(f.date)}" aria-label="Filter by date" />
        ${f.date ? `<button type="button" class="sc-btn sc-btn-secondary sc-btn-sm" data-action="clear-apt-date">All Dates</button>` : ''}
        <select id="apt-status-filter" class="sc-select" style="width:auto;" aria-label="Filter by appointment status">
          <option value="all" ${f.status === 'all' ? 'selected' : ''}>All Statuses</option>
          <option value="Booked" ${f.status === 'Booked' ? 'selected' : ''}>Booked</option>
          <option value="Completed" ${f.status === 'Completed' ? 'selected' : ''}>Completed</option>
          <option value="Cancelled" ${f.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
        </select>
      </div>
    </section>

    ${
      f.viewMode === 'calendar'
        ? renderCalendarView(filtered, f.calendarMonth)
        : `
          <section class="sc-card" style="overflow:hidden;">
            ${
              pageItems.length === 0
                ? `
                  <div class="sc-empty">
                    <div class="sc-empty-icon">${icon('calendar', 24)}</div>
                    <h3 class="sc-card-title">No appointments match these filters</h3>
                    <p class="sc-card-sub">Clear your filters or book a new patient appointment.</p>
                  </div>
                `
                : `
                  <div class="sc-table-wrap">
                    <table class="sc-table">
                      <thead>
                        <tr>
                          <th>Appointment ID</th>
                          <th>Patient</th>
                          <th>Doctor</th>
                          <th>Date</th>
                          <th>Time</th>
                          <th>Reason</th>
                          <th>Status</th>
                          <th class="sc-actions-cell">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${pageItems
                          .map((a) => {
                            const badge = a.status === 'Completed' ? 'success' : a.status === 'Cancelled' ? 'danger' : 'info';
                            return `
                              <tr>
                                <td class="sc-mono" style="color:var(--sc-blue);font-weight:600;white-space:nowrap;">${escapeHtml(a.id)}</td>
                                <td style="white-space:nowrap;">
                                  <div style="font-weight:600;">${escapeHtml(a.patientName)}</div>
                                  <div class="sc-mono" style="font-size:11px;color:var(--sc-ink-muted);">${escapeHtml(a.patientId)}</div>
                                </td>
                                <td style="white-space:nowrap;">
                                  <div>${escapeHtml(a.doctorName)}</div>
                                  <div class="sc-mono" style="font-size:11px;color:var(--sc-ink-muted);">${escapeHtml(a.doctorId)}</div>
                                </td>
                                <td class="sc-num" style="white-space:nowrap;">${escapeHtml(formatDateReadable(a.date))}</td>
                                <td class="sc-num" style="white-space:nowrap;">${escapeHtml(formatTime12(a.time))}</td>
                                <td style="max-width:210px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(a.reason)}">${escapeHtml(a.reason)}</td>
                                <td><span class="sc-status ${badge}">${escapeHtml(a.status)}</span></td>
                                <td class="sc-actions-cell">
                                  ${
                                    a.status === 'Booked'
                                      ? `
                                        <button type="button" class="sc-icon-btn success" data-action="complete-apt" data-id="${escapeHtml(a.id)}" aria-label="Mark ${escapeHtml(a.id)} completed" title="Mark Completed">${icon('check', 16)}</button>
                                        <button type="button" class="sc-icon-btn danger" data-action="cancel-apt" data-id="${escapeHtml(a.id)}" aria-label="Cancel ${escapeHtml(a.id)}" title="Cancel Appointment">${icon('x', 16)}</button>
                                      `
                                      : ''
                                  }
                                  <button type="button" class="sc-icon-btn" data-action="edit-apt" data-id="${escapeHtml(a.id)}" aria-label="Edit ${escapeHtml(a.id)}">${icon('edit', 16)}</button>
                                  <button type="button" class="sc-icon-btn danger" data-action="delete-apt" data-id="${escapeHtml(a.id)}" aria-label="Delete ${escapeHtml(a.id)}">${icon('trash', 16)}</button>
                                </td>
                              </tr>
                            `;
                          })
                          .join('')}
                      </tbody>
                    </table>
                  </div>
                  ${renderPaginationBar(filtered.length, page, pageSize)}
                `
            }
          </section>
        `
    }
  `;
}

function renderCalendarView(appointments, monthStr) {
  const [year, month] = (monthStr || todayISO().slice(0, 7)).split('-').map((n) => Number.parseInt(n, 10));
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const startDow = firstDay.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthLabel = firstDay.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  const byDate = new Map();
  for (const a of appointments) {
    if (!byDate.has(a.date)) byDate.set(a.date, []);
    byDate.get(a.date).push(a);
  }

  const cells = [];
  for (let i = 0; i < startDow; i++) {
    cells.push(`<div class="sc-calendar-cell muted"></div>`);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const list = byDate.get(iso) || [];
    cells.push(`
      <div class="sc-calendar-cell">
        <div style="font-size:12px;font-weight:700;color:var(--sc-ink-muted);margin-bottom:2px;" class="sc-num">${d}</div>
        ${list
          .slice(0, 3)
          .map((a) => {
            const bg =
              a.status === 'Completed'
                ? 'var(--sc-success-bg);color:var(--sc-success-ink)'
                : a.status === 'Cancelled'
                  ? 'var(--sc-danger-bg);color:var(--sc-danger-ink)'
                  : 'var(--sc-info-bg);color:var(--sc-info-ink)';
            return `
              <button type="button" class="sc-calendar-event" style="background:${bg};" data-action="edit-apt" data-id="${escapeHtml(a.id)}" title="${escapeHtml(`${formatTime12(a.time)} · ${a.patientName} with ${a.doctorName}`)}">
                ${escapeHtml(a.time)} ${escapeHtml(a.patientName)}
              </button>
            `;
          })
          .join('')}
        ${list.length > 3 ? `<span style="font-size:11px;color:var(--sc-ink-muted);">+${list.length - 3} more</span>` : ''}
      </div>
    `);
  }

  return `
    <section class="sc-card" style="overflow:hidden;">
      <div class="sc-card-header">
        <div>
          <h3 class="sc-card-title">${escapeHtml(monthLabel)}</h3>
          <p class="sc-card-sub">Click any appointment to view or edit details</p>
        </div>
        <div class="sc-btn-group">
          <button type="button" class="sc-btn sc-btn-secondary sc-btn-sm" data-action="cal-prev-month">Previous</button>
          <button type="button" class="sc-btn sc-btn-secondary sc-btn-sm" data-action="cal-next-month">Next</button>
        </div>
      </div>
      <div class="sc-table-wrap">
        <div class="sc-calendar-grid" style="min-width:720px;">
          ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => `<div class="sc-calendar-head">${d}</div>`).join('')}
          ${cells.join('')}
        </div>
      </div>
    </section>
  `;
}

export function renderAppointmentFormHtml(apt, patients, doctors) {
  const isEdit = Boolean(apt);
  const availableDoctors = doctors.filter((d) => d.availability === 'Available' || (isEdit && d.id === apt.doctorId));

  return `
    <form id="appointment-form" data-edit-id="${isEdit ? escapeHtml(apt.id) : ''}">
      <div id="modal-form-error" class="sc-error-banner sc-hidden" style="margin-bottom:14px;"></div>
      <div class="sc-form-grid">
        <div class="sc-field sc-span-2">
          <label for="apt-patientId">Select Registered Patient</label>
          <select id="apt-patientId" name="patientId" class="sc-select" required>
            <option value="">-- Choose a registered patient --</option>
            ${patients
              .map(
                (p) =>
                  `<option value="${escapeHtml(p.id)}" ${apt?.patientId === p.id ? 'selected' : ''}>${escapeHtml(p.fullName)} (${escapeHtml(p.id)})</option>`,
              )
              .join('')}
          </select>
        </div>
        <div class="sc-field sc-span-2">
          <label for="apt-doctorId">Select Available Doctor</label>
          <select id="apt-doctorId" name="doctorId" class="sc-select" required>
            <option value="">-- Choose an available doctor --</option>
            ${availableDoctors
              .map(
                (d) =>
                  `<option value="${escapeHtml(d.id)}" ${apt?.doctorId === d.id ? 'selected' : ''}>${escapeHtml(d.fullName)} — ${escapeHtml(d.specialization)} (${escapeHtml(d.availability)})</option>`,
              )
              .join('')}
          </select>
        </div>
        <div class="sc-field">
          <label for="apt-date">Appointment Date</label>
          <input id="apt-date" name="date" class="sc-input" type="date" required value="${escapeHtml(apt?.date || todayISO())}" />
        </div>
        <div class="sc-field">
          <label for="apt-time">Appointment Time</label>
          <input id="apt-time" name="time" class="sc-input" type="time" required value="${escapeHtml(apt?.time || '10:30')}" />
        </div>
        ${
          isEdit
            ? `
          <div class="sc-field sc-span-2">
            <label for="apt-status">Appointment Status</label>
            <select id="apt-status" name="status" class="sc-select" required>
              <option value="Booked" ${apt.status === 'Booked' ? 'selected' : ''}>Booked</option>
              <option value="Completed" ${apt.status === 'Completed' ? 'selected' : ''}>Completed</option>
              <option value="Cancelled" ${apt.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
            </select>
          </div>
        `
            : ''
        }
        <div class="sc-field sc-span-2">
          <label for="apt-reason">Appointment Reason</label>
          <textarea id="apt-reason" name="reason" class="sc-textarea" required minlength="3" placeholder="e.g. Follow-up ECG review and medication evaluation">${escapeHtml(apt?.reason || '')}</textarea>
        </div>
      </div>
      <div class="sc-dialog-footer" style="margin:20px -22px -20px;">
        <button type="button" class="sc-btn sc-btn-secondary" data-action="close-modal">Cancel</button>
        <button type="submit" class="sc-btn sc-btn-primary">${isEdit ? 'Update Appointment' : 'Confirm Booking'}</button>
      </div>
    </form>
  `;
}
