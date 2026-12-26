import { useRef, useState } from 'react';
import { isAbortError } from '../../shared/api/httpClient.js';
import { useAuth } from './useAuth.js';

export default function LoginForm() {
  const { signIn, sessionMessage } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }

    const trimmedUsername = username.trim();
    if (!trimmedUsername || !/\S/.test(password)) {
      setErrorMessage('Vyplňte uživatelské jméno i heslo.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await signIn({ username: trimmedUsername, password });
    } catch (error) {
      if (!isAbortError(error)) {
        setErrorMessage(error?.message || 'Přihlášení se nezdařilo.');
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  const activeAlert = errorMessage || sessionMessage;

  return (
    <section className="card login-card" aria-labelledby="login-heading">
      <h2 id="login-heading">Přihlášení</h2>
      <p className="muted">Přihlaste se pro zobrazení katalogu vybavení a vlastních výpůjček.</p>

      {activeAlert && (
        <p role="alert" className="alert alert-error">
          {activeAlert}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="stack">
        <div className="field">
          <label htmlFor="login-username">Uživatelské jméno</label>
          <input
            id="login-username"
            name="username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            disabled={isSubmitting}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="login-password">Heslo</label>
          <input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={isSubmitting}
            required
          />
        </div>

        <button type="submit" className="button button-primary" disabled={isSubmitting}>
          {isSubmitting ? 'Přihlašování…' : 'Přihlásit se'}
        </button>
      </form>

      <aside className="demo-accounts" aria-label="Cvičné účty">
        <h3>Cvičné účty</h3>
        <p className="muted">
          Heslo pro všechny účty: <code>demo-pass</code>
        </p>
        <ul>
          <li>
            <code>alice</code> / <code>bob</code> — role <strong>editor</strong> (vytváření a
            vracení výpůjček)
          </li>
          <li>
            <code>viewer</code> — role <strong>viewer</strong> (pouze čtení)
          </li>
        </ul>
      </aside>
    </section>
  );
}
