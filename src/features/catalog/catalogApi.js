export function getItems(authorizedRequest, { signal } = {}) {
  return authorizedRequest('/items', {
    method: 'GET',
    signal,
  });
}
