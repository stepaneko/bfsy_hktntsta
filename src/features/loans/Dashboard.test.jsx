import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/useAuth.js';
import { ApiError } from '../../shared/api/httpClient.js';
import Dashboard from './Dashboard.jsx';

const SAMPLE_ITEMS = [
  { id: 'i1', name: 'Projector', description: 'Portable projector', total: 1, available: 1 },
  { id: 'i2', name: 'Laptop', description: 'Laptop', total: 3, available: 2 },
];

function renderDashboard({ user, authorizedRequest }) {
  const authValue = {
    token: 't'.repeat(64),
    user,
    isAuthenticated: true,
    sessionVersion: 1,
    sessionMessage: null,
    isLoggingOut: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
    clearSession: vi.fn(),
    handleUnauthorized: vi.fn(),
    authorizedRequest,
  };

  return render(
    <AuthContext.Provider value={authValue}>
      <Dashboard />
    </AuthContext.Provider>,
  );
}

describe('Dashboard', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('distinguishes loading, error with retry, and empty states', async () => {
    const user = userEvent.setup();
    let resolveFirstItems;
    const firstItemsPromise = new Promise((resolve) => {
      resolveFirstItems = resolve;
    });

    const authorizedRequest = vi.fn((path) => {
      if (path === '/items') {
        return firstItemsPromise;
      }
      if (path === '/loans') {
        return Promise.reject(
          new ApiError({ status: 500, errorCode: 'INTERNAL_ERROR' }),
        );
      }
      return Promise.reject(new Error(`Unexpected path: ${path}`));
    });

    renderDashboard({
      user: { id: 'alice', displayName: 'alice', role: 'editor' },
      authorizedRequest,
    });

    expect(screen.getByText('Načítám katalog vybavení…')).toBeInTheDocument();

    const loansSection = screen.getByRole('region', { name: 'Moje výpůjčky' });
    expect(await within(loansSection).findByRole('alert')).toHaveTextContent(
      'Na serveru došlo k neočekávané chybě.',
    );

    resolveFirstItems(SAMPLE_ITEMS);
    expect(await screen.findByText('Projector')).toBeInTheDocument();

    authorizedRequest.mockImplementation((path) => {
      if (path === '/loans') {
        return Promise.resolve([]);
      }
      return Promise.resolve(SAMPLE_ITEMS);
    });

    await user.click(within(loansSection).getByRole('button', { name: 'Zkusit znovu' }));
    expect(
      await within(loansSection).findByText('Zatím nemáte žádné výpůjčky.'),
    ).toBeInTheDocument();
  });

  it('creates a loan as editor, prevents double submit, and refreshes catalog and loans', async () => {
    const user = userEvent.setup();
    let currentItems = SAMPLE_ITEMS;
    let currentLoans = [];
    let resolveCreate;

    const authorizedRequest = vi.fn((path, options = {}) => {
      if (path === '/items' && options.method === 'GET') {
        return Promise.resolve(currentItems);
      }
      if (path === '/loans' && options.method === 'GET') {
        return Promise.resolve(currentLoans);
      }
      if (path === '/loans' && options.method === 'POST') {
        return new Promise((resolve) => {
          resolveCreate = resolve;
        });
      }
      return Promise.reject(new Error(`Unexpected request: ${options.method} ${path}`));
    });

    renderDashboard({
      user: { id: 'alice', displayName: 'alice', role: 'editor' },
      authorizedRequest,
    });

    const borrowButton = await screen.findByRole('button', { name: 'Vypůjčit Projector' });
    await user.click(borrowButton);

    const pendingButton = screen.getByRole('button', { name: 'Odesílání výpůjčky Projector' });
    expect(pendingButton).toBeDisabled();
    await user.click(pendingButton);

    const postCalls = authorizedRequest.mock.calls.filter(
      ([path, opts]) => path === '/loans' && opts?.method === 'POST',
    );
    expect(postCalls).toHaveLength(1);
    expect(postCalls[0][1].body).toEqual({ itemId: 'i1' });

    const createdLoan = {
      id: 'loan-1',
      itemId: 'i1',
      ownerId: 'alice',
      status: 'active',
      createdAt: '2026-12-26T15:30:00.000Z',
    };
    currentItems = [
      { id: 'i1', name: 'Projector', description: 'Portable projector', total: 1, available: 0 },
      { id: 'i2', name: 'Laptop', description: 'Laptop', total: 3, available: 2 },
    ];
    currentLoans = [createdLoan];
    resolveCreate(createdLoan);

    expect(
      await screen.findByText('Výpůjčka položky „Projector“ byla úspěšně vytvořena.'),
    ).toBeInTheDocument();

    const loansSection = screen.getByRole('region', { name: 'Moje výpůjčky' });
    expect(await within(loansSection).findByText('Projector')).toBeInTheDocument();
    expect(within(loansSection).getByText('Aktivní')).toBeInTheDocument();

    const unavailableButton = await screen.findByRole('button', {
      name: 'Projector — nedostupné',
    });
    expect(unavailableButton).toBeDisabled();
  });

  it('shows error without pretending success and refreshes catalog on 409 UNAVAILABLE', async () => {
    const user = userEvent.setup();
    let catalogFetches = 0;

    const authorizedRequest = vi.fn((path, options = {}) => {
      if (path === '/items' && options.method === 'GET') {
        catalogFetches += 1;
        if (catalogFetches === 1) {
          return Promise.resolve(SAMPLE_ITEMS);
        }
        return Promise.resolve([
          { id: 'i1', name: 'Projector', description: 'Portable projector', total: 1, available: 0 },
          { id: 'i2', name: 'Laptop', description: 'Laptop', total: 3, available: 2 },
        ]);
      }
      if (path === '/loans' && options.method === 'GET') {
        return Promise.resolve([]);
      }
      if (path === '/loans' && options.method === 'POST') {
        return Promise.reject(
          new ApiError({ status: 409, errorCode: 'UNAVAILABLE' }),
        );
      }
      return Promise.reject(new Error(`Unexpected request: ${options.method} ${path}`));
    });

    renderDashboard({
      user: { id: 'alice', displayName: 'alice', role: 'editor' },
      authorizedRequest,
    });

    const borrowButton = await screen.findByRole('button', { name: 'Vypůjčit Projector' });
    await user.click(borrowButton);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Vybraná položka momentálně nemá žádný volný kus.');
    expect(
      screen.queryByText(/byla úspěšně vytvořena/i),
    ).not.toBeInTheDocument();

    await waitFor(() => {
      expect(catalogFetches).toBe(2);
    });
    expect(
      await screen.findByRole('button', { name: 'Projector — nedostupné' }),
    ).toBeDisabled();
  });

  it('renders read-only catalog without borrow actions for viewer role', async () => {
    const authorizedRequest = vi.fn((path) => {
      if (path === '/items') {
        return Promise.resolve(SAMPLE_ITEMS);
      }
      if (path === '/loans') {
        return Promise.resolve([
          {
            id: 'v1',
            itemId: 'i2',
            ownerId: 'viewer',
            status: 'active',
            createdAt: '2026-12-26T10:00:00.000Z',
          },
        ]);
      }
      return Promise.reject(new Error(`Unexpected path: ${path}`));
    });

    renderDashboard({
      user: { id: 'viewer', displayName: 'viewer', role: 'viewer' },
      authorizedRequest,
    });

    expect(
      screen.getByText(/Účet má oprávnění pouze pro čtení/i),
    ).toBeInTheDocument();
    expect(await screen.findByText('Projector')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Vypůjčit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Vrátit/i })).not.toBeInTheDocument();

    const loansSection = screen.getByRole('region', { name: 'Moje výpůjčky' });
    expect(await within(loansSection).findByText('Laptop')).toBeInTheDocument();
  });

  it('returns an active loan after inline confirmation, prevents double submit, and refreshes data', async () => {
    const user = userEvent.setup();
    let currentItems = [
      { id: 'i1', name: 'Projector', description: 'Portable projector', total: 1, available: 0 },
      { id: 'i2', name: 'Laptop', description: 'Laptop', total: 3, available: 2 },
    ];
    let currentLoans = [
      {
        id: 'loan-1',
        itemId: 'i1',
        ownerId: 'alice',
        status: 'active',
        createdAt: '2026-12-26T15:00:00.000Z',
      },
    ];
    let resolveReturn;

    const authorizedRequest = vi.fn((path, options = {}) => {
      if (path === '/items' && options.method === 'GET') {
        return Promise.resolve(currentItems);
      }
      if (path === '/loans' && options.method === 'GET') {
        return Promise.resolve(currentLoans);
      }
      if (path === '/loans/loan-1/return' && options.method === 'POST') {
        return new Promise((resolve) => {
          resolveReturn = resolve;
        });
      }
      return Promise.reject(new Error(`Unexpected request: ${options.method} ${path}`));
    });

    renderDashboard({
      user: { id: 'alice', displayName: 'alice', role: 'editor' },
      authorizedRequest,
    });

    const loansSection = screen.getByRole('region', { name: 'Moje výpůjčky' });
    const returnButton = await within(loansSection).findByRole('button', {
      name: 'Vrátit Projector',
    });

    // Zrušení inline potvrzení neodešle požadavek
    await user.click(returnButton);
    await user.click(
      within(loansSection).getByRole('button', { name: 'Zrušit vrácení Projector' }),
    );
    expect(
      authorizedRequest.mock.calls.filter(([path]) => path === '/loans/loan-1/return'),
    ).toHaveLength(0);

    // Potvrzení vrácení odešle POST /loans/{id}/return s tělem {}
    await user.click(within(loansSection).getByRole('button', { name: 'Vrátit Projector' }));
    await user.click(
      within(loansSection).getByRole('button', { name: 'Potvrdit vrácení Projector' }),
    );

    const pendingButton = within(loansSection).getByRole('button', { name: 'Vracím Projector' });
    expect(pendingButton).toBeDisabled();
    await user.click(pendingButton);

    const returnCalls = authorizedRequest.mock.calls.filter(
      ([path, opts]) => path === '/loans/loan-1/return' && opts?.method === 'POST',
    );
    expect(returnCalls).toHaveLength(1);
    expect(returnCalls[0][1].body).toEqual({});

    const returnedLoan = { ...currentLoans[0], status: 'returned' };
    currentItems = SAMPLE_ITEMS;
    currentLoans = [returnedLoan];
    resolveReturn(returnedLoan);

    expect(
      await screen.findByText('Výpůjčka položky „Projector“ byla úspěšně vrácena.'),
    ).toBeInTheDocument();
    expect(await within(loansSection).findByText('Vráceno')).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Vypůjčit Projector' }),
    ).toBeEnabled();
  });

  it('shows error without pretending success and refreshes data on 409 ALREADY_RETURNED', async () => {
    const user = userEvent.setup();
    let catalogFetches = 0;
    let loansFetches = 0;

    const authorizedRequest = vi.fn((path, options = {}) => {
      if (path === '/items' && options.method === 'GET') {
        catalogFetches += 1;
        return Promise.resolve(SAMPLE_ITEMS);
      }
      if (path === '/loans' && options.method === 'GET') {
        loansFetches += 1;
        if (loansFetches === 1) {
          return Promise.resolve([
            {
              id: 'loan-1',
              itemId: 'i1',
              ownerId: 'alice',
              status: 'active',
              createdAt: '2026-12-26T15:00:00.000Z',
            },
          ]);
        }
        return Promise.resolve([
          {
            id: 'loan-1',
            itemId: 'i1',
            ownerId: 'alice',
            status: 'returned',
            createdAt: '2026-12-26T15:00:00.000Z',
          },
        ]);
      }
      if (path === '/loans/loan-1/return' && options.method === 'POST') {
        return Promise.reject(
          new ApiError({ status: 409, errorCode: 'ALREADY_RETURNED' }),
        );
      }
      return Promise.reject(new Error(`Unexpected request: ${options.method} ${path}`));
    });

    renderDashboard({
      user: { id: 'alice', displayName: 'alice', role: 'editor' },
      authorizedRequest,
    });

    const loansSection = screen.getByRole('region', { name: 'Moje výpůjčky' });
    await user.click(await within(loansSection).findByRole('button', { name: 'Vrátit Projector' }));
    await user.click(
      within(loansSection).getByRole('button', { name: 'Potvrdit vrácení Projector' }),
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Tato výpůjčka již byla vrácena.');
    expect(screen.queryByText(/byla úspěšně vrácena/i)).not.toBeInTheDocument();

    await waitFor(() => {
      expect(catalogFetches).toBe(2);
      expect(loansFetches).toBe(2);
    });
    expect(await within(loansSection).findByText('Vráceno')).toBeInTheDocument();
  });

  it('formats loan createdAt using cs-CZ medium date and short time inside <time dateTime>', async () => {
    const morningIso = '2026-01-05T08:09:42';
    const afternoonIso = '2026-12-26T15:57:30';
    const expectedFormatter = new Intl.DateTimeFormat('cs-CZ', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const authorizedRequest = vi.fn((path) => {
      if (path === '/items') {
        return Promise.resolve(SAMPLE_ITEMS);
      }
      if (path === '/loans') {
        return Promise.resolve([
          {
            id: 'loan-morning',
            itemId: 'i1',
            ownerId: 'alice',
            status: 'active',
            createdAt: morningIso,
          },
          {
            id: 'loan-afternoon',
            itemId: 'i2',
            ownerId: 'alice',
            status: 'returned',
            createdAt: afternoonIso,
          },
        ]);
      }
      return Promise.reject(new Error(`Unexpected path: ${path}`));
    });

    renderDashboard({
      user: { id: 'alice', displayName: 'alice', role: 'editor' },
      authorizedRequest,
    });

    const loansSection = screen.getByRole('region', { name: 'Moje výpůjčky' });
    const morningText = expectedFormatter.format(new Date(morningIso));
    const afternoonText = expectedFormatter.format(new Date(afternoonIso));

    const morningTime = await within(loansSection).findByText(morningText);
    expect(morningTime.tagName).toBe('TIME');
    expect(morningTime).toHaveAttribute('dateTime', morningIso);
    expect(morningTime.textContent).toMatch(/5\.\s*1\.\s*2026.*8:09/);

    const afternoonTime = within(loansSection).getByText(afternoonText);
    expect(afternoonTime.tagName).toBe('TIME');
    expect(afternoonTime).toHaveAttribute('dateTime', afternoonIso);
    expect(afternoonTime.textContent).toMatch(/26\.\s*12\.\s*2026.*15:57/);
  });
});
