interface FeatherField {
  name: string;
  type: string;
  nullable: boolean;
}

interface FeatherSchema {
  fields: FeatherField[];
  rowCount: number;
  columnCount: number;
  metadata: Record<string, string>;
}

interface FeatherPage {
  rows: Record<string, unknown>[];
  startRow: number;
  totalRows: number;
  pageSize: number;
  currentPage: number;
  totalPages: number;
}

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
};

const vscode = acquireVsCodeApi();

interface ViewerState {
  currentPageIndex: number;
  currentPageSize: number;
}

const savedState = vscode.getState() as ViewerState | undefined;

let currentSchema: FeatherSchema | null = null;
let currentPage: FeatherPage | null = null;
let currentPageSize = savedState?.currentPageSize ?? 100;

function formatNumber(n: number): string {
  return n.toLocaleString();
}

function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) {
    return '<span class="null-value">null</span>';
  }
  const str = String(value);
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function renderSchema(schema: FeatherSchema): string {
  const metaEntries = Object.entries(schema.metadata);
  const metaHtml = metaEntries.length > 0
    ? `<div class="metadata">
        <h3>Metadata</h3>
        <table class="schema-table">
          <thead><tr><th>Key</th><th>Value</th></tr></thead>
          <tbody>${metaEntries.map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`).join('')}</tbody>
        </table>
      </div>`
    : '';

  return `
    <div class="schema-panel">
      <h2>Schema</h2>
      <div class="schema-stats">
        <span class="stat">${formatNumber(schema.rowCount)} rows</span>
        <span class="stat-sep">&middot;</span>
        <span class="stat">${schema.columnCount} columns</span>
      </div>
      <table class="schema-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Column</th>
            <th>Type</th>
            <th>Nullable</th>
          </tr>
        </thead>
        <tbody>
          ${schema.fields.map((f, i) => `
            <tr>
              <td class="row-num">${i + 1}</td>
              <td class="col-name">${escapeHtml(f.name)}</td>
              <td class="col-type">${escapeHtml(f.type)}</td>
              <td class="col-nullable">${f.nullable ? 'Yes' : 'No'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      ${metaHtml}
    </div>
  `;
}

function renderPagination(page: FeatherPage): string {
  const startRow = page.startRow + 1;
  const endRow = Math.min(page.startRow + page.pageSize, page.totalRows);

  return `
    <div class="pagination">
      <div class="pagination-info">
        Showing ${formatNumber(startRow)}\u2013${formatNumber(endRow)} of ${formatNumber(page.totalRows)} rows
      </div>
      <div class="pagination-controls">
        <button id="btn-first" ${page.currentPage === 0 ? 'disabled' : ''} title="First page">&laquo;</button>
        <button id="btn-prev" ${page.currentPage === 0 ? 'disabled' : ''} title="Previous page">&lsaquo;</button>
        <span class="page-indicator">
          Page <input id="page-input" type="number" min="1" max="${page.totalPages}" value="${page.currentPage + 1}"> of ${formatNumber(page.totalPages)}
        </span>
        <button id="btn-next" ${page.currentPage >= page.totalPages - 1 ? 'disabled' : ''} title="Next page">&rsaquo;</button>
        <button id="btn-last" ${page.currentPage >= page.totalPages - 1 ? 'disabled' : ''} title="Last page">&raquo;</button>
      </div>
      <div class="page-size-selector">
        <label for="page-size">Rows per page:</label>
        <select id="page-size">
          <option value="50" ${page.pageSize === 50 ? 'selected' : ''}>50</option>
          <option value="100" ${page.pageSize === 100 ? 'selected' : ''}>100</option>
          <option value="500" ${page.pageSize === 500 ? 'selected' : ''}>500</option>
          <option value="1000" ${page.pageSize === 1000 ? 'selected' : ''}>1000</option>
        </select>
      </div>
    </div>
  `;
}

function renderDataTable(schema: FeatherSchema, page: FeatherPage): string {
  if (page.totalRows === 0) {
    return '<div class="empty-message">No rows in this file.</div>';
  }

  const headerCells = schema.fields.map(f => `<th title="${escapeHtml(f.type)}">${escapeHtml(f.name)}</th>`).join('');

  const bodyRows = page.rows.map((row, i) => {
    const rowNum = page.startRow + i + 1;
    const cells = schema.fields.map(f => `<td>${escapeHtml(row[f.name])}</td>`).join('');
    return `<tr><td class="row-num">${formatNumber(rowNum)}</td>${cells}</tr>`;
  }).join('');

  return `
    <div class="data-panel">
      <h2>Data</h2>
      ${renderPagination(page)}
      <div class="table-wrapper">
        <table class="data-table">
          <thead>
            <tr><th class="row-num-header">#</th>${headerCells}</tr>
          </thead>
          <tbody>
            ${bodyRows}
          </tbody>
        </table>
      </div>
      ${renderPagination(page)}
    </div>
  `;
}

function renderApp(): void {
  const app = document.getElementById('app');
  if (!app || !currentSchema || !currentPage) { return; }

  app.innerHTML = renderSchema(currentSchema) + renderDataTable(currentSchema, currentPage);
  attachEventListeners();
}

function requestPage(page: number, pageSize?: number): void {
  const size = pageSize ?? currentPageSize;
  vscode.postMessage({ type: 'requestPage', page, pageSize: size });
}

function attachEventListeners(): void {
  document.getElementById('btn-first')?.addEventListener('click', () => requestPage(0));
  document.getElementById('btn-prev')?.addEventListener('click', () => {
    if (currentPage) { requestPage(currentPage.currentPage - 1); }
  });
  document.getElementById('btn-next')?.addEventListener('click', () => {
    if (currentPage) { requestPage(currentPage.currentPage + 1); }
  });
  document.getElementById('btn-last')?.addEventListener('click', () => {
    if (currentPage) { requestPage(currentPage.totalPages - 1); }
  });

  const pageInput = document.getElementById('page-input') as HTMLInputElement | null;
  pageInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const val = parseInt(pageInput.value, 10);
      if (!isNaN(val) && val >= 1) {
        requestPage(val - 1);
      }
    }
  });

  const pageSizeSelect = document.getElementById('page-size') as HTMLSelectElement | null;
  pageSizeSelect?.addEventListener('change', () => {
    if (pageSizeSelect) {
      currentPageSize = parseInt(pageSizeSelect.value, 10);
      requestPage(0, currentPageSize);
    }
  });
}

window.addEventListener('message', (event) => {
  const message = event.data;

  switch (message.type) {
    case 'init': {
      currentSchema = message.schema;
      currentPage = message.page;
      saveState();
      renderApp();
      break;
    }
    case 'pageData': {
      currentPage = message.page;
      saveState();
      renderApp();
      break;
    }
  }
});

function saveState(): void {
  if (currentPage) {
    vscode.setState({
      currentPageIndex: currentPage.currentPage,
      currentPageSize: currentPageSize,
    } satisfies ViewerState);
  }
}

// Tell the extension we're ready to receive data.
// This fires on first load AND every time the webview is recreated (e.g. tab regains focus).
// Include saved page state so the extension can restore the previous position.
vscode.postMessage({
  type: 'ready',
  page: savedState?.currentPageIndex ?? 0,
  pageSize: savedState?.currentPageSize ?? 100,
});
