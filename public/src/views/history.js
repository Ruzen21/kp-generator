import { INDUSTRIES } from '../data/company.js';
import { calcEstimate, escapeHtml, formatArea, formatMoney } from '../render/format.js';
import { icons } from '../render/icons.js';
import { createNewProposal, deleteProposal, duplicateProposal, notify, openProposal, state } from '../state/store.js';

const STATUS_META = {
  draft: { label: 'Черновик', cls: 'badge-neutral' },
  review: { label: 'На проверке', cls: 'badge-warn' },
  sent: { label: 'Отправлено', cls: 'badge-info' },
  approved: { label: 'Согласовано', cls: 'badge-ok' },
};

export function renderHistoryView(container, { onExportPdf }) {
  const all = state.proposals;
  const query = state.searchQuery.trim().toLowerCase();

  const filtered = all.filter((p) => {
    if (state.historyIndustryFilter !== 'all' && p.industry !== state.historyIndustryFilter) return false;
    if (state.historyStatusFilter !== 'all' && p.status !== state.historyStatusFilter) return false;
    if (query) {
      const hay = `${p.clientName} ${p.objectLabel} ${INDUSTRIES[p.industry]?.name || ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const totalVolume = all.reduce((sum, p) => sum + calcEstimate(p).total, 0);
  const approvedCount = all.filter((p) => p.status === 'approved').length;
  const reviewCount = all.filter((p) => p.status === 'review').length;
  const avgCheck = all.length ? totalVolume / all.length : 0;

  container.innerHTML = `
    <header class="topbar">
      <div class="topbar-left">
        <h1 class="page-title">Все коммерческие предложения</h1>
        <span class="badge badge-neutral tabular">${all.length} в базе</span>
      </div>
      <div class="topbar-actions">
        <button class="btn btn-subtle" id="hist-go-tz">${icons.upload} Разобрать ТЗ</button>
        <button class="btn btn-primary" id="hist-new-kp">${icons.plus} Новое КП</button>
      </div>
    </header>

    <div class="view-scroll">
      <div class="kpi-grid kpi-grid-4">
        <div class="kpi-card">
          <div class="kpi-head"><span>Всего КП в работе</span>${icons.list}</div>
          <div class="kpi-value tabular">${all.length}</div>
          <div class="kpi-sub">На проверке: ${reviewCount} · Согласовано: ${approvedCount}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span>Месячный объём портфеля</span>${icons.building}</div>
          <div class="kpi-value tabular">${formatMoney(totalVolume, 0)}</div>
          <div class="kpi-sub">Сумма по всем активным КП в месяц</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span>Средний чек КП</span>${icons.shield}</div>
          <div class="kpi-value tabular">${formatMoney(avgCheck, 0)}</div>
          <div class="kpi-sub">Включая ООО с НДС и ИП без НДС</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span>Эталонные отрасли</span>${icons.check}</div>
          <div class="kpi-value tabular">3 из 4</div>
          <div class="kpi-sub">Торговля, Заводы, Офисы / БЦ</div>
        </div>
      </div>

      <div class="toolbar-row">
        <div class="filter-pills" id="hist-ind-filters">
          <button class="filter-pill ${state.historyIndustryFilter === 'all' ? 'active' : ''}" data-ind="all">Все отрасли</button>
          ${Object.values(INDUSTRIES).map((ind) => `
            <button class="filter-pill ${state.historyIndustryFilter === ind.id ? 'active' : ''}" data-ind="${ind.id}">${escapeHtml(ind.short)}</button>
          `).join('')}
        </div>
        <div class="filter-pills" id="hist-status-filters">
          <button class="filter-pill ${state.historyStatusFilter === 'all' ? 'active' : ''}" data-st="all">Любой статус</button>
          ${Object.entries(STATUS_META).map(([k, v]) => `
            <button class="filter-pill ${state.historyStatusFilter === k ? 'active' : ''}" data-st="${k}">${v.label}</button>
          `).join('')}
        </div>
      </div>

      <div class="panel-card">
        <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>Клиент и объект</th>
              <th>Отрасль</th>
              <th>Юрлицо</th>
              <th class="num">Площадь</th>
              <th class="num">Итого / мес</th>
              <th class="num">Порог торга</th>
              <th>Статус</th>
              <th class="num">Действия</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.length ? filtered.map((p) => {
              const calc = calcEstimate(p);
              const ind = INDUSTRIES[p.industry] || INDUSTRIES.factory;
              const st = STATUS_META[p.status] || STATUS_META.draft;
              return `
                <tr>
                  <td>
                    <div class="client-cell-name" data-open="${p.id}">${escapeHtml(p.clientName)}</div>
                    <div class="client-cell-sub">${escapeHtml(p.objectLabel)} · ${calc.pageCount} листов · ${escapeHtml(p.updatedAt)}</div>
                  </td>
                  <td><span class="badge badge-neutral">${escapeHtml(ind.short)}</span></td>
                  <td><span class="badge ${calc.isNds ? 'badge-info' : 'badge-neutral'}">${calc.isNds ? 'ООО НДС 22%' : 'ИП без НДС'}</span></td>
                  <td class="num">${formatArea(p.area)}</td>
                  <td class="num"><strong>${formatMoney(calc.total, 0)}</strong></td>
                  <td class="num" style="color:var(--muted)">${formatMoney(calc.floorPrice, 0)}</td>
                  <td><span class="badge ${st.cls}">${st.label}</span></td>
                  <td class="num">
                    <div class="row-actions">
                      <button class="btn btn-sm btn-subtle" data-open="${p.id}">Открыть</button>
                      <button class="btn btn-sm btn-icon" title="Дублировать КП" data-dup="${p.id}">${icons.copy}</button>
                      <button class="btn btn-sm btn-icon" title="Скачать PDF" data-pdf="${p.id}">${icons.download}</button>
                      <button class="btn btn-sm btn-icon" title="Удалить" data-del="${p.id}">${icons.trash}</button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('') : `
              <tr>
                <td colspan="8" style="text-align:center; padding:34px 16px; color:var(--muted);">
                  По выбранному фильтру КП не найдены. Сбросьте фильтр или создайте новое предложение.
                </td>
              </tr>
            `}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#hist-new-kp')?.addEventListener('click', () => createNewProposal());
  container.querySelector('#hist-go-tz')?.addEventListener('click', () => notify({ view: 'tz' }));

  container.querySelectorAll('#hist-ind-filters button').forEach((btn) => {
    btn.addEventListener('click', () => notify({ historyIndustryFilter: btn.dataset.ind }));
  });
  container.querySelectorAll('#hist-status-filters button').forEach((btn) => {
    btn.addEventListener('click', () => notify({ historyStatusFilter: btn.dataset.st }));
  });

  container.querySelectorAll('[data-open]').forEach((el) => {
    el.addEventListener('click', () => openProposal(el.dataset.open));
  });
  container.querySelectorAll('[data-dup]').forEach((el) => {
    el.addEventListener('click', () => duplicateProposal(el.dataset.dup));
  });
  container.querySelectorAll('[data-pdf]').forEach((el) => {
    el.addEventListener('click', () => {
      const target = state.proposals.find((p) => p.id === el.dataset.pdf);
      if (target) onExportPdf(target);
    });
  });
  container.querySelectorAll('[data-del]').forEach((el) => {
    el.addEventListener('click', () => deleteProposal(el.dataset.del));
  });
}
