export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatMoney(val, decimals = 2) {
  const num = Number(val) || 0;
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num) + '\u00A0₽';
}

export function formatMoneyShort(val) {
  const num = Number(val) || 0;
  if (num >= 1_000_000) {
    return (num / 1_000_000).toFixed(2).replace('.', ',') + '\u00A0млн\u00A0₽';
  }
  return Math.round(num / 1000) + '\u00A0тыс\u00A0₽';
}

export function formatArea(val) {
  const num = Number(val) || 0;
  if (!num) return '—';
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num) + '\u00A0м²';
}

export function nbsp(text) {
  return escapeHtml(text)
    .replace(/(^|\s)(в|во|и|к|ко|на|не|но|о|об|от|по|с|со|у|за|из|до|для|при|без|под|над)\s+/gi, '$1$2&nbsp;')
    .replace(/(\d)\s+(₽|м²|ч|чел|мес|г\.|года|году|лет|листов|листа|часов|часа|дней|дня)/gi, '$1&nbsp;$2');
}

export function calcEstimate(proposal) {
  const items = proposal.estimateItems || [];
  const subtotal = round2(items.reduce((acc, row) => acc + (Number(row.amount) || 0), 0));
  const isNds = proposal.legalEntity === 'ooo';
  const ndsRate = 0.22;
  const nds = isNds ? round2(subtotal * ndsRate) : 0;
  const total = isNds ? round2(subtotal + nds) : subtotal;
  const directCost = round2(
    items
      .filter((row) => !row.isMarginLine)
      .reduce((acc, row) => acc + (Number(row.amount) || 0), 0)
  );
  const marginPct = subtotal > 0 ? Math.max(0, Math.min(45, Number(proposal.marginPct) || 0)) : 0;
  const floorPrice = Number(proposal.floorPrice) > 0
    ? Number(proposal.floorPrice)
    : round2(total * (1 - Math.min(marginPct * 0.45, 10) / 100));

  return {
    subtotal,
    nds,
    total,
    directCost,
    marginPct,
    floorPrice,
    isNds,
    pageCount: proposal.options?.includePayPage ? 10 : 9,
  };
}

export function round2(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}

export function calcReducedArea(zones, workDaysPerWeek = 5) {
  const days = Number(workDaysPerWeek) || 5;
  const monthDays = days === 7 ? 30 : days === 6 ? 26 : 22;
  let totalArea = 0;
  let dailyReduced = 0;

  const computed = (zones || []).map((z) => {
    const area = Number(z.area) || 0;
    const freqMap = {
      daily5: 22,
      daily6: 26,
      daily7: 30,
      twiceWeek: 8.6,
      weekly: 4.3,
      twiceMonth: 2,
      monthly: 1,
    };
    const perMonth = freqMap[z.frequency] || 22;
    const reducedDay = round2((area * perMonth) / monthDays);
    totalArea += area;
    dailyReduced += reducedDay;
    return { ...z, perMonth, reducedDay };
  });

  // Ориентир: средняя норма 350–450 м²/ч, смена 4 или 8 ч
  const estCleaners4h = Math.max(1, Math.ceil(dailyReduced / 1200));
  const estCleaners8h = Math.max(1, Math.ceil(dailyReduced / 2400));

  return {
    rows: computed,
    totalArea: round2(totalArea),
    dailyReduced: round2(dailyReduced),
    estCleaners4h,
    estCleaners8h,
  };
}
