import { INITIAL_PROPOSALS, buildDefaultPackages, createBlankProposal } from '../data/proposals.js';
import { COMPANY_REQUISITES, INDUSTRIES } from '../data/company.js';
import { TZ_PRESETS } from '../data/tzPresets.js';
import { calcEstimate } from '../render/format.js';
import { calculateDirectorEstimate } from '../render/calculator.js';

export const DEFAULT_CALC_INPUTS = {
  staffCount: 6, shiftHours: 4, schedule: '5/2', hourlyRate: 300, outsideFot: 0,
  employmentMode: 'mrot', dedicatedManagerFot: 0, qualityManagerFot: 13000,
  equipmentMonthly: 0, equipmentServiceMonthly: 0, inventoryMonthly: 3225,
  chemistryMonthly: 2750, bathroomSuppliesMonthly: 0, netProfitRate: 0.2, paymentDelayDays: 0,
};

/** Расчёт по формулам таблицы директора и подстановка в смету активного КП. Порог торга = цена при прибыли 10%. */
export function runCalculatorOnProposal(p, inputsPatch = {}) {
  p.calcInputs = { ...DEFAULT_CALC_INPUTS, ...(p.calcInputs || {}), ...inputsPatch };
  const common = { ...p.calcInputs, legalEntity: p.legalEntity, hourlyRate: p.hourlyRate || p.calcInputs.hourlyRate };
  const main = calculateDirectorEstimate(common);
  const floor = calculateDirectorEstimate({ ...common, netProfitRate: 0.10 });
  p.estimateItems = main.estimateItems;
  p.staffCount = common.staffCount;
  p.floorPrice = Math.round(p.legalEntity === 'ooo' ? floor.totalWithNds : floor.priceWithoutNds);
  p.calcSummary = { production: main.productionTotal, overhead: main.overhead, profitTax: main.profitTax, netProfit: main.netProfit };
  return main;
}

const STORAGE_KEY = 'mixproexpert_kp_cabinet_v2';
const CONTACTS_STORAGE_KEY = 'mixproexpert_kp_contacts_v2';

export const DEFAULT_CONTACTS = [
  {
    id: 'director',
    label: 'Дарья Куликова (Директор)',
    name: COMPANY_REQUISITES.contacts.director,
    role: COMPANY_REQUISITES.contacts.directorRole,
    phone: COMPANY_REQUISITES.contacts.phone,
    email: COMPANY_REQUISITES.contacts.email,
    site: COMPANY_REQUISITES.contacts.site,
    quote: COMPANY_REQUISITES.contacts.quote,
    showPhoto: true,
  },
  {
    id: 'client-service',
    label: 'Отдел по работе с клиентами',
    name: 'Отдел по работе с клиентами',
    role: 'сопровождение и расчёт объектов «МиксПроЭксперт»',
    phone: '+7 (922) 618-76-96',
    email: 'kd2101@mail.ru',
    site: 'mpe-ekb.ru',
    quote: '«Оперативно выезжаем на объект, согласуем график, контрольные точки и запускаем уборку без сбоев»',
    showPhoto: false,
  },
  {
    id: 'manager',
    label: 'Менеджер проектов (Александра)',
    name: 'Александра',
    role: 'менеджер по работе с корпоративными клиентами «МиксПроЭксперт»',
    phone: '+7 (922) 618-76-96',
    email: 'kd2101@mail.ru',
    site: 'mpe-ekb.ru',
    quote: '«Подготовим расчёт под ваш график и обеспечим плавный запуск команды на объекте»',
    showPhoto: false,
  },
];

function loadLocalProposals() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(INITIAL_PROPOSALS);
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // fallback
  }
  return structuredClone(INITIAL_PROPOSALS);
}

function loadLocalContacts() {
  try {
    const raw = localStorage.getItem(CONTACTS_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_CONTACTS);
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // fallback
  }
  return structuredClone(DEFAULT_CONTACTS);
}

const listeners = new Set();
const saveTimers = new Map();

