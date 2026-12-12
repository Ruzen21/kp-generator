import { COMPANY_REQUISITES, FORBIDDEN_RULES, INDUSTRIES, VERIFIED_FACTS } from '../data/company.js';
import { escapeHtml } from '../render/format.js';
import { icons } from '../render/icons.js';
import { notify, saveContactsList, showToast, state } from '../state/store.js';

export function renderKnowledgeBaseView(container) {
  const tab = state.kbTab;

  container.innerHTML = `
    <header class="topbar">
      <div class="topbar-left">
        <h1 class="page-title">База компании и отраслей</h1>
        <span class="badge badge-ok">Источник правды для КП</span>
      </div>
      <div class="topbar-actions">
        <div class="segmented" id="kb-tabs">
          <button type="button" data-tab="facts" class="${tab === 'facts' ? 'active' : ''}">Факты и стоп-лист</button>
          <button type="button" data-tab="industries" class="${tab === 'industries' ? 'active' : ''}">4 отрасли и эталоны</button>
          <button type="button" data-tab="requisites" class="${tab === 'requisites' ? 'active' : ''}">Реквизиты и контакты</button>
        </div>
      </div>
    </header>

    <div class="view-scroll">
      ${tab === 'facts' ? renderFactsTab() : tab === 'industries' ? renderIndustriesTab() : renderRequisitesTab()}
    </div>
  `;

  container.querySelectorAll('#kb-tabs button').forEach((btn) => {
    btn.addEventListener('click', () => notify({ kbTab: btn.dataset.tab }));
  });

  container.querySelectorAll('[data-copy-text]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copyText);
        showToast('Скопировано в буфер обмена');
      } catch {
        showToast('Не удалось скопировать', 'warn');
      }
    });
  });

  container.querySelector('#kb-add-contact')?.addEventListener('click', () => {
    const next = [
      ...state.contacts,
      {
        id: `contact-${Date.now()}`,
        label: 'Новый менеджер',
        name: 'Имя Фамилия',
        role: 'менеджер по работе с клиентами «МиксПроЭксперт»',
        phone: '+7 (___) ___-__-__',
        email: 'kd2101@mail.ru',
        site: 'mpe-ekb.ru',
        quote: '«Подготовим расчёт под ваш график и обеспечим плавный запуск команды на объекте»',
        showPhoto: false,
      },
    ];
    saveContactsList(next);
    showToast('Добавлен новый шаблон контакта');
  });

  container.querySelectorAll('[data-save-contact]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.saveContact);
      const card = btn.closest('[data-contact-card]');
      if (!card) return;
      const next = structuredClone(state.contacts);
      const item = next[idx];
      if (!item) return;
      item.label = card.querySelector('[data-cf="label"]')?.value?.trim() || item.label;
      item.name = card.querySelector('[data-cf="name"]')?.value?.trim() || item.name;
      item.role = card.querySelector('[data-cf="role"]')?.value?.trim() || '';
      item.phone = card.querySelector('[data-cf="phone"]')?.value?.trim() || '';
      item.email = card.querySelector('[data-cf="email"]')?.value?.trim() || '';
      saveContactsList(next);
      showToast('Контакт сохранён в базе');
    });
  });

  container.querySelectorAll('[data-del-contact]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.delContact);
      if (state.contacts.length <= 1) {
        showToast('Должен остаться хотя бы один контакт', 'warn');
        return;
      }
      const next = state.contacts.filter((_, i) => i !== idx);
      saveContactsList(next);
      showToast('Шаблон контакта удалён');
    });
  });
}

