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
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

export default function LoansList({ loans, itemsById, status, errorMessage, onRetry }) {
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
              </tr>
            </thead>
            <tbody>
              {loans.map((loan) => {
                const catalogItem = itemsById.get(loan.itemId);
                const statusLabel = STATUS_LABELS[loan.status] || loan.status;
                return (
                  <tr key={loan.id}>
                    <td>
                      <strong>{catalogItem ? catalogItem.name : loan.itemId}</strong>
                    </td>
                    <td>
                      <span className={`status-badge status-${loan.status}`}>{statusLabel}</span>
                    </td>
                    <td>
                      <time dateTime={loan.createdAt}>{formatDateTime(loan.createdAt)}</time>
                    </td>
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
