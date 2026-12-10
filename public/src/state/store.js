import { INITIAL_PROPOSALS, createProposalFromTemplate } from '../data/proposals.js';
import { INDUSTRIES } from '../data/company.js';
import { TZ_PRESETS } from '../data/tzPresets.js';

const STORAGE_KEY = 'mixproexpert_kp_cabinet_v1';

function loadSavedProposals() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(INITIAL_PROPOSALS);
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // fallback to defaults
  }
  return structuredClone(INITIAL_PROPOSALS);
}

const listeners = new Set();

export const state = {
  view: 'builder', // 'history' | 'builder' | 'tz' | 'kb'
  proposals: loadSavedProposals(),
  activeProposalId: 'stroydormash-2026-12',
  previewPage: 1,
  searchQuery: '',
  historyIndustryFilter: 'all',
  historyStatusFilter: 'all',
  openAccordions: {
    object: true,
    estimate: true,
    blocks: false,
    checks: false,
  },
  kbTab: 'facts', // 'facts' | 'industries' | 'requisites'
  tz: structuredClone(TZ_PRESETS.stroydormash),
  fullscreenPreview: false,
  exportingPdf: false,
};

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.proposals));
  } catch {
    // ignore storage quota
  }
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify(patch = null, options = { full: true }) {
  if (patch) Object.assign(state, patch);
  persist();
  listeners.forEach((fn) => fn(options));
}

export function getActiveProposal() {
  return state.proposals.find((p) => p.id === state.activeProposalId) || state.proposals[0];
}

export function updateActiveProposal(updater, { previewOnly = false } = {}) {
  const prop = getActiveProposal();
  if (!prop) return;
  updater(prop);
  prop.updatedAt = new Date().toLocaleDateString('ru-RU');
  const maxPages = prop.options?.includePayPage ? 10 : 9;
  if (state.previewPage > maxPages) state.previewPage = maxPages;
  persist();
  listeners.forEach((fn) => fn({ full: !previewOnly, previewOnly }));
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

export function createNewProposal(overrides = {}) {
  const created = createProposalFromTemplate(overrides);
  state.proposals.unshift(created);
  state.activeProposalId = created.id;
  state.view = 'builder';
  state.previewPage = 1;
  state.openAccordions.object = true;
  notify();
  return created;
}

export function duplicateProposal(id) {
  const src = state.proposals.find((p) => p.id === id);
  if (!src) return null;
  const copy = structuredClone(src);
  copy.id = `kp-${Date.now()}`;
  copy.clientName = `${src.clientName} (копия)`;
  copy.status = 'draft';
  copy.updatedAt = new Date().toLocaleDateString('ru-RU');
  state.proposals.unshift(copy);
  state.activeProposalId = copy.id;
  notify();
  return copy;
}

export function deleteProposal(id) {
  if (state.proposals.length <= 1) {
    showToast('Нельзя удалить последнее КП в базе', 'warn');
    return;
  }
  state.proposals = state.proposals.filter((p) => p.id !== id);
  if (state.activeProposalId === id) {
    state.activeProposalId = state.proposals[0].id;
  }
  notify();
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
  }, 2800);
}
