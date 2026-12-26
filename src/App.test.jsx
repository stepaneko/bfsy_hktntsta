import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App.jsx';

function createMockResponse({ status = 200, body = null } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: vi.fn().mockResolvedValue(body === null ? '' : JSON.stringify(body)),
  };
}

const ITEMS = [
  { id: 'i1', name: 'Projector', description: 'Portable projector', total: 1, available: 1 },
  { id: 'i2', name: 'Laptop', description: 'Laptop', total: 3, available: 2 },
];

describe('App', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders application heading and login form when unauthenticated', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Výpůjčky vybavení' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Přihlášení' })).toBeInTheDocument();
    expect(screen.getByLabelText('Uživatelské jméno')).toBeInTheDocument();
    expect(screen.getByLabelText('Heslo')).toBeInTheDocument();
  });

  it('isolates private data when switching users (viewer -> logout -> alice)', async () => {
    const user = userEvent.setup();
    const viewerToken = 'a'.repeat(64);
    const aliceToken = 'b'.repeat(64);

    vi.spyOn(globalThis, 'fetch').mockImplementation((url, options = {}) => {
      const path = new URL(url).pathname;
      const authHeader = options.headers?.Authorization;

      if (path === '/auth/login' && options.method === 'POST') {
        const body = JSON.parse(options.body);
        if (body.username === 'viewer') {
          return Promise.resolve(
            createMockResponse({
              status: 200,
              body: {
                token: viewerToken,
                expiresAt: '2026-12-26T17:00:00.000Z',
                user: { id: 'viewer', displayName: 'viewer', role: 'viewer' },
              },
            }),
          );
        }
        return Promise.resolve(
          createMockResponse({
            status: 200,
            body: {
              token: aliceToken,
              expiresAt: '2026-12-26T17:00:00.000Z',
              user: { id: 'alice', displayName: 'alice', role: 'editor' },
            },
          }),
        );
      }

      if (path === '/auth/me') {
        if (authHeader === `Bearer ${viewerToken}`) {
          return Promise.resolve(
            createMockResponse({
              status: 200,
              body: { id: 'viewer', displayName: 'viewer', role: 'viewer' },
            }),
          );
        }
        return Promise.resolve(
          createMockResponse({
            status: 200,
            body: { id: 'alice', displayName: 'alice', role: 'editor' },
          }),
        );
      }

      if (path === '/auth/logout') {
        return Promise.resolve(createMockResponse({ status: 204 }));
      }

      if (path === '/items') {
        return Promise.resolve(createMockResponse({ status: 200, body: ITEMS }));
      }

      if (path === '/loans') {
        if (authHeader === `Bearer ${viewerToken}`) {
          return Promise.resolve(
            createMockResponse({
              status: 200,
              body: [
                {
                  id: 'v1',
                  itemId: 'i2',
                  ownerId: 'viewer',
                  status: 'active',
                  createdAt: '2026-12-26T10:00:00.000Z',
                },
              ],
            }),
          );
        }
        return Promise.resolve(createMockResponse({ status: 200, body: [] }));
      }

      return Promise.resolve(createMockResponse({ status: 404, body: { errorCode: 'NOT_FOUND' } }));
    });

    render(<App />);

    await user.type(screen.getByLabelText('Uživatelské jméno'), 'viewer');
    await user.type(screen.getByLabelText('Heslo'), 'demo-pass');
    await user.click(screen.getByRole('button', { name: 'Přihlásit se' }));

    const viewerLoansSection = await screen.findByRole('region', { name: 'Moje výpůjčky' });
    expect(await within(viewerLoansSection).findByText('Laptop')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Odhlásit se' }));
    expect(await screen.findByRole('heading', { name: 'Přihlášení' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Moje výpůjčky' })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Uživatelské jméno'), 'alice');
    await user.type(screen.getByLabelText('Heslo'), 'demo-pass');
    await user.click(screen.getByRole('button', { name: 'Přihlásit se' }));

    const aliceLoansSection = await screen.findByRole('region', { name: 'Moje výpůjčky' });
    expect(
      await within(aliceLoansSection).findByText('Zatím nemáte žádné výpůjčky.'),
    ).toBeInTheDocument();
    expect(within(aliceLoansSection).queryByText('Laptop')).not.toBeInTheDocument();
  });

  it('clears private data and returns to login with alert when a protected call returns 401', async () => {
    const user = userEvent.setup();
    const token = 'c'.repeat(64);
    let sessionExpired = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation((url, options = {}) => {
      const path = new URL(url).pathname;

      if (path === '/auth/login') {
        return Promise.resolve(
          createMockResponse({
            status: 200,
            body: {
              token,
              expiresAt: '2026-12-26T17:00:00.000Z',
              user: { id: 'alice', displayName: 'alice', role: 'editor' },
            },
          }),
        );
      }

      if (path === '/auth/me') {
        return Promise.resolve(
          createMockResponse({
            status: 200,
            body: { id: 'alice', displayName: 'alice', role: 'editor' },
          }),
        );
      }

      if (path === '/items') {
        return Promise.resolve(createMockResponse({ status: 200, body: ITEMS }));
      }

      if (path === '/loans' && options.method === 'GET') {
        return Promise.resolve(createMockResponse({ status: 200, body: [] }));
      }

      if (path === '/loans' && options.method === 'POST' && sessionExpired) {
        return Promise.resolve(
          createMockResponse({ status: 401, body: { errorCode: 'UNAUTHENTICATED' } }),
        );
      }

      return Promise.resolve(createMockResponse({ status: 404, body: { errorCode: 'NOT_FOUND' } }));
    });

    render(<App />);

    await user.type(screen.getByLabelText('Uživatelské jméno'), 'alice');
    await user.type(screen.getByLabelText('Heslo'), 'demo-pass');
    await user.click(screen.getByRole('button', { name: 'Přihlásit se' }));

    const borrowButton = await screen.findByRole('button', { name: 'Vypůjčit Projector' });
    sessionExpired = true;
    await user.click(borrowButton);

    expect(await screen.findByRole('heading', { name: 'Přihlášení' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Relace vypršela nebo byla ukončena. Přihlaste se znovu.',
    );
    expect(screen.queryByRole('region', { name: 'Katalog vybavení' })).not.toBeInTheDocument();
  });
});
