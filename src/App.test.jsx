import { render, screen } from '@testing-library/react';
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

  it('allows signing in, displays identity in header, and signs back out', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        createMockResponse({
          status: 200,
          body: {
            token: 'd'.repeat(64),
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
      .mockResolvedValueOnce(createMockResponse({ status: 204 }));

    render(<App />);

    await user.type(screen.getByLabelText('Uživatelské jméno'), 'alice');
    await user.type(screen.getByLabelText('Heslo'), 'demo-pass');
    await user.click(screen.getByRole('button', { name: 'Přihlásit se' }));

    expect(await screen.findByRole('heading', { name: 'Přehled relace' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Odhlásit se' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Odhlásit se' }));
    expect(await screen.findByRole('heading', { name: 'Přihlášení' })).toBeInTheDocument();
  });
});
