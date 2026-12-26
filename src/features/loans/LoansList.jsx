import { useState } from 'react';
import SectionState from '../../shared/components/SectionState.jsx';

const STATUS_LABELS = {
  active: 'Aktivní',
  returned: 'Vráceno',
};

function formatDateTime(isoString) {
  if (!isoString) {
    return '—';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat('cs-CZ', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export default function LoansList({
  loans,
  itemsById,
  status,
  errorMessage,
  onRetry,
  canReturn = false,
  returningLoanId = null,
  isMutating = false,
  onReturn,
}) {
  const [confirmingLoanId, setConfirmingLoanId] = useState(null);

  return (
    <section className="card" aria-labelledby="loans-heading">
      <div className="section-header">
        <h2 id="loans-heading">Moje výpůjčky</h2>
      </div>

      <SectionState
        status={status}
        isEmpty={loans.length === 0}
        loadingMessage="Načítám vaše výpůjčky…"
        emptyMessage="Zatím nemáte žádné výpůjčky."
        errorMessage={errorMessage}
        onRetry={onRetry}
      >
        <div className="table-wrap">
          <table className="data-table">
            <caption className="sr-only">Seznam vlastních výpůjček</caption>
            <thead>
              <tr>
                <th scope="col">Položka</th>
                <th scope="col">Stav</th>
                <th scope="col">Vytvořeno</th>
                {canReturn && <th scope="col">Akce</th>}
              </tr>
            </thead>
            <tbody>
              {loans.map((loan) => {
                const catalogItem = itemsById.get(loan.itemId);
                const itemName = catalogItem ? catalogItem.name : loan.itemId;
                const statusLabel = STATUS_LABELS[loan.status] || loan.status;
                const isActive = loan.status === 'active';
                const isThisReturning = returningLoanId === loan.id;
                const isConfirming = confirmingLoanId === loan.id;

                return (
                  <tr key={loan.id}>
                    <td>
                      <strong>{itemName}</strong>
                    </td>
                    <td>
                      <span className={`status-badge status-${loan.status}`}>{statusLabel}</span>
                    </td>
                    <td>
                      <time dateTime={loan.createdAt}>{formatDateTime(loan.createdAt)}</time>
                    </td>
                    {canReturn && (
                      <td>
                        {!isActive ? (
                          <span className="muted">—</span>
                        ) : isThisReturning ? (
                          <button
                            type="button"
                            className="button button-secondary"
                            disabled
                            aria-label={`Vracím ${itemName}`}
                          >
                            Vracím…
                          </button>
                        ) : isConfirming ? (
                          <div
                            className="inline-actions"
                            role="group"
                            aria-label={`Potvrzení vrácení ${itemName}`}
                          >
                            <button
                              type="button"
                              className="button button-primary"
                              disabled={isMutating}
                              aria-label={`Potvrdit vrácení ${itemName}`}
                              onClick={() => {
                                setConfirmingLoanId(null);
                                onReturn(loan, itemName);
                              }}
                            >
                              Potvrdit vrácení
                            </button>
                            <button
                              type="button"
                              className="button button-secondary"
                              disabled={isMutating}
                              aria-label={`Zrušit vrácení ${itemName}`}
                              onClick={() => setConfirmingLoanId(null)}
                            >
                              Zrušit
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="button button-secondary"
                            disabled={isMutating}
                            aria-label={`Vrátit ${itemName}`}
                            onClick={() => setConfirmingLoanId(loan.id)}
                          >
                            Vrátit
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionState>
    </section>
  );
}
