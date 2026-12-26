import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isAbortError } from '../../shared/api/httpClient.js';
import { useAuth } from '../auth/useAuth.js';
import { getItems } from '../catalog/catalogApi.js';
import CatalogList from '../catalog/CatalogList.jsx';
import { createLoan, getLoans, returnLoan } from './loansApi.js';
import LoansList from './LoansList.jsx';

export default function Dashboard() {
  const { user, authorizedRequest } = useAuth();
  const isEditor = user?.role === 'editor';

  const [items, setItems] = useState([]);
  const [catalogStatus, setCatalogStatus] = useState('loading');
  const [catalogError, setCatalogError] = useState(null);

  const [loans, setLoans] = useState([]);
  const [loansStatus, setLoansStatus] = useState('loading');
  const [loansError, setLoansError] = useState(null);

  const [borrowingItemId, setBorrowingItemId] = useState(null);
  const [returningLoanId, setReturningLoanId] = useState(null);
  const [mutationError, setMutationError] = useState(null);
  const [mutationSuccess, setMutationSuccess] = useState(null);

  const mountedRef = useRef(true);
  const mutatingRef = useRef(false);
  const catalogAbortRef = useRef(null);
  const loansAbortRef = useRef(null);
  const catalogReqIdRef = useRef(0);
  const loansReqIdRef = useRef(0);

  const isMutating = borrowingItemId !== null || returningLoanId !== null;

  const loadCatalog = useCallback(
    async ({ silent = false } = {}) => {
      catalogAbortRef.current?.abort();
      const controller = new AbortController();
      catalogAbortRef.current = controller;
      const requestId = ++catalogReqIdRef.current;

      if (!silent) {
        setCatalogStatus('loading');
        setCatalogError(null);
      }

      try {
        const data = await getItems(authorizedRequest, { signal: controller.signal });
        if (!mountedRef.current || requestId !== catalogReqIdRef.current) {
          return;
        }
        setItems(Array.isArray(data) ? data : []);
        setCatalogStatus('success');
        setCatalogError(null);
      } catch (error) {
        if (
          !mountedRef.current ||
          requestId !== catalogReqIdRef.current ||
          isAbortError(error) ||
          error?.status === 401
        ) {
          return;
        }
        setCatalogStatus('error');
        setCatalogError(error?.message || 'Nepodařilo se načíst katalog vybavení.');
      }
    },
    [authorizedRequest],
  );

  const loadLoans = useCallback(
    async ({ silent = false } = {}) => {
      loansAbortRef.current?.abort();
      const controller = new AbortController();
      loansAbortRef.current = controller;
      const requestId = ++loansReqIdRef.current;

      if (!silent) {
        setLoansStatus('loading');
        setLoansError(null);
      }

      try {
        const data = await getLoans(authorizedRequest, { signal: controller.signal });
        if (!mountedRef.current || requestId !== loansReqIdRef.current) {
          return;
        }
        setLoans(Array.isArray(data) ? data : []);
        setLoansStatus('success');
        setLoansError(null);
      } catch (error) {
        if (
          !mountedRef.current ||
          requestId !== loansReqIdRef.current ||
          isAbortError(error) ||
          error?.status === 401
        ) {
          return;
        }
        setLoansStatus('error');
        setLoansError(error?.message || 'Nepodařilo se načíst vaše výpůjčky.');
      }
    },
    [authorizedRequest],
  );

  useEffect(() => {
    mountedRef.current = true;
    loadCatalog();
    loadLoans();

    return () => {
      mountedRef.current = false;
      catalogAbortRef.current?.abort();
      loansAbortRef.current?.abort();
    };
  }, [loadCatalog, loadLoans]);

  const handleRefreshAll = useCallback(() => {
    setMutationError(null);
    setMutationSuccess(null);
    loadCatalog();
    loadLoans();
  }, [loadCatalog, loadLoans]);

  const handleBorrow = useCallback(
    async (item) => {
      if (!isEditor || mutatingRef.current) {
        return;
      }

      mutatingRef.current = true;
      setBorrowingItemId(item.id);
      setMutationError(null);
      setMutationSuccess(null);

      try {
        await createLoan(authorizedRequest, item.id);
        if (!mountedRef.current) {
          return;
        }
        setMutationSuccess(`Výpůjčka položky „${item.name}“ byla úspěšně vytvořena.`);
        await Promise.allSettled([
          loadCatalog({ silent: true }),
          loadLoans({ silent: true }),
        ]);
      } catch (error) {
        if (!mountedRef.current || isAbortError(error) || error?.status === 401) {
          return;
        }
        const message = error?.message || 'Vytvoření výpůjčky se nezdařilo.';
        setMutationError(
          error?.status === 409 ? `${message} Katalog a výpůjčky byly obnoveny ze serveru.` : message,
        );
        await Promise.allSettled([
          loadCatalog({ silent: true }),
          loadLoans({ silent: true }),
        ]);
      } finally {
        mutatingRef.current = false;
        if (mountedRef.current) {
          setBorrowingItemId(null);
        }
      }
    },
    [authorizedRequest, isEditor, loadCatalog, loadLoans],
  );

  const handleReturnLoan = useCallback(
    async (loan, itemName) => {
      if (!isEditor || mutatingRef.current) {
        return;
      }

      mutatingRef.current = true;
      setReturningLoanId(loan.id);
      setMutationError(null);
      setMutationSuccess(null);

      try {
        await returnLoan(authorizedRequest, loan.id);
        if (!mountedRef.current) {
          return;
        }
        setMutationSuccess(`Výpůjčka položky „${itemName}“ byla úspěšně vrácena.`);
        await Promise.allSettled([
          loadCatalog({ silent: true }),
          loadLoans({ silent: true }),
        ]);
      } catch (error) {
        if (!mountedRef.current || isAbortError(error) || error?.status === 401) {
          return;
        }
        const message = error?.message || 'Vrácení výpůjčky se nezdařilo.';
        setMutationError(
          error?.status === 409 ? `${message} Katalog a výpůjčky byly obnoveny ze serveru.` : message,
        );
        await Promise.allSettled([
          loadCatalog({ silent: true }),
          loadLoans({ silent: true }),
        ]);
      } finally {
        mutatingRef.current = false;
        if (mountedRef.current) {
          setReturningLoanId(null);
        }
      }
    },
    [authorizedRequest, isEditor, loadCatalog, loadLoans],
  );

  const itemsById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

  return (
    <div className="dashboard">
      <div className="workspace-bar">
        <p className="muted workspace-summary">
          Přihlášený uživatel: <strong>{user.displayName}</strong> ({user.role})
        </p>
        <button
          type="button"
          className="button button-secondary"
          onClick={handleRefreshAll}
          disabled={isMutating}
        >
          Obnovit data
        </button>
      </div>

      {mutationError && (
        <p role="alert" className="alert alert-error">
          {mutationError}
        </p>
      )}

      {mutationSuccess && (
        <p role="status" aria-live="polite" className="alert alert-success">
          {mutationSuccess}
        </p>
      )}

      <div className="dashboard-grid">
        <CatalogList
          items={items}
          status={catalogStatus}
          errorMessage={catalogError}
          onRetry={() => loadCatalog()}
          canBorrow={isEditor}
          borrowingItemId={borrowingItemId}
          isMutating={isMutating}
          onBorrow={handleBorrow}
        />

        <LoansList
          loans={loans}
          itemsById={itemsById}
          status={loansStatus}
          errorMessage={loansError}
          onRetry={() => loadLoans()}
          canReturn={isEditor}
          returningLoanId={returningLoanId}
          isMutating={isMutating}
          onReturn={handleReturnLoan}
        />
      </div>
    </div>
  );
}
