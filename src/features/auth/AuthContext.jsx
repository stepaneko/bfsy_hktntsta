import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { request } from '../../shared/api/httpClient.js';
import { getMe as getMeApi, login as loginApi, logout as logoutApi } from './authApi.js';
import { AuthContext } from './useAuth.js';

const SESSION_EXPIRED_MESSAGE = 'Relace vypršela nebo byla ukončena. Přihlaste se znovu.';

function combineSignals(sessionSignal, callerSignal) {
  if (!callerSignal) {
    return sessionSignal;
  }
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function') {
    return AbortSignal.any([sessionSignal, callerSignal]);
  }
  const combined = new AbortController();
  const abort = () => combined.abort();
  if (sessionSignal.aborted || callerSignal.aborted) {
    combined.abort();
    return combined.signal;
  }
  sessionSignal.addEventListener('abort', abort, { once: true });
  callerSignal.addEventListener('abort', abort, { once: true });
  return combined.signal;
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [sessionVersion, setSessionVersion] = useState(0);
  const [sessionMessage, setSessionMessage] = useState(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const tokenRef = useRef(null);
  const loggingOutRef = useRef(false);
  const sessionAbortRef = useRef(new AbortController());

  const resetSessionController = useCallback(() => {
    sessionAbortRef.current.abort();
    sessionAbortRef.current = new AbortController();
    return sessionAbortRef.current;
  }, []);

  const clearSession = useCallback(
    (message = null) => {
      resetSessionController();
      tokenRef.current = null;
      setToken(null);
      setUser(null);
      setSessionVersion((version) => version + 1);
      setSessionMessage(message);
    },
    [resetSessionController],
  );

  const handleUnauthorized = useCallback(() => {
    if (!tokenRef.current) {
      return;
    }
    clearSession(SESSION_EXPIRED_MESSAGE);
  }, [clearSession]);

  const signIn = useCallback(
    async ({ username, password }) => {
      const controller = resetSessionController();
      tokenRef.current = null;
      setToken(null);
      setUser(null);
      setSessionMessage(null);

      try {
        const loginResult = await loginApi({ username, password }, { signal: controller.signal });
        const identity = await getMeApi(loginResult.token, { signal: controller.signal });

        if (controller.signal.aborted) {
          return null;
        }

        tokenRef.current = loginResult.token;
        setToken(loginResult.token);
        setUser(identity);
        setSessionVersion((version) => version + 1);
        setSessionMessage(null);
        return identity;
      } catch (error) {
        tokenRef.current = null;
        setToken(null);
        setUser(null);
        throw error;
      }
    },
    [resetSessionController],
  );

  const signOut = useCallback(async () => {
    if (loggingOutRef.current) {
      return;
    }
    loggingOutRef.current = true;
    setIsLoggingOut(true);

    const activeToken = tokenRef.current;
    clearSession(null);

    try {
      if (activeToken) {
        await logoutApi(activeToken);
      }
    } catch {
      // Lokální relace je již vymazaná; případná chyba serveru při logoutu neblokuje odhlášení.
    } finally {
      loggingOutRef.current = false;
      setIsLoggingOut(false);
    }
  }, [clearSession]);

  const authorizedRequest = useCallback(
    (path, options = {}) => {
      const activeToken = tokenRef.current;
      const signal = combineSignals(sessionAbortRef.current.signal, options.signal);
      return request(path, {
        ...options,
        token: activeToken,
        signal,
        onUnauthorized: handleUnauthorized,
      });
    },
    [handleUnauthorized],
  );

  useEffect(() => {
    return () => {
      sessionAbortRef.current.abort();
    };
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token && user),
      sessionVersion,
      sessionMessage,
      isLoggingOut,
      signIn,
      signOut,
      clearSession,
      handleUnauthorized,
      authorizedRequest,
    }),
    [
      token,
      user,
      sessionVersion,
      sessionMessage,
      isLoggingOut,
      signIn,
      signOut,
      clearSession,
      handleUnauthorized,
      authorizedRequest,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
