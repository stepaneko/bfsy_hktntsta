import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from './AuthContext.jsx';
import LoginForm from './LoginForm.jsx';
import { useAuth } from './useAuth.js';

function createMockResponse({ status = 200, body = null } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: vi.fn().mockResolvedValue(body === null ? '' : JSON.stringify(body)),
  };
}

function AuthHarness() {
  const { user, isAuthenticated, signOut, authorizedRequest } = useAuth();
  if (!isAuthenticated) {
    return <LoginForm />;
  }
  return (
    <div>
      <p data-testid="authenticated-user">
        {user.displayName} ({user.role})
      </p>
      <button type="button" onClick={signOut}>
        Odhlásit se
      </button>
      <button
        type="button"
        onClick={() => {
          authorizedRequest('/items').catch(() => {});
        }}
      >
        Načíst chráněná data
      </button>
    </div>
  );
}

describe('LoginForm and AuthContext', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates empty or whitespace inputs without calling API', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>,
    );

    await user.type(screen.getByLabelText('Uživatelské jméno'), '   ');
    await user.type(screen.getByLabelText('Heslo'), '   ');
    await user.click(screen.getByRole('button', { name: 'Přihlásit se' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Vyplňte uživatelské jméno i heslo.');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('signs in via POST /auth/login, verifies identity via GET /auth/me, and never writes storage', async () => {
    const user = userEvent.setup();
    const storageSetItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        createMockResponse({
          status: 200,
          body: {
            token: 'a'.repeat(64),
            expiresAt: '2026-12-26T15:00:00.000Z',
            user: { id: 'alice', displayName: 'alice', role: 'editor' },
          },
        }),
      )
      .mockResolvedValueOnce(
        createMockResponse({
          status: 200,
          body: { id: 'alice', displayName: 'alice', role: 'editor' },
        }),
      );

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>,
    );

    await user.type(screen.getByLabelText('Uživatelské jméno'), 'alice');
    await user.type(screen.getByLabelText('Heslo'), 'demo-pass');
    await user.click(screen.getByRole('button', { name: 'Přihlásit se' }));

    expect(await screen.findByTestId('authenticated-user')).toHaveTextContent('alice (editor)');
    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      'http://127.0.0.1:3101/auth/login',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ username: 'alice', password: 'demo-pass' }),
      }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      'http://127.0.0.1:3101/auth/me',
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: `Bearer ${'a'.repeat(64)}` },
      }),
    );
    expect(storageSetItemSpy).not.toHaveBeenCalled();
  });

  it('shows role="alert" message on 401 INVALID_CREDENTIALS', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      createMockResponse({
        status: 401,
        body: { errorCode: 'INVALID_CREDENTIALS' },
      }),
    );

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>,
    );

    await user.type(screen.getByLabelText('Uživatelské jméno'), 'alice');
    await user.type(screen.getByLabelText('Heslo'), 'bad-pass');
    await user.click(screen.getByRole('button', { name: 'Přihlásit se' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Neplatné uživatelské jméno nebo heslo.',
    );
  });

  it('prevents double submission while login request is in flight', async () => {
    const user = userEvent.setup();
    let resolveLogin;
    const loginPromise = new Promise((resolve) => {
      resolveLogin = resolve;
    });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockReturnValueOnce(loginPromise)
      .mockResolvedValueOnce(
        createMockResponse({
          status: 200,
          body: { id: 'alice', displayName: 'alice', role: 'editor' },
        }),
      );

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>,
    );

    await user.type(screen.getByLabelText('Uživatelské jméno'), 'alice');
    await user.type(screen.getByLabelText('Heslo'), 'demo-pass');

    const submitButton = screen.getByRole('button', { name: 'Přihlásit se' });
    await user.click(submitButton);

    expect(screen.getByRole('button', { name: 'Přihlašování…' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Přihlašování…' }));
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    resolveLogin(
      createMockResponse({
        status: 200,
        body: {
          token: 'b'.repeat(64),
          expiresAt: '2026-12-26T15:00:00.000Z',
          user: { id: 'alice', displayName: 'alice', role: 'editor' },
        },
      }),
    );

    expect(await screen.findByTestId('authenticated-user')).toHaveTextContent('alice (editor)');
  });

  it('signs out via POST /auth/logout with empty JSON object and clears session', async () => {
    const user = userEvent.setup();
    const token = 'c'.repeat(64);
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        createMockResponse({
          status: 200,
          body: {
            token,
            expiresAt: '2026-12-26T15:00:00.000Z',
            user: { id: 'viewer', displayName: 'viewer', role: 'viewer' },
          },
        }),
      )
      .mockResolvedValueOnce(
        createMockResponse({
          status: 200,
          body: { id: 'viewer', displayName: 'viewer', role: 'viewer' },
        }),
      )
      .mockResolvedValueOnce(createMockResponse({ status: 204 }));

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>,
    );

    await user.type(screen.getByLabelText('Uživatelské jméno'), 'viewer');
    await user.type(screen.getByLabelText('Heslo'), 'demo-pass');
    await user.click(screen.getByRole('button', { name: 'Přihlásit se' }));

    expect(await screen.findByTestId('authenticated-user')).toHaveTextContent('viewer (viewer)');

    await user.click(screen.getByRole('button', { name: 'Odhlásit se' }));

    expect(await screen.findByRole('heading', { name: 'Přihlášení' })).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenNthCalledWith(
        3,
        'http://127.0.0.1:3101/auth/logout',
        expect.objectContaining({
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: '{}',
        }),
      );
    });
  });

  it('clears session, aborts session signal, and shows alert on 401 UNAUTHENTICATED', async () => {
    const user = userEvent.setup();
    const token = 'e'.repeat(64);
    let capturedSignal;

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        createMockResponse({
          status: 200,
          body: {
            token,
            expiresAt: '2026-12-26T15:00:00.000Z',
            user: { id: 'alice', displayName: 'alice', role: 'editor' },
          },
        }),
      )
      .mockResolvedValueOnce(
        createMockResponse({
          status: 200,
          body: { id: 'alice', displayName: 'alice', role: 'editor' },
        }),
      )
      .mockImplementationOnce((_url, options) => {
        capturedSignal = options.signal;
        return Promise.resolve(
          createMockResponse({
            status: 401,
            body: { errorCode: 'UNAUTHENTICATED' },
          }),
        );
      });

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>,
    );

    await user.type(screen.getByLabelText('Uživatelské jméno'), 'alice');
    await user.type(screen.getByLabelText('Heslo'), 'demo-pass');
    await user.click(screen.getByRole('button', { name: 'Přihlásit se' }));
    expect(await screen.findByTestId('authenticated-user')).toHaveTextContent('alice (editor)');

    await user.click(screen.getByRole('button', { name: 'Načíst chráněná data' }));

    expect(await screen.findByRole('heading', { name: 'Přihlášení' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Relace vypršela nebo byla ukončena. Přihlaste se znovu.',
    );
    expect(capturedSignal.aborted).toBe(true);
  });
});
