import { COMPANY_REQUISITES, FORBIDDEN_RULES, INDUSTRIES, VERIFIED_FACTS } from '../data/company.js';
import { escapeHtml } from '../render/format.js';
import { icons } from '../render/icons.js';
import { notify, showToast, state } from '../state/store.js';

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
          <div class="kb-card-title">Подпись и контакты на последнем листе КП</div>
          <span class="badge badge-info">Утверждено директором</span>
        </div>
        <div style="display:flex; align-items:center; gap:18px; flex-wrap:wrap;">
          <img src="./img/director.png" alt="${escapeHtml(c.director)}" style="width:74px; height:92px; object-fit:cover; object-position:center 20%; border-radius:8px; border:1px solid var(--line);">
          <div style="flex:1; min-width:240px;">
            <div style="font-weight:600; font-size:15px; color:var(--deep);">${escapeHtml(c.director)}</div>
            <div style="font-size:13px; color:var(--muted); margin-bottom:8px;">${escapeHtml(c.directorRole)}</div>
            <div style="font-size:13.5px; color:var(--ink); margin-bottom:10px;">${escapeHtml(c.quote)}</div>
            <div style="display:flex; gap:18px; flex-wrap:wrap; font-size:13px;">
              <span><strong>Телефон:</strong> ${escapeHtml(c.phone)}</span>
              <span><strong>Почта:</strong> ${escapeHtml(c.email)}</span>
              <span><strong>Сайт:</strong> ${escapeHtml(c.site)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}