export const state = {
  view: 'builder', // 'history' | 'builder' | 'tz' | 'kb'
  proposals: loadLocalProposals(),
  contacts: loadLocalContacts(),
  activeProposalId: 'stroydormash-2026-12',
  previewPage: 1,
  searchQuery: '',
  historyIndustryFilter: 'all',
  historyStatusFilter: 'all',
  openAccordions: {
    object: true,
    estimate: true,
    blocks: false,
    contacts: false,
    checks: false,
  },
  kbTab: 'facts', // 'facts' | 'industries' | 'requisites' | 'contacts'
  tz: structuredClone(TZ_PRESETS.stroydormash),
  fullscreenPreview: false,
  exportingPdf: false,
  // ИИ-чат и бэкенд
  aiOpen: false,
  aiSending: false,
  aiDraft: '',
  aiAttachments: [], // [{ name, kind: 'image'|'doc', dataUrl?, text? }]
  serverOnline: false,
  aiConfigured: false,
  aiModel: '',
  authRequired: false,
  authenticated: true,
  saveStatus: 'local', // 'local' | 'saving' | 'saved' | 'error'
};

function persistLocal() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.proposals));
    localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(state.contacts));
  } catch {
    // ignore quota
  }
}

export function scheduleServerSave(proposal) {
  persistLocal();
  if (!state.serverOnline || !proposal?.id) return;

  state.saveStatus = 'saving';
  updateSaveIndicatorDom();

  const existing = saveTimers.get(proposal.id);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(async () => {
    saveTimers.delete(proposal.id);
    try {
      const resp = await fetch(`./api/proposals/${encodeURIComponent(proposal.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(proposal),
      });
      state.saveStatus = resp.ok ? 'saved' : 'error';
    } catch {
      state.saveStatus = 'error';
    }
    updateSaveIndicatorDom();
  }, 420);

  saveTimers.set(proposal.id, timer);
}

function updateSaveIndicatorDom() {
  const el = document.getElementById('save-status-pill');
  if (!el) return;
  if (state.saveStatus === 'saving') {
    el.textContent = 'Сохраняю…';
    el.className = 'save-pill saving';
  } else if (state.saveStatus === 'saved') {
    el.textContent = 'Сохранено на сервере';
    el.className = 'save-pill saved';
  } else if (state.saveStatus === 'error') {
    el.textContent = 'Ошибка синхронизации';
    el.className = 'save-pill error';
  } else {
    el.textContent = 'Локальное сохранение';
    el.className = 'save-pill local';
  }
}

export async function bootstrapFromServer() {
  try {
    const hResp = await fetch('./api/health', { cache: 'no-store' });
    if (!hResp.ok) return;
    const health = await hResp.json();
    if (!health?.ok) return;

    state.serverOnline = true;
    state.aiConfigured = Boolean(health.aiConfigured);
    state.aiModel = health.aiModel || '';
    state.authRequired = Boolean(health.authRequired);
    state.authenticated = Boolean(health.authenticated);

    if (state.authRequired && !state.authenticated) {
      listeners.forEach((fn) => fn({ full: true }));
      return;
    }

    const sResp = await fetch('./api/state', { cache: 'no-store' });
    if (!sResp.ok) return;
    const data = await sResp.json();
    if (Array.isArray(data.proposals) && data.proposals.length > 0) {
      state.proposals = data.proposals;
      if (!state.proposals.some((p) => p.id === state.activeProposalId)) {
        state.activeProposalId = state.proposals[0].id;
      }
    }
    if (Array.isArray(data.contacts) && data.contacts.length > 0) {
      state.contacts = data.contacts;
    }
    state.saveStatus = 'saved';
    persistLocal();
    listeners.forEach((fn) => fn({ full: true }));
  } catch {
    // Статический режим (например, GitHub Pages)
    state.serverOnline = false;
    state.saveStatus = 'local';
  }
}

export async function loginWithPassword(password) {
  const resp = await fetch('./api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || 'Неверный пароль');
  }
  state.authenticated = true;
  await bootstrapFromServer();
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify(patch = null, options = { full: true }) {
  if (patch) Object.assign(state, patch);
  persistLocal();
  listeners.forEach((fn) => fn(options));
}

export function getActiveProposal() {
  return state.proposals.find((p) => p.id === state.activeProposalId) || state.proposals[0];
}

export function getResolvedContact(proposal) {
  const base = state.contacts.find((c) => c.id === (proposal?.contactId || 'director'))
    || state.contacts[0]
    || DEFAULT_CONTACTS[0];
  return {
    ...base,
    ...(proposal?.contactOverride || {}),
  };
}

export function updateActiveProposal(updater, { previewOnly = false, force = false } = {}) {
  const prop = getActiveProposal();
  if (!prop) return;
  if (prop.locked && !force) {
    showToast('КП защищено от случайных правок — нажмите «Редактировать» сверху', 'warn');
    return;
  }
  updater(prop);
  prop.updatedAt = new Date().toLocaleDateString('ru-RU');
  const maxPages = prop.options?.includePayPage ? 10 : 9;
  if (state.previewPage > maxPages) state.previewPage = maxPages;
  scheduleServerSave(prop);
  listeners.forEach((fn) => fn({ full: !previewOnly, previewOnly }));
}

export function setProposalLocked(locked) {
  const prop = getActiveProposal();
  if (!prop) return;
  prop.locked = Boolean(locked);
  scheduleServerSave(prop);
  notify();
}

export function switchIndustry(industryKey) {
  const ind = INDUSTRIES[industryKey];
  if (!ind) return;
  updateActiveProposal((p) => {
    p.industry = industryKey;
    p.options = { ...p.options, ...ind.defaultOptions };
  });
}

export function openProposal(id) {
  state.activeProposalId = id;
  state.view = 'builder';
  state.previewPage = 1;
  notify();
}

export function createNewProposal(overrides = {}, { openAi = false } = {}) {
  const created = createBlankProposal(overrides);
  state.proposals.unshift(created);
  state.activeProposalId = created.id;
  state.view = 'builder';
  state.previewPage = 1;
  state.openAccordions.object = true;
  state.openAccordions.estimate = true;
  if (openAi) state.aiOpen = true;
  scheduleServerSave(created);
  notify();
  return created;
}

export function duplicateProposal(id) {
  const src = state.proposals.find((p) => p.id === id);
  if (!src) return null;
  const copy = structuredClone(src);
  copy.id = `kp-${Date.now()}`;
  copy.clientName = `${src.clientName || 'КП'} (копия)`;
  copy.status = 'draft';
  copy.locked = false;
  copy.chatHistory = [];
  copy.updatedAt = new Date().toLocaleDateString('ru-RU');
  state.proposals.unshift(copy);
  state.activeProposalId = copy.id;
  state.view = 'builder';
  scheduleServerSave(copy);
  notify();
  showToast('Создана копия КП — можно свободно редактировать');
  return copy;
}

export async function deleteProposal(id) {
  if (state.proposals.length <= 1) {
    showToast('Нельзя удалить последнее КП в базе', 'warn');
    return;
  }
  state.proposals = state.proposals.filter((p) => p.id !== id);
  if (state.activeProposalId === id) {
    state.activeProposalId = state.proposals[0].id;
  }
  persistLocal();
  if (state.serverOnline) {
    fetch(`./api/proposals/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
  }
  notify();
}

export async function saveContactsList(contacts) {
  state.contacts = contacts;
  persistLocal();
  if (state.serverOnline) {
    try {
      await fetch('./api/contacts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contacts }),
      });
    } catch {
      // ignore
    }
  }
  notify();
}

/**
 * Применение команд Tool Calling от ИИ-помощника к активному КП.
 */
export function applyAiActions(actions = []) {
  if (!Array.isArray(actions) || !actions.length) return [];
  const appliedLabels = [];

  updateActiveProposal((p) => {
    p.locked = false;

    for (const act of actions) {
      const { tool, args = {} } = act;
      if (tool === 'update_proposal_fields') {
        const directKeys = [
          'clientName', 'objectLabel', 'industry', 'area', 'staffCount',
          'managerCount', 'hourlyRate', 'scheduleText', 'equipmentText',
          'dateLabel', 'validUntilLabel', 'startDateLabel', 'floorPrice',
          'coverTitle', 'coverSubtitle', 'stakesTitle', 'stakesText',
          'symptoms', 'outcomes', 'projectMetrics',
        ];
        for (const k of directKeys) {
          if (args[k] !== undefined && args[k] !== null) {
            p[k] = args[k];
          }
        }
        if (args.industry && INDUSTRIES[args.industry]) {
          p.options = { ...p.options, ...INDUSTRIES[args.industry].defaultOptions };
        }
        if (args.clientName && !args.coverTitle && (!p.coverTitle || p.coverTitle === 'Разработка и внедрение единой системы управления уборочным процессом')) {
          p.coverTitle = `Разработка и внедрение единой системы управления уборочным процессом для ${args.clientName}`;
        }
        appliedLabels.push('Поля объекта и тексты');
      } else if (tool === 'toggle_settings') {
        if (args.legalEntity === 'ooo' || args.legalEntity === 'ip') {
          p.legalEntity = args.legalEntity;
          appliedLabels.push(args.legalEntity === 'ooo' ? 'ООО с НДС 22%' : 'ИП без НДС');
        }
        if (args.pricingMode === 'single' || args.pricingMode === 'packages') {
          p.pricingMode = args.pricingMode;
          if (args.pricingMode === 'packages' && (!Array.isArray(p.packages) || !p.packages.length)) {
            const c = calcEstimate(p);
            p.packages = buildDefaultPackages(c.total, p);
          }
          appliedLabels.push(args.pricingMode === 'packages' ? 'Режим 3 пакета' : 'Режим 1 смета');
        }
        const optKeys = ['includePayPage', 'includeItPlatform', 'includeDosers', 'includeMigration', 'fastReplace2h', 'showLineAmounts'];
        for (const ok of optKeys) {
          if (typeof args[ok] === 'boolean') {
            p.options[ok] = args[ok];
            appliedLabels.push(`Опция ${ok}`);
          }
        }
        if (args.contactId) {
          p.contactId = args.contactId;
          appliedLabels.push('Подписант');
        }
        if (args.contactName || args.contactRole || args.contactPhone || args.contactEmail) {
          p.contactOverride = {
            ...(p.contactOverride || {}),
            ...(args.contactName ? { name: args.contactName } : {}),
            ...(args.contactRole ? { role: args.contactRole } : {}),
            ...(args.contactPhone ? { phone: args.contactPhone } : {}),
            ...(args.contactEmail ? { email: args.contactEmail } : {}),
          };
          appliedLabels.push('Контакты подписанта');
        }
      } else if (tool === 'set_estimate_items' && Array.isArray(args.items) && args.items.length) {
        p.estimateItems = args.items.map((it, idx) => ({
          id: it.id || `item-${idx + 1}`,
          name: String(it.name || 'Статья затрат'),
          note: String(it.note || ''),
          amount: Number(it.amount) || 0,
          isMarginLine: Boolean(it.isMarginLine),
        }));
        appliedLabels.push(`Смета (${p.estimateItems.length} статей)`);
      } else if (tool === 'run_calculator') {
        const patch = {};
        for (const k of Object.keys(DEFAULT_CALC_INPUTS)) if (args[k] !== undefined && args[k] !== null) patch[k] = args[k];
        if (args.hourlyRate) p.hourlyRate = Number(args.hourlyRate);
        runCalculatorOnProposal(p, patch);
        appliedLabels.push('Расчёт сметы по калькулятору ФОТ');
      } else if (tool === 'set_packages' && Array.isArray(args.packages) && args.packages.length) {
        p.pricingMode = 'packages';
        p.packages = args.packages;
        appliedLabels.push('3 пакета КП');
      }
    }
  }, { force: true });

  return [...new Set(appliedLabels)];
}

export function showToast(message, type = 'ok') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 180ms ease';
    setTimeout(() => el.remove(), 200);
  }, 3000);
}
