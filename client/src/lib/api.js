// Empty in development (Vite passes /api on to the server). Set VITE_API_URL if the API is elsewhere.
const API_URL = import.meta.env.VITE_API_URL || '';

// A small helper around fetch:
// - adds the login token
// - sends and reads JSON
// - turns error replies into an Error that carries the server's message, code and field details
export async function api(path, { method = 'GET', body, signal } = {}) {
  const token = localStorage.getItem('token');
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method,
      headers,
      signal,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new Error('Cannot reach the server. Please check that it is running.', { cause: err });
  }

  if (response.status === 204) return null; // "No Content", e.g. after a delete
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    // Our saved token is no longer valid: tell the app to log out
    if (response.status === 401 && token) window.dispatchEvent(new Event('auth:expired'));

    const error = new Error(data.error || 'Something went wrong. Please try again.');
    error.status = response.status;
    error.code = data.code;
    error.details = Array.isArray(data.details) ? data.details : [];
    throw error;
  }
  return data;
}

// Turns [{ field, message }] from the server into { field: message } for forms
export function fieldErrors(error) {
  return Object.fromEntries((error.details || []).map((d) => [d.field, d.message]));
}
