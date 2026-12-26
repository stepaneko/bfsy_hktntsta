import SectionState from '../../shared/components/SectionState.jsx';

export default function CatalogList({
  items,
  status,
  errorMessage,
  onRetry,
  canBorrow,
  borrowingItemId,
  isMutating = false,
  onBorrow,
}) {
  return (
    <section className="card" aria-labelledby="catalog-heading">
      <div className="section-header">
        <h2 id="catalog-heading">Katalog vybavení</h2>
      </div>

      {!canBorrow && (
        <p className="notice">
          Účet má oprávnění pouze pro čtení — nové výpůjčky může vytvářet pouze uživatel s rolí
          editor.
        </p>
      )}

      <SectionState
        status={status}
        isEmpty={items.length === 0}
        loadingMessage="Načítám katalog vybavení…"
        emptyMessage="Katalog vybavení je momentálně prázdný."
        errorMessage={errorMessage}
        onRetry={onRetry}
      >
        <div className="table-wrap">
          <table className="data-table">
            <caption className="sr-only">Seznam položek v katalogu vybavení</caption>
            <thead>
              <tr>
                <th scope="col">Položka</th>
                <th scope="col">Celkem</th>
                <th scope="col">Dostupné</th>
                {canBorrow && <th scope="col">Akce</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const isThisBorrowing = borrowingItemId === item.id;
                const isUnavailable = item.available <= 0;
                const isDisabled = isUnavailable || borrowingItemId !== null || isMutating;

                let buttonText = 'Vypůjčit';
                let ariaLabel = `Vypůjčit ${item.name}`;
                if (isThisBorrowing) {
                  buttonText = 'Odesílání…';
                  ariaLabel = `Odesílání výpůjčky ${item.name}`;
                } else if (isUnavailable) {
                  buttonText = 'Nedostupné';
                  ariaLabel = `${item.name} — nedostupné`;
                }

                return (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.name}</strong>
                      {item.description && <div className="muted item-desc">{item.description}</div>}
                    </td>
                    <td>{item.total}</td>
                    <td>
                      <span className={isUnavailable ? 'availability-zero' : undefined}>
                        {item.available}
                      </span>
                    </td>
                    {canBorrow && (
                      <td>
                        <button
                          type="button"
                          className="button button-primary"
                          disabled={isDisabled}
                          aria-label={ariaLabel}
                          onClick={() => onBorrow(item)}
                        >
                          {buttonText}
                        </button>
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
