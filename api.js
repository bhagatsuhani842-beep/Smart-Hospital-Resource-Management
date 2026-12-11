// SmartCare API Client (works with both Node Express /api and PHP api/index.php)

let memoryBearerToken = '';

export function setAuthToken(token) {
  memoryBearerToken = token || '';
}

export function clearAuthToken() {
  memoryBearerToken = '';
}

function buildUrl(endpoint) {
  const base = window.SMARTCARE_API_BASE || '/api';
  if (base.includes('?route=')) {
    const clean = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
    return `${base}${encodeURIComponent(clean)}`;
  }
  const clean = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${base}${clean}`;
}

export async function apiRequest(endpoint, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = {
    'X-Requested-With': 'SmartCare',
    ...(options.headers || {}),
  };

  if (memoryBearerToken) {
    headers['Authorization'] = `Bearer ${memoryBearerToken}`;
  }

  let body;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  const response = await fetch(buildUrl(endpoint), {
    method,
    headers,
    body,
    credentials: 'same-origin',
  });

  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!response.ok) {
    const err = new Error(data.error || `Request failed (${response.status})`);
    err.status = response.status;
    throw err;
  }

  return data;
}
