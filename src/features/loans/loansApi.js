export function getLoans(authorizedRequest, { signal } = {}) {
  return authorizedRequest('/loans', {
    method: 'GET',
    signal,
  });
}

export function createLoan(authorizedRequest, itemId, { signal } = {}) {
  return authorizedRequest('/loans', {
    method: 'POST',
    body: { itemId },
    signal,
  });
}

export function returnLoan(authorizedRequest, loanId, { signal } = {}) {
  return authorizedRequest(`/loans/${encodeURIComponent(loanId)}/return`, {
    method: 'POST',
    body: {},
    signal,
  });
}
