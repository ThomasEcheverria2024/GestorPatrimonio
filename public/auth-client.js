const AUTH_STORAGE_KEY = 'gps-auth-token';

function getAuthToken() {
  return localStorage.getItem(AUTH_STORAGE_KEY) || '';
}

function setAuthToken(token) {
  localStorage.setItem(AUTH_STORAGE_KEY, token);
}

function clearAuthToken() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

function getAuthHeaders(extraHeaders = {}) {
  const token = getAuthToken();
  if (!token) return { ...extraHeaders };
  return {
    ...extraHeaders,
    Authorization: `Bearer ${token}`
  };
}

async function authFetch(url, options = {}) {
  const headers = getAuthHeaders(options.headers || {});
  const response = await fetch(url, {
    ...options,
    headers
  });

  if (response.status === 401) {
    clearAuthToken();
    const encoded = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.href = `/login.html?next=${encoded}`;
    throw new Error('No autenticado.');
  }

  return response;
}

function requireAuthPage() {
  if (!getAuthToken()) {
    const encoded = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.href = `/login.html?next=${encoded}`;
  }
}

async function loadCurrentUser() {
  const token = getAuthToken();
  if (!token) return null;

  try {
    const response = await authFetch('/api/auth/me');
    if (!response.ok) return null;
    const data = await response.json();
    return data.user || null;
  } catch {
    return null;
  }
}

function wireLogoutButtons() {
  const logoutButtons = document.querySelectorAll('.js-logout-btn');
  for (const button of logoutButtons) {
    button.addEventListener('click', async () => {
      try {
        await authFetch('/api/auth/logout', { method: 'POST' });
      } catch {
        // Ignore API errors on logout.
      }

      clearAuthToken();
      window.location.href = '/login.html';
    });
  }
}

window.authClient = {
  getAuthToken,
  setAuthToken,
  clearAuthToken,
  authFetch,
  requireAuthPage,
  loadCurrentUser,
  wireLogoutButtons
};
