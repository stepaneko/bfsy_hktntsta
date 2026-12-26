import { request } from '../../shared/api/httpClient.js';

export function login({ username, password }, { signal } = {}) {
  return request('/auth/login', {
    method: 'POST',
    body: { username, password },
    signal,
  });
}

export function getMe(token, { signal, onUnauthorized } = {}) {
  return request('/auth/me', {
    method: 'GET',
    token,
    signal,
    onUnauthorized,
  });
}

export function logout(token, { signal } = {}) {
  return request('/auth/logout', {
    method: 'POST',
    token,
    body: {},
    signal,
  });
}
