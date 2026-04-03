import cookie from 'react-cookies';

async function handleResponse(res) {
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`${res.status}: ${text}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export function get(endpoint) {
  return fetch(endpoint, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  }).then(handleResponse);
}

export function post(endpoint, body) {
  const csrfToken = cookie.load('csrftoken');
  return fetch(endpoint, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-CSRFToken': csrfToken,
    },
    body: JSON.stringify(body),
  }).then(handleResponse);
}