function renderFactsTab() {
  return `
    <div style="margin-bottom:14px; display:flex; align-items:center; justify-content:space-between; gap:12px;">
      <div style="font-size:13.5px; color:var(--muted); max-width:74ch;">
        В коммерческие предложения попадают только подтверждённые директором факты. При подключении AI на Этапе 4 движок будет сверяться строго с этой базой.
      </div>
    </div>

    <div class="kb-grid" style="margin-bottom:20px;">
      ${VERIFIED_FACTS.map((block) => `
        <div class="kb-card">
          <div class="kb-card-head">
            <div class="kb-card-title">${escapeHtml(block.category)}</div>
            <span class="badge badge-ok">Подтверждено</span>
          </div>
          <ul class="kb-list">
            ${block.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
          </ul>
        </div>
      `).join('')}
    </div>

    <div class="panel-card" style="padding:18px 20px;">
      <div class="kb-card-head" style="margin-bottom:12px;">
        <div class="kb-card-title" style="color:var(--danger-text);">Стоп-лист: чего нельзя писать в КП</div>
        <span class="badge badge-danger">Жёсткий запрет</span>
      </div>
      <div class="guardrail-list" style="margin-top:0;">
        ${FORBIDDEN_RULES.map((item) => `
          <div class="guardrail-item warn">
            ${icons.alert}
            <div>
              <div style="font-weight:600;">${escapeHtml(item.rule)}</div>
              <div style="font-size:12.5px; opacity:0.9; margin-top:2px;">${escapeHtml(item.why)}</div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderIndustriesTab() {
  return `
    <div class="kb-grid">
      ${Object.values(INDUSTRIES).map((ind) => `
        <div class="kb-card">
          <div class="kb-card-head">
            <div class="kb-card-title">${escapeHtml(ind.name)}</div>
            <span class="badge badge-info">${ind.defaultOptions.includePayPage ? '10 листов' : '9 листов'}</span>
          </div>
          <div class="kb-cover">
            <img src="${ind.cover}" alt="${escapeHtml(ind.name)}">
          </div>
          <div style="font-size:12.5px; color:var(--muted);">
            <strong style="color:var(--ink);">Читатели:</strong> ${escapeHtml(ind.audience)}
          </div>
          <div style="font-size:12.5px; color:var(--muted);">
            <strong style="color:var(--ink);">Тон:</strong> ${escapeHtml(ind.tone)}
          </div>
          <div>
            <div style="font-size:12px; font-weight:600; color:var(--deep); margin-bottom:6px;">3 главные ценности клиента</div>
            <ul class="kb-list">
              ${ind.values.map((v) => `<li>${escapeHtml(v)}</li>`).join('')}
            </ul>
          </div>
          <div>
            <div style="font-size:12px; font-weight:600; color:var(--deep); margin-bottom:6px;">${escapeHtml(ind.logosTitle)}</div>
            <div class="kb-logos">
              ${ind.logos.map((l) => `<div class="kb-logo-box"><img src="${l.src}" alt="${escapeHtml(l.alt)}"></div>`).join('')}
            </div>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function renderRequisitesTab() {
  const c = COMPANY_REQUISITES.contacts;
  return `
    <div class="kb-grid">
      <div class="kb-card">
        <div class="kb-card-head">
          <div class="kb-card-title">${escapeHtml(COMPANY_REQUISITES.ooo.label)}</div>
          <button class="btn btn-sm btn-subtle" data-copy-text="${escapeHtml(COMPANY_REQUISITES.ooo.line)}">${icons.copy} Копировать</button>
        </div>
        <div style="font-size:13.5px; line-height:1.55; color:var(--ink);">
          ${escapeHtml(COMPANY_REQUISITES.ooo.line)}
        </div>
        <div class="badge badge-ok" style="align-self:flex-start;">Корсчёт сверен с ЦБ и Банком Точка (20 цифр)</div>
      </div>

      <div class="kb-card">
        <div class="kb-card-head">
          <div class="kb-card-title">${escapeHtml(COMPANY_REQUISITES.ip.label)}</div>
          <span class="badge badge-warn">Нужны реквизиты</span>
        </div>
        <div style="font-size:13.5px; line-height:1.55; color:var(--ink);">
          ${escapeHtml(COMPANY_REQUISITES.ip.line)}
        </div>
        <div style="font-size:12.5px; color:var(--muted);">
          Используется для клиентов, которым не нужен НДС (торговля, офисы/коворкинги, медучреждения).
        </div>
      </div>

      <div class="kb-card" style="grid-column:1 / -1;">
        <div class="kb-card-head">
          <div class="kb-card-title">Шаблоны подписантов и контактов (для 10-го листа КП)</div>
          <button type="button" class="btn btn-sm btn-primary" id="kb-add-contact">${icons.plus} Добавить контакт</button>
        </div>
        <div style="font-size:12.5px; color:var(--muted); margin-bottom:10px;">
          Выберите любого сотрудника в Конструкторе КП — его ФИО, должность и телефон автоматически попадут на последний лист.
        </div>
        <div class="kb-contacts-grid">
          ${state.contacts.map((ct, idx) => `
            <div class="kb-contact-edit" data-contact-card="${idx}">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
                <input class="input" style="height:32px; font-weight:600;" data-cf="label" value="${escapeHtml(ct.label)}" placeholder="Название шаблона">
                <div style="display:flex; gap:4px;">
                  <button type="button" class="btn btn-sm btn-subtle" data-save-contact="${idx}">Сохранить</button>
                  ${ct.id !== 'director' ? `<button type="button" class="btn btn-sm btn-icon" data-del-contact="${idx}" title="Удалить">${icons.trash}</button>` : ''}
                </div>
              </div>
              <div class="form-grid" style="margin-top:6px;">
                <div class="field">
                  <label>ФИО / название в КП</label>
                  <input class="input" style="height:32px;" data-cf="name" value="${escapeHtml(ct.name)}">
                </div>
                <div class="field">
                  <label>Должность</label>
                  <input class="input" style="height:32px;" data-cf="role" value="${escapeHtml(ct.role || '')}">
                </div>
                <div class="field">
                  <label>Телефон</label>
                  <input class="input" style="height:32px;" data-cf="phone" value="${escapeHtml(ct.phone || '')}">
                </div>
                <div class="field">
                  <label>Почта</label>
                  <input class="input" style="height:32px;" data-cf="email" value="${escapeHtml(ct.email || '')}">
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}
