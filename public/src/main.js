import { buildStandaloneDocument, getProposalPages } from './render/a4Template.js';
import { calcEstimate, escapeHtml, formatMoneyShort } from './render/format.js';
import { icons } from './render/icons.js';
import {
  bootstrapFromServer,
  createNewProposal,
  getActiveProposal,
  loginWithPassword,
  notify,
  openProposal,
  showToast,
  state,
  subscribe,
} from './state/store.js';
import { renderBuilderView, refreshBuilderPreviewOnly } from './views/builder.js';
import { renderHistoryView } from './views/history.js';
import { renderKnowledgeBaseView } from './views/knowledgeBase.js';
import { renderTzParserView } from './views/tzParser.js';
import { renderAiDrawer } from './views/aiChat.js';

const appRoot = document.getElementById('app');
const aiRoot = document.getElementById('ai-root');
const modalRoot = document.getElementById('modal-root');

async function exportProposalPdf(proposal) {
  if (!proposal || state.exportingPdf) return;
  const canUseServerPdf = state.serverOnline;

  if (!canUseServerPdf) {
    const html = buildStandaloneDocument(proposal, { autoPrint: true });
    const win = window.open('', '_blank');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      showToast('Открыт макет A4 — выберите «Сохранить как PDF»', 'ok');
    } else {
      notify({ fullscreenPreview: true });
      showToast('Открыт полный макет A4 — нажмите «Печать» вверху справа', 'warn');
    }
    return;
  }

  notify({ exportingPdf: true });
  showToast('Собираем PDF-презентацию A4…');

  const html = buildStandaloneDocument(proposal, { autoPrint: false });
  const cleanClient = (proposal.clientName || 'Клиент').replace(/[«»"<>:/\\|?*]+/g, '').trim();
  const filename = `КП МиксПроЭксперт — ${cleanClient || 'Клиент'}.pdf`;

  try {
    const resp = await fetch('./api/export-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ html, filename }),
    });

    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    showToast(`Готово: ${filename}`, 'ok');
  } catch {
    const win = window.open('', '_blank');
    if (win) {
      win.document.open();
      win.document.write(buildStandaloneDocument(proposal, { autoPrint: true }));
      win.document.close();
      showToast('Открыто окно печати браузера (сохраните как PDF)', 'warn');
    } else {
      notify({ fullscreenPreview: true });
      showToast('Открыт полный макет A4 — нажмите «Печать» вверху справа', 'warn');
    }
  } finally {
    notify({ exportingPdf: false });
  }
}

function renderLoginScreen() {
  appRoot.innerHTML = `
    <div class="login-screen">
      <div class="login-card">
        <img src="./img/logo.png" alt="MixProExpert" style="height:34px; margin-bottom:14px;">
        <h1 style="font-family:var(--font-display); font-size:18px; color:var(--deep); margin:0 0 6px;">Кабинет директора</h1>
        <p style="font-size:13px; color:var(--muted); margin:0 0 18px;">Введите пароль для доступа к базе КП и ИИ-помощнику.</p>
        <form id="login-form" style="display:flex; flex-direction:column; gap:10px;">
          <input type="password" id="login-pass" class="input" placeholder="Пароль доступа" required autofocus>
          <div id="login-err" style="font-size:12.5px; color:var(--danger-text); min-height:16px;"></div>
          <button type="submit" class="btn btn-primary" style="width:100%; justify-content:center;">Войти в кабинет</button>
        </form>
      </div>
    </div>
  `;
  aiRoot.innerHTML = '';
  modalRoot.innerHTML = '';

  appRoot.querySelector('#login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pass = appRoot.querySelector('#login-pass')?.value || '';
    const errEl = appRoot.querySelector('#login-err');
    try {
      await loginWithPassword(pass);
    } catch (err) {
      if (errEl) errEl.textContent = err.message;
    }
  });
}

function renderSidebar() {
  const query = state.searchQuery.trim().toLowerCase();
  const recent = state.proposals.filter((p) => {
    if (!query) return true;
    return `${p.clientName} ${p.objectLabel}`.toLowerCase().includes(query);
  });

  return `
    <aside class="sidebar">
      <div class="sidebar-brand">
        <img src="./img/logo-dark.svg" alt="MixProExpert">
        <div class="sidebar-sub">Генератор КП · Кабинет директора</div>
      </div>

      <div class="sidebar-search">
        ${icons.search}
        <input type="search" id="sb-search" placeholder="Поиск КП..." value="${escapeHtml(state.searchQuery)}">
      </div>

      <nav class="nav-list" aria-label="Разделы приложения">
        <button type="button" class="nav-btn ${state.view === 'history' ? 'active' : ''}" data-nav="history">
          ${icons.list}
          <span>Все КП</span>
          <span class="nav-count">${state.proposals.length}</span>
        </button>
        <button type="button" class="nav-btn ${state.view === 'builder' ? 'active' : ''}" data-nav="builder">
          ${icons.edit}
          <span>Конструктор КП</span>
        </button>
        <button type="button" class="nav-btn ${state.view === 'tz' ? 'active' : ''}" data-nav="tz">
          ${icons.upload}
          <span>Разбор ТЗ</span>
        </button>
        <button type="button" class="nav-btn ${state.view === 'kb' ? 'active' : ''}" data-nav="kb">
          ${icons.book}
          <span>База компании</span>
        </button>
      </nav>

      <div class="sidebar-divider"></div>
      <div style="display:flex; align-items:center; justify-content:space-between; padding:0 10px 8px;">
        <span style="font-size:11.5px; font-weight:600; color:var(--mist);">Недавние КП</span>
        <button type="button" id="sb-quick-new" style="border:0; background:transparent; color:#ffffff; cursor:pointer; font-size:12px; font-weight:600; display:inline-flex; align-items:center; gap:3px;">
          + Новое
        </button>
      </div>

      <div class="recent-list">
        ${recent.map((p) => {
          const calc = calcEstimate(p);
          const isActive = state.view === 'builder' && state.activeProposalId === p.id;
          return `
            <button type="button" class="recent-item ${isActive ? 'active' : ''}" data-recent="${p.id}">
              <span class="recent-name">${escapeHtml(p.clientName?.trim() || 'Новое КП (черновик)')}</span>
              <span class="recent-meta">
                <span>${formatMoneyShort(calc.total)}</span>
                <span>${p.locked ? 'Защищено' : `${calc.pageCount} л.`}</span>
              </span>
            </button>
          `;
        }).join('')}
      </div>

      <div class="sidebar-profile">
        <img class="profile-avatar" src="./img/director.png" alt="Дарья Куликова">
        <div class="profile-info">
          <div class="profile-name">Дарья Куликова</div>
          <div class="profile-role">${state.serverOnline ? 'Сервер подключён · автосохранение' : 'Локальный режим'}</div>
        </div>
      </div>
    </aside>
  `;
}

