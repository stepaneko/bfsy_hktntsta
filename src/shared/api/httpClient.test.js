import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, mapErrorMessage, request } from './httpClient.js';

function createMockResponse({ status = 200, body = null } = {}) {
  const textBody = body === null ? '' : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: vi.fn().mockResolvedValue(textBody),
  };
}

describe('httpClient', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends Authorization and Content-Type headers and parses JSON response', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(createMockResponse({ status: 200, body: { id: 'alice', role: 'editor' } }));

    const result = await request('/auth/me', {
      method: 'GET',
      token: 'abc123',
    });

    expect(result).toEqual({ id: 'alice', role: 'editor' });
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://127.0.0.1:3101/auth/me',
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer abc123' },
        body: undefined,
      }),
    );
  });

  it('returns null on 204 No Content without reading response body', async () => {
    const mockResponse = createMockResponse({ status: 204 });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse);

    const result = await request('/auth/logout', {
      method: 'POST',
      token: 'abc123',
      body: {},
    });

    expect(result).toBeNull();
    expect(mockResponse.text).not.toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://127.0.0.1:3101/auth/logout',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer abc123',
          'Content-Type': 'application/json',
        },
        body: '{}',
      }),
    );
  });

  it('maps 401 INVALID_CREDENTIALS without triggering onUnauthorized when no token was sent', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      createMockResponse({ status: 401, body: { errorCode: 'INVALID_CREDENTIALS' } }),
    );
    const onUnauthorized = vi.fn();

    await expect(
      request('/auth/login', {
        method: 'POST',
        body: { username: 'alice', password: 'wrong' },
        onUnauthorized,
      }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      errorCode: 'INVALID_CREDENTIALS',
      message: mapErrorMessage('INVALID_CREDENTIALS', 401),
    });

    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('triggers onUnauthorized on 401 UNAUTHENTICATED for protected requests', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      createMockResponse({ status: 401, body: { errorCode: 'UNAUTHENTICATED' } }),
    );
    const onUnauthorized = vi.fn();

    await expect(
      request('/items', {
        method: 'GET',
        token: 'expired-token',
        onUnauthorized,
      }),
    ).rejects.toMatchObject({
      status: 401,
      errorCode: 'UNAUTHENTICATED',
    });

    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(onUnauthorized.mock.calls[0][0]).toBeInstanceOf(ApiError);
  });

  it('maps 409 UNAVAILABLE errorCode to a user-friendly Czech message', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      createMockResponse({ status: 409, body: { errorCode: 'UNAVAILABLE' } }),
    );

    await expect(
      request('/loans', {
        method: 'POST',
        token: 'valid-token',
        body: { itemId: 'i1' },
      }),
    ).rejects.toMatchObject({
      status: 409,
      errorCode: 'UNAVAILABLE',
      message: 'Vybraná položka momentálně nemá žádný volný kus.',
    });
  });

  it('converts network errors to ApiError with NETWORK_ERROR', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(request('/health')).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      errorCode: 'NETWORK_ERROR',
    });
  });

  it('rethrows AbortError unchanged without calling onUnauthorized', async () => {
    const abortError = new DOMException('Aborted', 'AbortError');
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(abortError);
    const onUnauthorized = vi.fn();

    await expect(
      request('/items', { token: 'valid-token', onUnauthorized }),
    ).rejects.toBe(abortError);

    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
