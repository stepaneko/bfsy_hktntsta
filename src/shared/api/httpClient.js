const DEFAULT_API_BASE_URL = 'http://127.0.0.1:3101';

const ERROR_MESSAGES = {
  INVALID_CREDENTIALS: 'Neplatné uživatelské jméno nebo heslo.',
  UNAUTHENTICATED: 'Relace vypršela nebo byla ukončena. Přihlaste se znovu.',
  FORBIDDEN: 'Pro tuto operaci nemáte dostatečná oprávnění.',
  NOT_FOUND: 'Požadovaný záznam nebyl nalezen.',
  UNAVAILABLE: 'Vybraná položka momentálně nemá žádný volný kus.',
  ALREADY_RETURNED: 'Tato výpůjčka již byla vrácena.',
  INVALID_INPUT: 'Neplatný vstup. Zkontrolujte zadané údaje.',
  BODY_TOO_LARGE: 'Odeslaná data překračují povolenou velikost.',
  UNSUPPORTED_MEDIA_TYPE: 'Nepodporovaný formát požadavku.',
  INTERNAL_ERROR: 'Na serveru došlo k neočekávané chybě.',
  NETWORK_ERROR: 'Nelze se spojit se serverem. Zkontrolujte, zda backend běží.',
};

export function getApiBaseUrl() {
  const configured = import.meta.env.VITE_API_BASE_URL;
  return (configured || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
}

export function mapErrorMessage(errorCode, status) {
  if (errorCode && Object.hasOwn(ERROR_MESSAGES, errorCode)) {
    return ERROR_MESSAGES[errorCode];
  }
  if (status === 401) {
    return ERROR_MESSAGES.UNAUTHENTICATED;
  }
  if (status === 403) {
    return ERROR_MESSAGES.FORBIDDEN;
  }
  if (status === 404) {
    return ERROR_MESSAGES.NOT_FOUND;
  }
  if (status === 409) {
    return 'Požadavek narazil na konflikt aktuálního stavu na serveru.';
  }
  if (status >= 500) {
    return ERROR_MESSAGES.INTERNAL_ERROR;
  }
  return 'Požadavek se nezdařil.';
}

export class ApiError extends Error {
  constructor({ status, errorCode = null, message }) {
    super(message || mapErrorMessage(errorCode, status));
    this.name = 'ApiError';
    this.status = status;
    this.errorCode = errorCode;
  }
}

export function isAbortError(error) {
  return Boolean(error && error.name === 'AbortError');
}

async function parseJsonSafe(response) {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function request(
  path,
  { method = 'GET', token = null, body, signal, onUnauthorized } = {},
) {
  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    throw new ApiError({
      status: 0,
      errorCode: 'NETWORK_ERROR',
      message: ERROR_MESSAGES.NETWORK_ERROR,
    });
  }

  if (response.status === 204) {
    return null;
  }

  const data = await parseJsonSafe(response);

  if (!response.ok) {
    const errorCode = data && typeof data.errorCode === 'string' ? data.errorCode : null;
    const apiError = new ApiError({ status: response.status, errorCode });
    if (response.status === 401 && token && typeof onUnauthorized === 'function') {
      onUnauthorized(apiError);
    }
    throw apiError;
  }

  return data;
}
