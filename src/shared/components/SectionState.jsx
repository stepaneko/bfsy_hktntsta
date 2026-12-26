export default function SectionState({
  status,
  isEmpty,
  loadingMessage = 'Načítám data…',
  emptyMessage = 'Žádné záznamy k zobrazení.',
  errorMessage,
  onRetry,
  children,
}) {
  if (status === 'loading') {
    return (
      <p role="status" aria-live="polite" className="state-box muted">
        {loadingMessage}
      </p>
    );
  }

  if (status === 'error') {
    return (
      <div role="alert" className="alert alert-error state-error">
        <span>{errorMessage || 'Nepodařilo se načíst data.'}</span>
        {onRetry && (
          <button type="button" className="button button-secondary" onClick={onRetry}>
            Zkusit znovu
          </button>
        )}
      </div>
    );
  }

  if (isEmpty) {
    return <p className="state-box muted">{emptyMessage}</p>;
  }

  return children;
}