function renderFullscreenModal() {
  if (!state.fullscreenPreview) {
    modalRoot.innerHTML = '';
    return;
  }

  const proposal = getActiveProposal();
  const pages = getProposalPages(proposal);

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="fs-modal" role="dialog" aria-modal="true" aria-label="Полноэкранный просмотр КП">
      <div class="modal-header">
        <div class="modal-title">${escapeHtml(proposal.clientName?.trim() || 'Новое КП')} · Полный макет (${pages.length} листов A4)</div>
        <div style="display:flex; gap:10px; align-items:center;">
          <button type="button" class="btn btn-sm" id="fs-print">${icons.printer} Печать</button>
          <button type="button" class="btn btn-sm btn-primary" id="fs-pdf" style="background:#2d616b; border-color:rgba(255,255,255,0.28);">
            ${icons.download} ${state.exportingPdf ? 'Собираем…' : 'Скачать PDF'}
          </button>
          <button type="button" class="btn btn-sm btn-icon" id="fs-close" title="Закрыть">${icons.close}</button>
        </div>
      </div>
      <div class="modal-body a4-doc">
        ${pages.map((pg) => `<div class="modal-page-wrap">${pg.html}</div>`).join('')}
      </div>
    </div>
  `;

  modalRoot.querySelector('#fs-close')?.addEventListener('click', () => notify({ fullscreenPreview: false }));
  modalRoot.querySelector('#fs-pdf')?.addEventListener('click', () => exportProposalPdf(proposal));
  modalRoot.querySelector('#fs-print')?.addEventListener('click', () => window.print());
}

function renderApp(options = { full: true }) {
  if (state.authRequired && !state.authenticated) {
    renderLoginScreen();
    return;
  }

  if (options.previewOnly && state.view === 'builder') {
    const mainEl = appRoot.querySelector('.main-area');
    if (mainEl) {
      refreshBuilderPreviewOnly(mainEl);
      const prop = getActiveProposal();
      const calc = calcEstimate(prop);
      const recentBtn = appRoot.querySelector(`[data-recent="${prop.id}"] .recent-meta span:first-child`);
      if (recentBtn) recentBtn.textContent = formatMoneyShort(calc.total);
      const recentName = appRoot.querySelector(`[data-recent="${prop.id}"] .recent-name`);
      if (recentName) recentName.textContent = prop.clientName?.trim() || 'Новое КП (черновик)';
      return;
    }
  }

  appRoot.innerHTML = `
    ${renderSidebar()}
    <main class="main-area" id="main-view"></main>
  `;

  const mainEl = appRoot.querySelector('#main-view');
  if (state.view === 'history') {
    renderHistoryView(mainEl, { onExportPdf: exportProposalPdf });
  } else if (state.view === 'builder') {
    renderBuilderView(mainEl, { onExportPdf: exportProposalPdf });
  } else if (state.view === 'tz') {
    renderTzParserView(mainEl);
  } else {
    renderKnowledgeBaseView(mainEl);
  }

  appRoot.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => notify({ view: btn.dataset.nav }));
  });

  appRoot.querySelectorAll('[data-recent]').forEach((btn) => {
    btn.addEventListener('click', () => openProposal(btn.dataset.recent));
  });

  appRoot.querySelector('#sb-quick-new')?.addEventListener('click', () => {
    createNewProposal({}, { openAi: true });
    showToast('Создан чистый бланк КП');
  });

  const searchInput = appRoot.querySelector('#sb-search');
  searchInput?.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    const pos = e.target.selectionStart;
    renderApp({ full: true });
    const nextInput = appRoot.querySelector('#sb-search');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(pos, pos);
    }
  });

  renderAiDrawer(aiRoot);
  renderFullscreenModal();
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (state.fullscreenPreview) notify({ fullscreenPreview: false });
    else if (state.aiOpen) notify({ aiOpen: false });
  }
});

subscribe(renderApp);
renderApp({ full: true });
bootstrapFromServer();
