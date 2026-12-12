import { INDUSTRIES } from '../data/company.js';
import { buildDefaultPackages } from '../data/proposals.js';
import { getProposalPages, runGuardrails } from '../render/a4Template.js';
import { calcEstimate, calcReducedArea, escapeHtml, formatMoney } from '../render/format.js';
import { icons } from '../render/icons.js';
import {
  createNewProposal,
  DEFAULT_CALC_INPUTS,
  runCalculatorOnProposal,
  duplicateProposal,
  getActiveProposal,
  getResolvedContact,
  notify,
  setProposalLocked,
  showToast,
  state,
  switchIndustry,
  updateActiveProposal,
} from '../state/store.js';

export function renderBuilderView(container, { onExportPdf }) {
  const proposal = getActiveProposal();
  const ind = INDUSTRIES[proposal.industry] || INDUSTRIES.factory;
  const calc = calcEstimate(proposal);
  const pages = getProposalPages(proposal);
  const currentPageIdx = Math.min(Math.max(1, state.previewPage), pages.length) - 1;
  const currentPage = pages[currentPageIdx];
  const checks = runGuardrails(proposal);
  const warnCount = checks.filter((c) => !c.ok).length;
  const isLocked = Boolean(proposal.locked);
  const isPackages = proposal.pricingMode === 'packages';
  const packages = Array.isArray(proposal.packages) && proposal.packages.length === 3
    ? proposal.packages
    : buildDefaultPackages(calc.total, proposal);
  const resolvedContact = getResolvedContact(proposal);
  const disabledAttr = isLocked ? 'disabled' : '';
  const chatCount = Array.isArray(proposal.chatHistory) ? proposal.chatHistory.length : 0;

  container.innerHTML = `
    <header class="topbar">
      <div class="topbar-left">
        <h1 class="page-title">${escapeHtml(proposal.clientName?.trim() || 'Новое КП (чистый бланк)')}</h1>
        <span class="save-pill ${state.saveStatus}" id="save-status-pill">
          ${state.saveStatus === 'saved' ? 'Сохранено на сервере' : state.saveStatus === 'saving' ? 'Сохраняю…' : 'Локальное сохранение'}
        </span>
      </div>
      <div class="topbar-actions">
        <input type="file" id="bld-tz-file" accept=".docx,.pdf,.xlsx,.txt,.md,.csv" hidden>
        <button type="button" class="btn btn-subtle" id="bld-new-kp" title="Открыть пустой бланк для нового клиента">
          ${icons.plus} Новое КП
        </button>
        <button type="button" class="btn btn-subtle" id="bld-upload-tz" title="Загрузить ТЗ (DOCX, PDF, XLSX) прямо в это КП">
          ${icons.upload} Загрузить ТЗ
        </button>
        <button type="button" class="btn ${state.aiOpen ? 'btn-primary' : 'btn-ai'}" id="bld-ai-toggle" title="Открыть чат с ИИ-помощником и голосовым вводом">
          ${icons.bot} ИИ-помощник${chatCount ? ` (${chatCount})` : ''}
        </button>
        <button type="button" class="btn" id="bld-fullscreen" title="Полноэкранный просмотр">${icons.expand}</button>
        <button type="button" class="btn btn-primary" id="bld-pdf" ${state.exportingPdf ? 'disabled' : ''}>
          ${icons.download} ${state.exportingPdf ? 'Собираем…' : 'PDF'}
        </button>
      </div>
    </header>

    <div class="builder-layout">
      <div class="builder-editor ${isLocked ? 'is-locked' : ''}">
        ${isLocked ? `
          <div class="lock-banner">
            <div class="lock-banner-info">
              ${icons.lock}
              <div>
                <strong>КП защищено от случайной перезаписи</strong>
                <span>Чтобы не перетереть готовое предложение, редактирование выключено. Вы можете создать новое КП или осознанно открыть это на правку.</span>
              </div>
            </div>
            <div class="lock-banner-actions">
              <button type="button" class="btn btn-sm btn-primary" id="lock-new-kp">${icons.plus} Новое КП</button>
              <button type="button" class="btn btn-sm" id="lock-duplicate">${icons.copy} Копия</button>
              <button type="button" class="btn btn-sm btn-subtle" id="lock-unlock">${icons.unlock} Редактировать</button>
            </div>
          </div>
        ` : `
          <div class="edit-strip">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span class="badge badge-ok">Режим редактирования</span>
              <select class="select" id="bld-status" style="width:auto; height:30px; font-size:12.5px; padding:0 10px;">
                <option value="draft" ${proposal.status === 'draft' ? 'selected' : ''}>Черновик</option>
                <option value="review" ${proposal.status === 'review' ? 'selected' : ''}>На проверке</option>
                <option value="sent" ${proposal.status === 'sent' ? 'selected' : ''}>Отправлено</option>
                <option value="approved" ${proposal.status === 'approved' ? 'selected' : ''}>Согласовано</option>
              </select>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
              <button type="button" class="btn btn-sm btn-subtle" id="lock-enable" title="Защитить КП от случайных правок">
                ${icons.lock} Защитить от правок
              </button>
            </div>
          </div>
        `}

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
                <span class="acc-summary">${escapeHtml(ind.short)} · ${proposal.staffCount || 0} клинеров · ${escapeHtml(proposal.dateLabel)}</span>
              </div>
              <span class="acc-chevron">${icons.chevronDown}</span>
            </button>
            <div class="acc-body">
              <div class="form-grid">
                <div class="field">
                  <label for="f-client">Название клиента</label>
                  <input class="input" id="f-client" data-field="clientName" placeholder="Например: АО «Умикон»" value="${escapeHtml(proposal.clientName)}" ${disabledAttr}>
                </div>
                <div class="field">
                  <label for="f-industry">Отрасль (фото, логотипы и письма)</label>
                  <select class="select" id="f-industry" ${disabledAttr}>
                    ${Object.values(INDUSTRIES).map((item) => `
                      <option value="${item.id}" ${proposal.industry === item.id ? 'selected' : ''}>${escapeHtml(item.name)}</option>
                    `).join('')}
                  </select>
                </div>
                <div class="field span-2">
                  <label for="f-object">Объект и адрес</label>
                  <input class="input" id="f-object" data-field="objectLabel" placeholder="Например: Производственный комплекс · Екатеринбург, ул. ..." value="${escapeHtml(proposal.objectLabel)}" ${disabledAttr}>
                </div>
                <div class="field">
                  <label for="f-area">Площадь, м²</label>
                  <input class="input input-num" id="f-area" type="number" step="0.01" data-num-field="area" placeholder="0" value="${proposal.area || ''}" ${disabledAttr}>
                </div>
                <div class="field">
                  <label for="f-rate">Ставка ФОТ на руки, ₽/ч</label>
                  <input class="input input-num" id="f-rate" type="number" step="10" data-num-field="hourlyRate" value="${proposal.hourlyRate || 300}" ${disabledAttr}>
                </div>
                <div class="field">
                  <label for="f-staff">Клинеров на объекте</label>
                  <input class="input input-num" id="f-staff" type="number" step="1" data-num-field="staffCount" placeholder="0" value="${proposal.staffCount || ''}" ${disabledAttr}>
                </div>
                <div class="field">
                  <label for="f-floor">Порог торга, ₽ (только для директора)</label>
                  <input class="input input-num" id="f-floor" type="number" step="1000" data-num-field="floorPrice" placeholder="0" value="${Math.round(calc.floorPrice) || ''}" ${disabledAttr}>
                </div>
                <div class="field">
                  <label for="f-date">Дата КП</label>
                  <input class="input" id="f-date" data-field="dateLabel" value="${escapeHtml(proposal.dateLabel)}" ${disabledAttr}>
                </div>
                <div class="field">
                  <label for="f-valid">Действует до</label>
                  <input class="input" id="f-valid" data-field="validUntilLabel" value="${escapeHtml(proposal.validUntilLabel)}" ${disabledAttr}>
                </div>
              </div>
            </div>
          </div>

          <!-- Аккордеон 2: Статьи сметы, НДС и Три пакета -->
          <div class="acc-card ${state.openAccordions.estimate ? 'open' : ''}" data-acc="estimate">
            <button type="button" class="acc-trigger">
              <div class="acc-title-wrap">
                <span class="acc-title">Смета, НДС и формат цены (1 смета / 3 пакета)</span>
                <span class="acc-summary" id="acc-est-summary">${isPackages ? '3 пакета КП · ' : ''}${formatMoney(calc.total)} · ${calc.isNds ? 'с НДС 22%' : 'без НДС'}</span>
              </div>
              <span class="acc-chevron">${icons.chevronDown}</span>
            </button>
            <div class="acc-body">
              <!-- Тумблер НДС и переключатель 1 смета / 3 пакета -->
              <div class="estimate-controls-bar">
                <div class="ctrl-group">
                  <span class="ctrl-label">Налогообложение</span>
                  <div class="segmented" id="bld-entity-switch" role="group" aria-label="НДС и юрлицо">
                    <button type="button" data-entity="ooo" class="${proposal.legalEntity === 'ooo' ? 'active' : ''}" ${disabledAttr}>С НДС 22% (ООО)</button>
                    <button type="button" data-entity="ip" class="${proposal.legalEntity === 'ip' ? 'active' : ''}" ${disabledAttr}>Без НДС (ИП)</button>
                  </div>
                </div>
                <div class="ctrl-group">
                  <span class="ctrl-label">Подача цены в КП</span>
                  <div class="segmented" id="bld-pricing-switch" role="group" aria-label="Формат цены">
                    <button type="button" data-pmode="single" class="${!isPackages ? 'active' : ''}" ${disabledAttr}>Одна смета</button>
                    <button type="button" data-pmode="packages" class="${isPackages ? 'active' : ''}" ${disabledAttr}>Три пакета</button>
                  </div>
                </div>
              </div>

              <table class="estimate-table">
                <thead>
                  <tr>
                    <th>Статья затрат и расшифровка в КП</th>
                    <th style="width:146px">Сумма без НДС, ₽</th>
                    <th style="width:34px"></th>
                  </tr>
                </thead>
                <tbody>
                  ${proposal.estimateItems.map((row, idx) => `
                    <tr>
                      <td>
                        <input class="estimate-name-input" data-est-name="${idx}" value="${escapeHtml(row.name)}" placeholder="Название статьи" ${disabledAttr}>
                        <input class="estimate-note-input" data-est-note="${idx}" value="${escapeHtml(row.note || '')}" placeholder="Пояснение к статье в КП" ${disabledAttr}>
                      </td>
                      <td>
                        <input class="input input-num" type="number" step="0.01" data-est-amount="${idx}" value="${row.amount}" ${disabledAttr}>
                      </td>
                      <td>
                        <button type="button" class="btn btn-sm btn-icon" data-est-del="${idx}" title="Удалить статью" ${disabledAttr}>${icons.trash}</button>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>

              <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px; gap:8px; flex-wrap:wrap;">
                <button type="button" class="btn btn-sm btn-subtle" id="est-add-row" ${disabledAttr}>${icons.plus} Добавить статью</button>
                <span style="font-size:12px; color:var(--muted);">Налоговые взносы вынесены отдельной строкой между ФОТ и спецодеждой</span>
              </div>

              <div class="estimate-sum-box" id="bld-est-sum">
                ${renderEstimateSummaryHtml(calc)}
              </div>

              ${isPackages ? `
                <div class="packages-editor">
                  <div class="packages-editor-head">
                    <div>
                      <strong>Настройка 3 пакетов КП (отображаются на листе стоимости)</strong>
                      <div style="font-size:12px; color:var(--muted);">Эконом (−18%), Стандарт (базовая цена, основной выбор) и Премиум (×2 как якорь)</div>
                    </div>
                    <button type="button" class="btn btn-sm btn-subtle" id="pkg-recalc" ${disabledAttr}>Пересчитать от сметы</button>
                  </div>
                  <div class="pkg-edit-grid">
                    ${packages.map((pkg, pIdx) => `
                      <div class="pkg-edit-card ${pkg.recommended ? 'recommended' : ''}">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px;">
                          <input class="input" style="height:30px; font-weight:600; font-size:13px;" data-pkg-name="${pIdx}" value="${escapeHtml(pkg.name)}" ${disabledAttr}>
                          ${pkg.recommended ? '<span class="badge badge-ok">Основной</span>' : ''}
                        </div>
                        <div class="field" style="margin-bottom:6px;">
                          <label>Цена в месяц (${calc.isNds ? 'с НДС' : 'без НДС'}), ₽</label>
                          <input class="input input-num" type="number" step="1000" data-pkg-price="${pIdx}" value="${Math.round(pkg.price || 0)}" ${disabledAttr}>
                        </div>
                        <div class="field" style="margin-bottom:6px;">
                          <label>Короткое описание</label>
                          <input class="input" style="height:32px; font-size:12.5px;" data-pkg-sub="${pIdx}" value="${escapeHtml(pkg.subtitle || '')}" ${disabledAttr}>
                        </div>
                        <div class="field">
                          <label>Что входит (по строке на пункт)</label>
                          <textarea class="textarea" style="min-height:76px; font-size:12px;" data-pkg-feats="${pIdx}" ${disabledAttr}>${escapeHtml((pkg.features || []).join('\n'))}</textarea>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                </div>
              ` : `
                <div class="toggle-row" style="margin-top:10px">
                  <div>
                    <div class="toggle-title">Показывать суммы по каждой статье в КП</div>
                    <div class="toggle-desc">Если выключено — клиент видит только список статей и итоговые строки</div>
                  </div>
                  <button type="button" class="switch" data-opt="showLineAmounts" role="switch" aria-checked="${proposal.options.showLineAmounts ? 'true' : 'false'}" ${disabledAttr}></button>
                </div>
              `}
            </div>
          </div>

          <!-- Аккордеон: Калькулятор ФОТ директора -->
          <div class="acc-card ${state.openAccordions.calc ? 'open' : ''}" data-acc="calc">
            <button type="button" class="acc-trigger">
              <div class="acc-title-wrap">
                <span class="acc-title">Калькулятор ФОТ (формулы из таблицы директора)</span>
                <span class="acc-summary">${proposal.calcSummary ? `прибыль ${formatMoney(proposal.calcSummary.netProfit, 0)} · налог ${formatMoney(proposal.calcSummary.profitTax, 0)}` : 'не запущен'}</span>
              </div>
              <span class="acc-chevron">${icons.chevronDown}</span>
            </button>
            <div class="acc-body">
              <div class="form-grid">
                ${[
                  ['staffCount', 'Уборщиков в смену', 1],
                  ['shiftHours', 'Часов в смену', 1],
                  ['outsideFot', 'ФОТ внешней уборки, ₽/мес', 1000],
                  ['dedicatedManagerFot', 'Выделенный менеджер, ₽/мес', 1000],
                  ['qualityManagerFot', 'Менеджер по качеству, ₽/мес', 500],
                  ['equipmentMonthly', 'Техника (аренда + амортизация), ₽/мес', 1000],
                  ['equipmentServiceMonthly', 'Обслуживание техники, ₽/мес', 500],
                  ['inventoryMonthly', 'Инвентарь, ₽/мес', 100],
                  ['chemistryMonthly', 'Химия и расходники, ₽/мес', 100],
                  ['bathroomSuppliesMonthly', 'Расходники для санузлов, ₽/мес', 100],
                ].map(([k, label, step]) => `
                  <div class="field">
                    <label>${label}</label>
                    <input class="input input-num" type="number" step="${step}" data-calc="${k}" value="${(proposal.calcInputs || DEFAULT_CALC_INPUTS)[k] ?? ''}" ${disabledAttr}>
                  </div>`).join('')}
                <div class="field">
                  <label>График</label>
                  <select class="select" data-calc="schedule" ${disabledAttr}>
                    ${['5/2', '6/1', '2/2'].map((s) => `<option value="${s}" ${((proposal.calcInputs || {}).schedule || '5/2') === s ? 'selected' : ''}>${s}</option>`).join('')}
                  </select>
                </div>
                <div class="field">
                  <label>Оформление сотрудников</label>
                  <select class="select" data-calc="employmentMode" ${disabledAttr}>
                    ${[['mrot', 'Штат от МРОТ (по умолчанию)'], ['half_mrot', '0,5 МРОТ'], ['white', 'Полностью белая зарплата']].map(([v, l]) => `<option value="${v}" ${((proposal.calcInputs || {}).employmentMode || 'mrot') === v ? 'selected' : ''}>${l}</option>`).join('')}
                  </select>
                </div>
                <div class="field">
                  <label>Чистая прибыль (10–25%)</label>
                  <select class="select" data-calc="netProfitRate" ${disabledAttr}>
                    ${[0.10, 0.15, 0.20, 0.25].map((v) => `<option value="${v}" ${Number((proposal.calcInputs || {}).netProfitRate ?? 0.2) === v ? 'selected' : ''}>${Math.round(v * 100)}%</option>`).join('')}
                  </select>
                </div>
                <div class="field">
                  <label>Отсрочка оплаты</label>
                  <select class="select" data-calc="paymentDelayDays" ${disabledAttr}>
                    ${[[0, 'Предоплата / до 7 дней'], [15, '15 дней'], [30, '30 дней'], [45, '45 дней'], [60, '60 дней']].map(([v, l]) => `<option value="${v}" ${Number((proposal.calcInputs || {}).paymentDelayDays || 0) === v ? 'selected' : ''}>${l}</option>`).join('')}
                  </select>
                </div>
              </div>
              <div style="display:flex; gap:8px; margin-top:12px; flex-wrap:wrap; align-items:center;">
                <button type="button" class="btn btn-primary btn-sm" id="calc-run" ${disabledAttr}>Рассчитать и подставить в смету</button>
                <span style="font-size:12px; color:var(--muted);">Ставка берётся из поля «Ставка ФОТ» выше. Налоги и накладные в КП складываются в одну строку; порог торга = цена при прибыли 10%.</span>
              </div>
            </div>
          </div>

          <!-- Аккордеон 3: Подписант и контакты на 10-м листе -->
          <div class="acc-card ${state.openAccordions.contacts ? 'open' : ''}" data-acc="contacts">
            <button type="button" class="acc-trigger">
              <div class="acc-title-wrap">
                <span class="acc-title">Подписант и контакты на последнем листе</span>
                <span class="acc-summary">${escapeHtml(resolvedContact.name)} · ${escapeHtml(resolvedContact.phone)}</span>
              </div>
              <span class="acc-chevron">${icons.chevronDown}</span>
            </button>
            <div class="acc-body">
              <div class="form-grid">
                <div class="field span-2">
                  <label for="f-contact-preset">Выберите шаблон контакта (редактируется также в «Базе компании»)</label>
                  <select class="select" id="f-contact-preset" ${disabledAttr}>
                    ${state.contacts.map((c) => `
                      <option value="${escapeHtml(c.id)}" ${(proposal.contactId || 'director') === c.id ? 'selected' : ''}>${escapeHtml(c.label)}</option>
                    `).join('')}
                  </select>
                </div>
                <div class="field">
                  <label for="f-cname">Имя / название подписанта в КП</label>
                  <input class="input" id="f-cname" data-contact-field="name" value="${escapeHtml(resolvedContact.name)}" ${disabledAttr}>
                </div>
                <div class="field">
                  <label for="f-crole">Должность / отдел</label>
                  <input class="input" id="f-crole" data-contact-field="role" value="${escapeHtml(resolvedContact.role || '')}" ${disabledAttr}>
                </div>
                <div class="field">
                  <label for="f-cphone">Телефон, WhatsApp, Telegram</label>
                  <input class="input" id="f-cphone" data-contact-field="phone" value="${escapeHtml(resolvedContact.phone || '')}" ${disabledAttr}>
                </div>
                <div class="field">
                  <label for="f-cemail">Почта</label>
                  <input class="input" id="f-cemail" data-contact-field="email" value="${escapeHtml(resolvedContact.email || '')}" ${disabledAttr}>
                </div>
              </div>
            </div>
          </div>

          <!-- Аккордеон 4: Состав листов и тексты -->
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
                  <button type="button" class="switch" data-opt="includePayPage" role="switch" aria-checked="${proposal.options.includePayPage ? 'true' : 'false'}" ${disabledAttr}></button>
                </div>
                <div class="toggle-row">
                  <div>
                    <div class="toggle-title">Блок «IT-платформа контроля» на листе 4</div>
                    <div class="toggle-desc">Указывается как дополнительный контроль, в базовую цену не входит</div>
                  </div>
                  <button type="button" class="switch" data-opt="includeItPlatform" role="switch" aria-checked="${proposal.options.includeItPlatform ? 'true' : 'false'}" ${disabledAttr}></button>
                </div>
                <div class="toggle-row">
                  <div>
                    <div class="toggle-title">Дозирующие системы и пескоуловители (до 2 по договору)</div>
                    <div class="toggle-desc">Два пункта со сноской на листе стоимости</div>
                  </div>
                  <button type="button" class="switch" data-opt="includeDosers" role="switch" aria-checked="${proposal.options.includeDosers ? 'true' : 'false'}" ${disabledAttr}></button>
                </div>
                <div class="toggle-row">
                  <div>
                    <div class="toggle-title">Миграционное сопровождение иностранных сотрудников</div>
                    <div class="toggle-desc">Отключаем, если по ТЗ на объекте работают только граждане РФ</div>
                  </div>
                  <button type="button" class="switch" data-opt="includeMigration" role="switch" aria-checked="${proposal.options.includeMigration ? 'true' : 'false'}" ${disabledAttr}></button>
                </div>
                <div class="toggle-row">
                  <div>
                    <div class="toggle-title">Обещание замены сотрудника за 2 часа</div>
                    <div class="toggle-desc">При удалённом объекте или пропускном режиме лучше выключить («местный резерв»)</div>
                  </div>
                  <button type="button" class="switch" data-opt="fastReplace2h" role="switch" aria-checked="${proposal.options.fastReplace2h ? 'true' : 'false'}" ${disabledAttr}></button>
                </div>
              </div>

              <div class="form-grid" style="margin-top:16px">
                <div class="field span-2">
                  <label for="f-cover-title">Заголовок обложки (Лист 1)</label>
                  <input class="input" id="f-cover-title" data-field="coverTitle" value="${escapeHtml(proposal.coverTitle)}" ${disabledAttr}>
                </div>
                <div class="field span-2">
                  <label for="f-cover-sub">Подзаголовок обложки</label>
                  <input class="input" id="f-cover-sub" data-field="coverSubtitle" value="${escapeHtml(proposal.coverSubtitle)}" ${disabledAttr}>
                </div>
                <div class="field span-2">
                  <label for="f-stakes-title">Заголовок тёмной полосы (Лист 2)</label>
                  <input class="input" id="f-stakes-title" data-field="stakesTitle" value="${escapeHtml(proposal.stakesTitle)}" ${disabledAttr}>
                </div>
                <div class="field span-2">
                  <label for="f-stakes-text">Текст значимости объекта (Лист 2)</label>
                  <textarea class="textarea" id="f-stakes-text" data-field="stakesText" ${disabledAttr}>${escapeHtml(proposal.stakesText)}</textarea>
                </div>
              </div>
            </div>
          </div>

          <!-- Аккордеон 5: Проверка перед отправкой -->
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
      <div class="kpi-value">${proposal.hourlyRate || 0} ₽/ч</div>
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
  if (accSum) accSum.textContent = `${proposal.pricingMode === 'packages' ? '3 пакета КП · ' : ''}${formatMoney(calc.total)} · ${calc.isNds ? 'с НДС 22%' : 'без НДС'}`;

  const mount = container.querySelector('#prev-a4-mount');
  if (mount) mount.innerHTML = currentPage.html;

  const pageLabel = container.querySelector('#prev-page-label');
  if (pageLabel) pageLabel.textContent = `Лист ${idx + 1}: ${currentPage.title}`;

  const checksEl = container.querySelector('#bld-checks-list');
  if (checksEl) checksEl.innerHTML = renderGuardrailsHtml(runGuardrails(proposal));
}

async function handleDirectTzUpload(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    const dataUrl = String(reader.result || '');
    const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
    try {
      let tz;
      if (state.serverOnline) {
        const resp = await fetch('./api/parse-tz', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: file.name, contentBase64: base64 }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'Ошибка парсинга');
        tz = data.tz;
      } else {
        throw new Error('Серверный парсинг DOCX/PDF работает при запущенном node server.mjs');
      }

      const reduced = calcReducedArea(tz.zones, tz.workDaysPerWeek);
      state.tz = tz;
      updateActiveProposal((p) => {
        p.locked = false;
        if (tz.clientName && !p.clientName) p.clientName = tz.clientName;
        if (tz.objectLabel && !p.objectLabel) p.objectLabel = tz.objectLabel;
        if (tz.industry) p.industry = tz.industry;
        if (tz.legalEntity) p.legalEntity = tz.legalEntity;
        p.area = reduced.totalArea;
        p.staffCount = reduced.estCleaners4h;
        if (p.clientName) {
          p.coverTitle = `Разработка и внедрение единой системы управления уборочным процессом для ${p.clientName}`;
        }
      }, { force: true });

      showToast(`ТЗ «${file.name}» разобрано: ${reduced.totalArea} м², ориентир ${reduced.estCleaners4h} клинеров`);
    } catch (err) {
      showToast(err.message, 'warn');
    }
  };
  reader.readAsDataURL(file);
}

function bindBuilderEvents(container, { onExportPdf }) {
  const readCalc = () => {
    const patch = {};
    container.querySelectorAll('[data-calc]').forEach((el) => {
      const k = el.dataset.calc;
      patch[k] = ['schedule', 'employmentMode'].includes(k) ? el.value : Number(el.value) || 0;
    });
    return patch;
  };
  container.querySelector('#calc-run')?.addEventListener('click', () => {
    const patch = readCalc();
    updateActiveProposal((p) => { runCalculatorOnProposal(p, patch); });
    showToast('Смета посчитана по формулам директора');
  });

  container.querySelector('#bld-new-kp')?.addEventListener('click', () => {
    createNewProposal({}, { openAi: true });
    showToast('Создан чистый бланк КП — заполните поля или надиктуйте ИИ');
  });

  container.querySelector('#lock-new-kp')?.addEventListener('click', () => {
    createNewProposal({}, { openAi: true });
    showToast('Создан чистый бланк КП');
  });

  container.querySelector('#lock-duplicate')?.addEventListener('click', () => {
    duplicateProposal(getActiveProposal().id);
  });

  container.querySelector('#lock-unlock')?.addEventListener('click', () => {
    setProposalLocked(false);
    showToast('Редактирование открыто');
  });

  container.querySelector('#lock-enable')?.addEventListener('click', () => {
    setProposalLocked(true);
    showToast('КП защищено от случайных правок');
  });

  const tzInput = container.querySelector('#bld-tz-file');
  container.querySelector('#bld-upload-tz')?.addEventListener('click', () => tzInput?.click());
  tzInput?.addEventListener('change', (e) => handleDirectTzUpload(e.target.files?.[0]));

  container.querySelector('#bld-ai-toggle')?.addEventListener('click', () => {
    notify({ aiOpen: !state.aiOpen });
  });

  container.querySelector('#bld-status')?.addEventListener('change', (e) => {
    updateActiveProposal((p) => { p.status = e.target.value; });
  });

  container.querySelectorAll('#bld-entity-switch button').forEach((btn) => {
    btn.addEventListener('click', () => {
      updateActiveProposal((p) => { p.legalEntity = btn.dataset.entity; });
    });
  });

  container.querySelectorAll('#bld-pricing-switch button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.pmode;
      updateActiveProposal((p) => {
        p.pricingMode = mode;
        if (mode === 'packages' && (!Array.isArray(p.packages) || p.packages.length !== 3)) {
          const c = calcEstimate(p);
          p.packages = buildDefaultPackages(c.total, p);
        }
      });
    });
  });

  container.querySelector('#pkg-recalc')?.addEventListener('click', () => {
    updateActiveProposal((p) => {
      const c = calcEstimate(p);
      p.packages = buildDefaultPackages(c.total, p);
    });
    showToast('Цены 3 пакетов пересчитаны от текущей сметы');
  });

  container.querySelector('#est-add-row')?.addEventListener('click', () => {
    updateActiveProposal((p) => {
      p.estimateItems.push({
        id: `custom-${Date.now()}`,
        name: 'Дополнительная статья затрат',
        note: '',
        amount: 0,
      });
    });
  });

  container.querySelectorAll('[data-est-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.estDel);
      updateActiveProposal((p) => {
        if (p.estimateItems.length > 1) p.estimateItems.splice(idx, 1);
      });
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

  container.querySelector('#f-contact-preset')?.addEventListener('change', (e) => {
    updateActiveProposal((p) => {
      p.contactId = e.target.value;
      p.contactOverride = null;
    });
  });

  container.querySelectorAll('[data-contact-field]').forEach((input) => {
    input.addEventListener('input', (e) => {
      const key = e.target.dataset.contactField;
      updateActiveProposal((p) => {
        p.contactOverride = { ...(p.contactOverride || {}), [key]: e.target.value };
      }, { previewOnly: true });
    });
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

  container.querySelectorAll('[data-est-name]').forEach((input) => {
    input.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.estName);
      updateActiveProposal((p) => {
        if (p.estimateItems[idx]) p.estimateItems[idx].name = e.target.value;
      }, { previewOnly: true });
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

  // Редактирование 3 пакетов
  const ensurePackages = (p) => {
    if (!Array.isArray(p.packages) || p.packages.length !== 3) {
      p.packages = buildDefaultPackages(calcEstimate(p).total, p);
    }
  };

  container.querySelectorAll('[data-pkg-name]').forEach((input) => {
    input.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.pkgName);
      updateActiveProposal((p) => { ensurePackages(p); p.packages[idx].name = e.target.value; }, { previewOnly: true });
    });
  });

  container.querySelectorAll('[data-pkg-price]').forEach((input) => {
    input.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.pkgPrice);
      updateActiveProposal((p) => { ensurePackages(p); p.packages[idx].price = Number(e.target.value) || 0; }, { previewOnly: true });
    });
  });

  container.querySelectorAll('[data-pkg-sub]').forEach((input) => {
    input.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.pkgSub);
      updateActiveProposal((p) => { ensurePackages(p); p.packages[idx].subtitle = e.target.value; }, { previewOnly: true });
    });
  });

  container.querySelectorAll('[data-pkg-feats]').forEach((ta) => {
    ta.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.pkgFeats);
      const lines = e.target.value.split('\n').map((s) => s.trim()).filter(Boolean);
      updateActiveProposal((p) => { ensurePackages(p); p.packages[idx].features = lines; }, { previewOnly: true });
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
