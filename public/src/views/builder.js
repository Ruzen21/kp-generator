import { INDUSTRIES } from '../data/company.js';
import { getProposalPages, runGuardrails } from '../render/a4Template.js';
import { calcEstimate, escapeHtml, formatMoney } from '../render/format.js';
import { icons } from '../render/icons.js';
import { getActiveProposal, notify, state, switchIndustry, updateActiveProposal } from '../state/store.js';

export function renderBuilderView(container, { onExportPdf }) {
  const proposal = getActiveProposal();
  const ind = INDUSTRIES[proposal.industry] || INDUSTRIES.factory;
  const calc = calcEstimate(proposal);
  const pages = getProposalPages(proposal);
  const currentPageIdx = Math.min(Math.max(1, state.previewPage), pages.length) - 1;
  const currentPage = pages[currentPageIdx];
  const checks = runGuardrails(proposal);
  const warnCount = checks.filter((c) => !c.ok).length;

  container.innerHTML = `
    <header class="topbar">
      <div class="topbar-left">
        <h1 class="page-title">${escapeHtml(proposal.clientName)} · ${escapeHtml(ind.short)}</h1>
        <select class="select" id="bld-status" style="width:auto; height:32px; font-size:12.5px; padding:0 10px;">
          <option value="draft" ${proposal.status === 'draft' ? 'selected' : ''}>Черновик</option>
          <option value="review" ${proposal.status === 'review' ? 'selected' : ''}>На проверке</option>
          <option value="sent" ${proposal.status === 'sent' ? 'selected' : ''}>Отправлено</option>
          <option value="approved" ${proposal.status === 'approved' ? 'selected' : ''}>Согласовано</option>
        </select>
      </div>
      <div class="topbar-actions">
        <div class="segmented" id="bld-entity-switch" role="group" aria-label="Юрлицо">
          <button type="button" data-entity="ooo" class="${proposal.legalEntity === 'ooo' ? 'active' : ''}">ООО НДС 22%</button>
          <button type="button" data-entity="ip" class="${proposal.legalEntity === 'ip' ? 'active' : ''}">ИП без НДС</button>
        </div>
        <button class="btn" id="bld-fullscreen">${icons.expand} На весь экран</button>
        <button class="btn btn-primary" id="bld-pdf" ${state.exportingPdf ? 'disabled' : ''}>
          ${icons.download} ${state.exportingPdf ? 'Собираем PDF…' : 'Скачать PDF'}
        </button>
      </div>
    </header>

    <div class="builder-layout">
      <div class="builder-editor">
        <!-- 3 KPI-карточки Кабинета директора -->
        <div class="kpi-grid" id="bld-kpi-grid">
          ${renderKpiCardsHtml(proposal, calc)}
        </div>

        <div class="acc-list">
          <!-- Аккордеон 1: Параметры объекта -->
          <div class="acc-card ${state.openAccordions.object ? 'open' : ''}" data-acc="object">
            <button type="button" class="acc-trigger">
              <div class="acc-title-wrap">
                <span class="acc-title">Параметры объекта и карточка клиента</span>
                <span class="acc-summary">${escapeHtml(ind.short)} · ${proposal.staffCount} клинеров · ${escapeHtml(proposal.dateLabel)}</span>
              </div>
              <span class="acc-chevron">${icons.chevronDown}</span>
            </button>
            <div class="acc-body">
              <div class="form-grid">
                <div class="field">
                  <label for="f-client">Название клиента</label>
                  <input class="input" id="f-client" data-field="clientName" value="${escapeHtml(proposal.clientName)}">
                </div>
                <div class="field">
                  <label for="f-industry">Отрасль (обновляет фото, логотипы и письма)</label>
                  <select class="select" id="f-industry">
                    ${Object.values(INDUSTRIES).map((item) => `
                      <option value="${item.id}" ${proposal.industry === item.id ? 'selected' : ''}>${escapeHtml(item.name)}</option>
                    `).join('')}
                  </select>
                </div>
                <div class="field span-2">
                  <label for="f-object">Объект и адрес</label>
                  <input class="input" id="f-object" data-field="objectLabel" value="${escapeHtml(proposal.objectLabel)}">
                </div>
                <div class="field">
                  <label for="f-area">Площадь, м²</label>
                  <input class="input input-num" id="f-area" type="number" step="0.01" data-num-field="area" value="${proposal.area || ''}">
                </div>
                <div class="field">
                  <label for="f-rate">Ставка ФОТ на руки, ₽/ч</label>
                  <input class="input input-num" id="f-rate" type="number" step="10" data-num-field="hourlyRate" value="${proposal.hourlyRate || 300}">
                </div>
                <div class="field">
                  <label for="f-staff">Клинеров на объекте</label>
                  <input class="input input-num" id="f-staff" type="number" step="1" data-num-field="staffCount" value="${proposal.staffCount || 1}">
                </div>
                <div class="field">
                  <label for="f-floor">Порог торга, ₽ (только для директора)</label>
                  <input class="input input-num" id="f-floor" type="number" step="1000" data-num-field="floorPrice" value="${Math.round(calc.floorPrice)}">
                </div>
                <div class="field">
                  <label for="f-date">Дата КП</label>
                  <input class="input" id="f-date" data-field="dateLabel" value="${escapeHtml(proposal.dateLabel)}">
                </div>
                <div class="field">
                  <label for="f-valid">Действует до</label>
                  <input class="input" id="f-valid" data-field="validUntilLabel" value="${escapeHtml(proposal.validUntilLabel)}">
                </div>
              </div>
            </div>
          </div>

          <!-- Аккордеон 2: Статьи сметы -->
          <div class="acc-card ${state.openAccordions.estimate ? 'open' : ''}" data-acc="estimate">
            <button type="button" class="acc-trigger">
              <div class="acc-title-wrap">
                <span class="acc-title">Статьи сметы и итог договора</span>
                <span class="acc-summary" id="acc-est-summary">${formatMoney(calc.total)} · ${proposal.estimateItems.length} статей</span>
              </div>
              <span class="acc-chevron">${icons.chevronDown}</span>
            </button>
            <div class="acc-body">
              <table class="estimate-table">
                <thead>
                  <tr>
                    <th>Статья затрат и расшифровка в КП</th>
                    <th style="width:154px">Сумма без НДС, ₽</th>
                  </tr>
                </thead>
                <tbody>
                  ${proposal.estimateItems.map((row, idx) => `
                    <tr>
                      <td>
                        <div class="estimate-name">${escapeHtml(row.name)}</div>
                        <input class="estimate-note-input" data-est-note="${idx}" value="${escapeHtml(row.note || '')}" placeholder="Пояснение к статье в КП">
                      </td>
                      <td>
                        <input class="input input-num" type="number" step="0.01" data-est-amount="${idx}" value="${row.amount}">
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>

              <div class="estimate-sum-box" id="bld-est-sum">
                ${renderEstimateSummaryHtml(calc)}
              </div>

              <div class="toggle-row" style="margin-top:10px">
                <div>
                  <div class="toggle-title">Показывать суммы по каждой статье в КП</div>
                  <div class="toggle-desc">Если выключено — клиент видит только список статей и итоговые строки (как в «Гиперболе» и «Стройдормаше»)</div>
                </div>
                <button type="button" class="switch" data-opt="showLineAmounts" role="switch" aria-checked="${proposal.options.showLineAmounts ? 'true' : 'false'}"></button>
              </div>
            </div>
          </div>

          <!-- Аккордеон 3: Состав листов и тексты -->
          <div class="acc-card ${state.openAccordions.blocks ? 'open' : ''}" data-acc="blocks">
            <button type="button" class="acc-trigger">
              <div class="acc-title-wrap">
                <span class="acc-title">Состав листов, опции и ключевые акценты</span>
                <span class="acc-summary">${pages.length} листов · авто-нумерация</span>
              </div>
              <span class="acc-chevron">${icons.chevronDown}</span>
            </button>
            <div class="acc-body">
              <div style="margin-top:8px">
                <div class="toggle-row">
                  <div>
                    <div class="toggle-title">Лист 7 «Почему мы не экономим на оплате труда»</div>
                    <div class="toggle-desc">Оставляем для офисов и торговли; для заводов обычно отключаем (получается 9 листов)</div>
                  </div>
                  <button type="button" class="switch" data-opt="includePayPage" role="switch" aria-checked="${proposal.options.includePayPage ? 'true' : 'false'}"></button>
                </div>
                <div class="toggle-row">
                  <div>
                    <div class="toggle-title">Блок «IT-платформа контроля» на листе 4</div>
                    <div class="toggle-desc">Указывается как дополнительный контроль, в базовую цену не входит</div>
                  </div>
                  <button type="button" class="switch" data-opt="includeItPlatform" role="switch" aria-checked="${proposal.options.includeItPlatform ? 'true' : 'false'}"></button>
                </div>
                <div class="toggle-row">
                  <div>
                    <div class="toggle-title">Дозирующие системы и пескоуловители (до 2 по договору)</div>
                    <div class="toggle-desc">Два пункта со сноской на листе стоимости</div>
                  </div>
                  <button type="button" class="switch" data-opt="includeDosers" role="switch" aria-checked="${proposal.options.includeDosers ? 'true' : 'false'}"></button>
                </div>
                <div class="toggle-row">
                  <div>
                    <div class="toggle-title">Миграционное сопровождение иностранных сотрудников</div>
                    <div class="toggle-desc">Отключаем, если по ТЗ на объекте работают только граждане РФ</div>
                  </div>
                  <button type="button" class="switch" data-opt="includeMigration" role="switch" aria-checked="${proposal.options.includeMigration ? 'true' : 'false'}"></button>
                </div>
                <div class="toggle-row">
                  <div>
                    <div class="toggle-title">Обещание замены сотрудника за 2 часа</div>
                    <div class="toggle-desc">При удалённом объекте или пропускном режиме лучше выключить («местный резерв»)</div>
                  </div>
                  <button type="button" class="switch" data-opt="fastReplace2h" role="switch" aria-checked="${proposal.options.fastReplace2h ? 'true' : 'false'}"></button>
                </div>
              </div>

              <div class="form-grid" style="margin-top:16px">
                <div class="field span-2">
                  <label for="f-cover-title">Заголовок обложки (Лист 1)</label>
                  <input class="input" id="f-cover-title" data-field="coverTitle" value="${escapeHtml(proposal.coverTitle)}">
                </div>
                <div class="field span-2">
                  <label for="f-cover-sub">Подзаголовок обложки</label>
                  <input class="input" id="f-cover-sub" data-field="coverSubtitle" value="${escapeHtml(proposal.coverSubtitle)}">
                </div>
                <div class="field span-2">
                  <label for="f-stakes-title">Заголовок тёмной полосы (Лист 2)</label>
                  <input class="input" id="f-stakes-title" data-field="stakesTitle" value="${escapeHtml(proposal.stakesTitle)}">
                </div>
                <div class="field span-2">
                  <label for="f-stakes-text">Текст значимости объекта (Лист 2)</label>
                  <textarea class="textarea" id="f-stakes-text" data-field="stakesText">${escapeHtml(proposal.stakesText)}</textarea>
                </div>
              </div>
            </div>
          </div>

          <!-- Аккордеон 4: Проверка перед отправкой -->
          <div class="acc-card ${state.openAccordions.checks ? 'open' : ''}" data-acc="checks">
            <button type="button" class="acc-trigger">
              <div class="acc-title-wrap">
                <span class="acc-title">Проверка перед отправкой клиенту</span>
                <span class="badge ${warnCount ? 'badge-warn' : 'badge-ok'}">${warnCount ? `Замечаний: ${warnCount}` : 'Готово к отправке'}</span>
              </div>
              <span class="acc-chevron">${icons.chevronDown}</span>
            </button>
            <div class="acc-body">
              <div class="guardrail-list" id="bld-checks-list">
                ${renderGuardrailsHtml(checks)}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Правая колонка: Живой предпросмотр A4 -->
      <aside class="builder-preview">
        <div class="preview-bar">
          <div>
            <div class="preview-bar-title">Предпросмотр A4 · <span id="prev-total-pages">${pages.length}</span> листов</div>
            <div class="preview-bar-sub" id="prev-page-label">Лист ${currentPageIdx + 1}: ${escapeHtml(currentPage.title)}</div>
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button class="btn btn-sm btn-icon" id="prev-pg-back" title="Предыдущий лист" ${currentPageIdx === 0 ? 'disabled' : ''}>${icons.chevronLeft}</button>
            <button class="btn btn-sm btn-icon" id="prev-pg-next" title="Следующий лист" ${currentPageIdx === pages.length - 1 ? 'disabled' : ''}>${icons.chevronRight}</button>
          </div>
        </div>

        <div class="preview-pages-strip" id="prev-pages-strip">
          ${pages.map((pg, idx) => `
            <button type="button" class="page-pill ${idx === currentPageIdx ? 'active' : ''}" data-pg="${idx + 1}" title="${escapeHtml(pg.title)}">${idx + 1}</button>
          `).join('')}
        </div>

        <div class="preview-stage">
          <div class="a4-viewport">
            <div class="a4-scale-wrap a4-doc" id="prev-a4-mount">
              ${currentPage.html}
            </div>
          </div>
          <div class="preview-page-caption">Нажмите «На весь экран», чтобы пролистать все ${pages.length} листов в крупном масштабе</div>
        </div>
      </aside>
    </div>
  `;

  bindBuilderEvents(container, { onExportPdf });
}

function renderKpiCardsHtml(proposal, calc) {
  const rateWarn = proposal.hourlyRate < 250;
  return `
    <div class="kpi-card">
      <div class="kpi-head">
        <span>${calc.isNds ? 'Сумма с НДС 22%' : 'Сумма без НДС (ИП)'}</span>
        ${icons.building}
      </div>
      <div class="kpi-value">${formatMoney(calc.total, 0)}</div>
      <div class="kpi-sub">
        <span>${calc.isNds ? `Без НДС: ${formatMoney(calc.subtotal, 0)}` : 'УСН · без НДС'}</span>
        <span>· ${calc.pageCount} листов</span>
      </div>
    </div>

    <div class="kpi-card">
      <div class="kpi-head">
        <span>Ставка ФОТ</span>
        ${rateWarn ? icons.alert : icons.check}
      </div>
      <div class="kpi-value">${proposal.hourlyRate} ₽/ч</div>
      <div class="kpi-sub">
        <span class="badge ${rateWarn ? 'badge-warn' : 'badge-ok'}">${rateWarn ? 'Ниже рынка' : 'В рынке 250–400 ₽'}</span>
      </div>
    </div>

    <div class="kpi-card">
      <div class="kpi-head">
        <span>Порог торга</span>
        ${icons.lock}
      </div>
      <div class="kpi-value">${formatMoney(calc.floorPrice, 0)}</div>
      <div class="kpi-sub">
        <span class="badge badge-info">Только директор · не в PDF</span>
      </div>
    </div>
  `;
}

function renderEstimateSummaryHtml(calc) {
  return `
    <div class="estimate-sum-row"><span>Итого без НДС</span><span>${formatMoney(calc.subtotal)}</span></div>
    ${calc.isNds ? `<div class="estimate-sum-row"><span>НДС 22%</span><span>${formatMoney(calc.nds)}</span></div>` : ''}
    <div class="estimate-sum-row total">
      <span>${calc.isNds ? 'Итого в месяц с НДС' : 'Итого в месяц без НДС'}</span>
      <span>${formatMoney(calc.total)}</span>
    </div>
  `;
}

function renderGuardrailsHtml(checks) {
  return checks.map((c) => `
    <div class="guardrail-item ${c.ok ? 'ok' : 'warn'}">
      ${c.ok ? icons.check : icons.alert}
      <span>${escapeHtml(c.text)}</span>
    </div>
  `).join('');
}

export function refreshBuilderPreviewOnly(container) {
  const proposal = getActiveProposal();
  if (!proposal) return;
  const calc = calcEstimate(proposal);
  const pages = getProposalPages(proposal);
  const idx = Math.min(Math.max(1, state.previewPage), pages.length) - 1;
  const currentPage = pages[idx];

  const kpiGrid = container.querySelector('#bld-kpi-grid');
  if (kpiGrid) kpiGrid.innerHTML = renderKpiCardsHtml(proposal, calc);

  const estSum = container.querySelector('#bld-est-sum');
  if (estSum) estSum.innerHTML = renderEstimateSummaryHtml(calc);

  const accSum = container.querySelector('#acc-est-summary');
  if (accSum) accSum.textContent = `${formatMoney(calc.total)} · ${proposal.estimateItems.length} статей`;

  const mount = container.querySelector('#prev-a4-mount');
  if (mount) mount.innerHTML = currentPage.html;

  const pageLabel = container.querySelector('#prev-page-label');
  if (pageLabel) pageLabel.textContent = `Лист ${idx + 1}: ${currentPage.title}`;

  const checksEl = container.querySelector('#bld-checks-list');
  if (checksEl) checksEl.innerHTML = renderGuardrailsHtml(runGuardrails(proposal));
}

function bindBuilderEvents(container, { onExportPdf }) {
  container.querySelector('#bld-status')?.addEventListener('change', (e) => {
    updateActiveProposal((p) => { p.status = e.target.value; });
  });

  container.querySelectorAll('#bld-entity-switch button').forEach((btn) => {
    btn.addEventListener('click', () => {
      updateActiveProposal((p) => { p.legalEntity = btn.dataset.entity; });
    });
  });

  container.querySelector('#bld-fullscreen')?.addEventListener('click', () => {
    notify({ fullscreenPreview: true });
  });

  container.querySelector('#bld-pdf')?.addEventListener('click', () => {
    onExportPdf(getActiveProposal());
  });

  container.querySelectorAll('.acc-trigger').forEach((btn) => {
    btn.addEventListener('click', () => {
      const card = btn.closest('.acc-card');
      const key = card.dataset.acc;
      state.openAccordions[key] = !state.openAccordions[key];
      card.classList.toggle('open', state.openAccordions[key]);
    });
  });

  container.querySelector('#f-industry')?.addEventListener('change', (e) => {
    switchIndustry(e.target.value);
  });

  container.querySelectorAll('[data-field]').forEach((input) => {
    input.addEventListener('input', (e) => {
      const key = e.target.dataset.field;
      updateActiveProposal((p) => { p[key] = e.target.value; }, { previewOnly: true });
    });
  });

  container.querySelectorAll('[data-num-field]').forEach((input) => {
    input.addEventListener('input', (e) => {
      const key = e.target.dataset.numField;
      updateActiveProposal((p) => { p[key] = Number(e.target.value) || 0; }, { previewOnly: true });
    });
  });

  container.querySelectorAll('[data-est-amount]').forEach((input) => {
    input.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.estAmount);
      updateActiveProposal((p) => {
        if (p.estimateItems[idx]) p.estimateItems[idx].amount = Number(e.target.value) || 0;
      }, { previewOnly: true });
    });
  });

  container.querySelectorAll('[data-est-note]').forEach((input) => {
    input.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.estNote);
      updateActiveProposal((p) => {
        if (p.estimateItems[idx]) p.estimateItems[idx].note = e.target.value;
      }, { previewOnly: true });
    });
  });

  container.querySelectorAll('[data-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.opt;
      updateActiveProposal((p) => {
        p.options[key] = !p.options[key];
      });
    });
  });

  container.querySelectorAll('#prev-pages-strip button').forEach((btn) => {
    btn.addEventListener('click', () => {
      notify({ previewPage: Number(btn.dataset.pg) });
    });
  });

  container.querySelector('#prev-pg-back')?.addEventListener('click', () => {
    if (state.previewPage > 1) notify({ previewPage: state.previewPage - 1 });
  });

  container.querySelector('#prev-pg-next')?.addEventListener('click', () => {
    const pages = getProposalPages(getActiveProposal());
    if (state.previewPage < pages.length) notify({ previewPage: state.previewPage + 1 });
  });
}
