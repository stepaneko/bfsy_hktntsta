import { AuthProvider } from './features/auth/AuthContext.jsx';
import LoginForm from './features/auth/LoginForm.jsx';
import { useAuth } from './features/auth/useAuth.js';
import Dashboard from './features/loans/Dashboard.jsx';

function AppShell() {
  const { user, isAuthenticated, sessionVersion, isLoggingOut, signOut } = useAuth();

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>Výpůjčky vybavení</h1>
        </div>

        {isAuthenticated && (
          <div className="user-bar" aria-label="Přihlášený uživatel">
            <span className="user-identity">
              <strong>{user.displayName}</strong> <span className="badge">{user.role}</span>
            </span>
            <button
              type="button"
              className="button button-secondary"
              onClick={signOut}
              disabled={isLoggingOut}
            >
              {isLoggingOut ? 'Odhlašování…' : 'Odhlásit se'}
            </button>
          </div>
        )}
      </header>

      <main className="app-main">
        {!isAuthenticated ? (
          <LoginForm />
        ) : (
          <Dashboard key={`${sessionVersion}-${user.id}`} />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
