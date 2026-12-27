import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const reportsDir = path.resolve('reports');
const jsonPath = path.join(reportsDir, 'vitest-report.json');
const htmlPath = path.join(reportsDir, 'vitest-report.html');
const coverageSummaryPath = path.join(reportsDir, 'coverage', 'coverage-summary.json');

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDuration(ms) {
  if (typeof ms !== 'number' || Number.isNaN(ms)) {
    return '—';
  }
  return `${Math.round(ms)} ms`;
}

const report = JSON.parse(readFileSync(jsonPath, 'utf8'));
const coverageTotal = existsSync(coverageSummaryPath)
  ? JSON.parse(readFileSync(coverageSummaryPath, 'utf8')).total
  : null;

const generatedAt = new Intl.DateTimeFormat('cs-CZ', {
  dateStyle: 'medium',
  timeStyle: 'short',
}).format(new Date(report.startTime || Date.now()));

const suitesHtml = (report.testResults || [])
  .map((suite) => {
    const relativeFile = path.relative(process.cwd(), suite.name || '');
    const suiteDuration =
      typeof suite.startTime === 'number' && typeof suite.endTime === 'number'
        ? formatDuration(suite.endTime - suite.startTime)
        : '—';

    const rowsHtml = (suite.assertionResults || [])
      .map((test) => {
        const prefix = test.ancestorTitles?.length ? `${test.ancestorTitles.join(' › ')} › ` : '';
        const failures = (test.failureMessages || []).length
          ? `<pre class="failure">${escapeHtml(test.failureMessages.join('\n\n'))}</pre>`
          : '';
        return `
          <tr>
            <td><span class="badge badge-${escapeHtml(test.status)}">${escapeHtml(test.status)}</span></td>
            <td>${escapeHtml(prefix)}<strong>${escapeHtml(test.title)}</strong>${failures}</td>
            <td class="num">${formatDuration(test.duration)}</td>
          </tr>`;
      })
      .join('');

    return `
      <section class="suite">
        <div class="suite-header">
          <h2>${escapeHtml(relativeFile)}</h2>
          <span class="muted">${suite.assertionResults?.length || 0} testů • ${suiteDuration}</span>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width: 110px">Stav</th>
              <th>Test</th>
              <th class="num" style="width: 110px">Čas</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </section>`;
  })
  .join('');

const coverageHtml = coverageTotal
  ? `
    <section class="summary-card">
      <h2>Coverage (<a href="./coverage/index.html">otevřít detailní HTML report</a>)</h2>
      <div class="metrics">
        <div><span>Statements</span><strong>${coverageTotal.statements.pct}%</strong></div>
        <div><span>Branches</span><strong>${coverageTotal.branches.pct}%</strong></div>
        <div><span>Functions</span><strong>${coverageTotal.functions.pct}%</strong></div>
        <div><span>Lines</span><strong>${coverageTotal.lines.pct}%</strong></div>
      </div>
    </section>`
  : '';

const overallStatus = report.success ? 'PASS' : 'FAIL';
const overallClass = report.success ? 'passed' : 'failed';

const html = `<!doctype html>
<html lang="cs">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Vitest Report — BFSY Výpůjčky vybavení</title>
    <style>
      :root { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; color: #1f2937; background: #f3f4f6; line-height: 1.5; }
      body { max-width: 1000px; margin: 0 auto; padding: 1.5rem 1rem 3rem; }
      header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1.25rem; }
      h1 { margin: 0; font-size: 1.5rem; }
      h2 { margin: 0; font-size: 1.05rem; }
      .muted { color: #4b5563; font-size: 0.9rem; }
      .summary-card, .suite { background: #fff; border: 1px solid #d1d5db; border-radius: 8px; padding: 1rem 1.25rem; margin-bottom: 1rem; }
      .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 0.75rem; margin-top: 0.75rem; }
      .metrics div { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px; padding: 0.6rem 0.75rem; }
      .metrics span { display: block; font-size: 0.8rem; color: #4b5563; }
      .metrics strong { font-size: 1.15rem; }
      .suite-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0.5rem; margin-bottom: 0.75rem; }
      table { width: 100%; border-collapse: collapse; text-align: left; }
      th, td { padding: 0.55rem 0.5rem; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
      thead th { border-bottom: 2px solid #d1d5db; font-size: 0.85rem; color: #374151; }
      .num { text-align: right; white-space: nowrap; }
      .badge { display: inline-block; padding: 0.1rem 0.55rem; border-radius: 999px; font-size: 0.8rem; font-weight: 600; text-transform: uppercase; }
      .badge-passed { background: #dcfce7; color: #166534; }
      .badge-failed { background: #fee2e2; color: #991b1b; }
      .badge-pending, .badge-skipped { background: #fef3c7; color: #92400e; }
      .failure { margin: 0.5rem 0 0; padding: 0.75rem; background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; border-radius: 6px; overflow-x: auto; font-size: 0.85rem; }
      a { color: #1d4ed8; }
    </style>
  </head>
  <body>
    <header>
      <div>
        <h1>Vitest Report — Výpůjčky vybavení</h1>
        <div class="muted">Vygenerováno: ${escapeHtml(generatedAt)}</div>
      </div>
      <span class="badge badge-${overallClass}">${overallStatus}</span>
    </header>

    <section class="summary-card">
      <h2>Souhrn testů</h2>
      <div class="metrics">
        <div><span>Celkem testů</span><strong>${report.numTotalTests}</strong></div>
        <div><span>Úspěšné</span><strong>${report.numPassedTests}</strong></div>
        <div><span>Selhané</span><strong>${report.numFailedTests}</strong></div>
        <div><span>Přeskočené</span><strong>${report.numPendingTests}</strong></div>
        <div><span>Testovací soubory</span><strong>${report.testResults?.length || 0}</strong></div>
      </div>
    </section>

    ${coverageHtml}
    ${suitesHtml}
  </body>
</html>
`;

writeFileSync(htmlPath, html, 'utf8');
console.log(`Static HTML report written to ${htmlPath}`);
