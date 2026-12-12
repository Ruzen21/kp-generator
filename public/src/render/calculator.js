import { round2 } from './format.js';

/**
 * Точные константы из Google-таблицы директора
 * «ШАБЛОН — Калькулятор ФОТ для ежедневной уборки.xlsx» (лист «Исходные данные»).
 */
export const CALC_CONSTANTS = {
  NDS_RATE: 0.22,
  PROFIT_TAX_RATE: 0.25,       // Налог на прибыль (ООО)
  IP_USN_RATE: 0.07,           // УСН «Доходы» + резерв на взнос ИП
  NDFL_RATE: 0.13,
  MROT_FEDERAL: 27093,
  DISTRICT_COEF: 1.15,         // Районный коэффициент (Екатеринбург / Свердл. обл.)
  PAYROLL_TAX_RATE: 0.35,      // Сметная ставка взносов и запаса
  HOLIDAY_RESERVE_RATE: 0.01,  // Резерв на выходные и праздники
  VACATION_RESERVE_RATE: 1 / 12, // Резерв на подмены в отпуска (8.333%)
  SICK_RESERVE_RATE: 0.01,     // Резерв на больничные и подмены
  OVERHEAD_RATE: 0.20,         // Накладные расходы от цены без НДС
  FINANCING_RATE: 0.25,        // Ставка финансирования отсрочки, 25% годовых
  NORMAL_HOURS_MONTH: 180,
  HR_PER_PERSON: 1500,         // Кадровое и бух. сопровождение на человека
  TRANSPORT_PER_CONTRACT: 20000, // Заезд 10 000 + выезд 10 000 за 12 мес.
  UNIFORM_CLEANER_YEAR: 2600,  // Базовый комплект клинера (костюм + логотип)
  MEDBOOK_YEAR: 2900,          // Личная медкнижка
};

export const SCHEDULE_SHIFTS = {
  '5/2': 22.5,
  '6/1': 26,
  '2/2': 15,
};

/**
 * Расчёт сметы 1-в-1 по формулам листа «Структура сметы» и «Исходные данные».
 */
export function calculateDirectorEstimate({
  staffCount = 6,
  shiftHours = 4,
  schedule = '5/2',
  hourlyRate = 300,
  outsideFot = 0,
  employmentMode = 'mrot', // 'mrot' | 'half_mrot' | 'white'
  dedicatedManagerFot = 0,
  qualityManagerFot = 13000,
  includeMedbook = true,
  equipmentMonthly = 0,
  equipmentServiceMonthly = 0,
  inventoryMonthly = 3225,
  chemistryMonthly = 2750,
  bathroomSuppliesMonthly = 0,
  transportMonthly = round2(CALC_CONSTANTS.TRANSPORT_PER_CONTRACT / 12),
  otherDirectMonthly = 0,
  legalEntity = 'ooo',     // 'ooo' | 'ip'
  netProfitRate = 0.20,    // 20% по умолчанию
  paymentDelayDays = 0,    // 0 (предоплата / до 7 дней), 15, 30, 45, 60
  outsidePayrollBase = null, // налоговая база внешней уборки (по умолчанию = ФОТ внешней)
  hrSupportOverride = null,  // ручная сумма кадрового сопровождения
} = {}) {
  const staff = Math.max(0, Number(staffCount) || 0);
  const hours = Math.max(0, Number(shiftHours) || 0);
  const rate = Math.max(0, Number(hourlyRate) || 0);
  const shiftsPerMonth = SCHEDULE_SHIFTS[schedule] || 22.5;
  const totalStaffWithShifts = schedule === '2/2' ? staff * 2 : staff;

  // 1. ФОТ внутренней уборки
  const shiftPay = hours * rate;
  const insideFot = round2(shiftPay * shiftsPerMonth * totalStaffWithShifts);
  const extFot = round2(Math.max(0, Number(outsideFot) || 0));
  const cleaningFot = round2(insideFot + extFot);

  // 2. Менеджеры и кадровое сопровождение
  const mgrDedicated = round2(Math.max(0, Number(dedicatedManagerFot) || 0));
  const mgrQuality = round2(Math.max(0, Number(qualityManagerFot) || 0));
  const hrPeople = Math.max(1, totalStaffWithShifts + (mgrDedicated > 0 ? 1 : 0));
  const hrSupport = hrSupportOverride !== null && hrSupportOverride !== undefined
    ? round2(Number(hrSupportOverride) || 0)
    : round2(Math.max(5000, hrPeople * CALC_CONSTANTS.HR_PER_PERSON));

  // 3. Налоги и взносы при официальном трудоустройстве (формула R1590)
  const mrotMonthly = round2(CALC_CONSTANTS.MROT_FEDERAL * CALC_CONSTANTS.DISTRICT_COEF); // 31 156.95
  const halfMrotMonthly = round2(mrotMonthly / 2); // 15 578.48

  let cleaningTaxBase = 0;
  if (employmentMode === 'white') {
    cleaningTaxBase = cleaningFot;
  } else if (employmentMode === 'half_mrot') {
    cleaningTaxBase = round2(totalStaffWithShifts * halfMrotMonthly);
  } else {
    // МРОТ с учётом доли рабочего времени (shiftHours * shifts / 180, макс 1)
    const partTimeCoef = Math.min(1, (hours * shiftsPerMonth) / CALC_CONSTANTS.NORMAL_HOURS_MONTH);
    cleaningTaxBase = round2(totalStaffWithShifts * round2(mrotMonthly * partTimeCoef));
  }
  const outsideBase = outsidePayrollBase !== null && outsidePayrollBase !== undefined
    ? round2(Number(outsidePayrollBase) || 0)
    : extFot;
  const payrollTaxes = round2((cleaningTaxBase + outsideBase + hrSupport + mgrDedicated + mgrQuality) * CALC_CONSTANTS.PAYROLL_TAX_RATE);

  // 4. Замена сотрудников на отпуска/больничные и праздники (формула R1591)
  const coverReserve = round2((cleaningFot + mgrDedicated + mgrQuality) * (CALC_CONSTANTS.VACATION_RESERVE_RATE + CALC_CONSTANTS.SICK_RESERVE_RATE));
  const holidayReserve = round2(cleaningFot * CALC_CONSTANTS.HOLIDAY_RESERVE_RATE);
  const replacementReserve = round2(coverReserve + holidayReserve);

  // 5. Медкнижки, спецодежда, техника, инвентарь, химия, транспорт
  const medbooks = includeMedbook ? round2((totalStaffWithShifts * CALC_CONSTANTS.MEDBOOK_YEAR) / 12) : 0;
  const uniform = round2((totalStaffWithShifts * CALC_CONSTANTS.UNIFORM_CLEANER_YEAR) / 12);
  const equip = round2(Math.max(0, Number(equipmentMonthly) || 0));
  const equipService = round2(Math.max(0, Number(equipmentServiceMonthly) || 0));
  const inv = round2(Math.max(0, Number(inventoryMonthly) || 0));
  const chem = round2(Math.max(0, Number(chemistryMonthly) || 0));
  const bath = round2(Math.max(0, Number(bathroomSuppliesMonthly) || 0));
  const transport = round2(Math.max(0, Number(transportMonthly) || 0));
  const otherDirect = round2(Math.max(0, Number(otherDirectMonthly) || 0));

  // Сумма производственных расходов (E1587)
  const productionTotal = round2(
    insideFot + extFot + payrollTaxes + replacementReserve + hrSupport +
    mgrDedicated + mgrQuality + medbooks + uniform + equip + equipService +
    inv + chem + bath + transport + otherDirect
  );

  // 6. Непроизводственные расходы и цена договора без НДС (формула R1622)
  const overheadRate = CALC_CONSTANTS.OVERHEAD_RATE;
  const delayDays = Math.max(0, Number(paymentDelayDays) || 0);
  const delayRate = delayDays > 7 ? (delayDays * CALC_CONSTANTS.FINANCING_RATE) / 365 : 0;
  const profitRate = Math.max(0.05, Math.min(0.40, Number(netProfitRate) || 0.20));

  let remaining;
  if (legalEntity === 'ip') {
    remaining = 1 - overheadRate - delayRate - profitRate - CALC_CONSTANTS.IP_USN_RATE;
  } else {
    remaining = 1 - overheadRate - delayRate - (profitRate / (1 - CALC_CONSTANTS.PROFIT_TAX_RATE));
  }

  const safeRemaining = remaining > 0.05 ? remaining : 0.05;
  const priceWithoutNds = round2(productionTotal / safeRemaining);
  const overhead = round2(priceWithoutNds * overheadRate);
  const delayCost = round2(priceWithoutNds * delayRate);

  const profitTax = legalEntity === 'ip'
    ? round2(priceWithoutNds * CALC_CONSTANTS.IP_USN_RATE)
    : round2(Math.max(0, priceWithoutNds - productionTotal - overhead - delayCost) * CALC_CONSTANTS.PROFIT_TAX_RATE);

  const netProfit = round2(priceWithoutNds - productionTotal - overhead - delayCost - profitTax);
  const nds = legalEntity === 'ooo' ? round2(priceWithoutNds * CALC_CONSTANTS.NDS_RATE) : 0;
  const totalWithNds = round2(priceWithoutNds + nds);

  // Готовый массив статей «Структура сметы» 1-в-1 как в таблице директора
  const estimateItems = [
    { id: 'fot_in', name: 'ФОТ внутренней уборки', note: `${totalStaffWithShifts} чел., график ${schedule} по ${hours} ч (${rate} ₽/ч)`, amount: insideFot },
    ...(extFot > 0 ? [{ id: 'fot_out', name: 'ФОТ внешней уборки', note: 'прилегающая территория', amount: extFot }] : []),
    { id: 'tax', name: 'Налоги и взносы при официальном трудоустройстве', note: 'НДФЛ, страховые взносы, включая взносы на травматизм', amount: payrollTaxes },
    { id: 'reserve', name: 'Замена сотрудников на отпуска и больничные, праздники', note: 'резерв на подмены и доплаты за работу в выходные и праздники', amount: replacementReserve },
    { id: 'hr', name: 'Кадровое и бухгалтерское сопровождение персонала', note: 'подбор и оформление, зарплата, налоги и отчётность', amount: hrSupport },
    ...(mgrDedicated > 0 ? [{ id: 'mgr_ded', name: 'Выделенный менеджер объекта', note: 'работа на объекте по графику', amount: mgrDedicated }] : []),
    ...(mgrQuality > 0 ? [{ id: 'mgr_qa', name: 'Менеджер по качеству', note: 'плановые проверки качества, обучение и разбор недочётов', amount: mgrQuality }] : []),
    ...(medbooks > 0 ? [{ id: 'med', name: 'Документы, обучение и допуски сотрудников', note: 'личные медицинские книжки и обязательные допуски', amount: medbooks }] : []),
    { id: 'cloth', name: 'Предоставление спецодежды, обуви и СИЗ', note: 'брендированная форма с логотипом', amount: uniform },
    ...(equip > 0 ? [{ id: 'equip', name: 'Предоставление техники и оборудования', note: 'поломоечная и уборочная техника на объекте', amount: equip }] : []),
    ...(equipService > 0 ? [{ id: 'equip_to', name: 'Обслуживание техники и оборудования', note: 'ТО, замена щёток, падов, резинок и фильтров', amount: equipService }] : []),
    { id: 'inv', name: 'Предоставление уборочного инвентаря', note: 'тележки, мопы, сгоны и инвентарь', amount: inv },
    { id: 'chem', name: 'Химия и расходные материалы для уборки', note: 'профессиональные моющие и дезсредства', amount: chem },
    ...(bath > 0 ? [{ id: 'bath', name: 'Расходные материалы для санузлов', note: 'бумага, полотенца, мыло и мешки', amount: bath }] : []),
    ...(transport > 0 ? [{ id: 'trans', name: 'Транспорт по объекту', note: 'заезд/выезд и логистика за 12 мес.', amount: transport }] : []),
    ...(otherDirect > 0 ? [{ id: 'other_dir', name: 'Прочие прямые расходы по договору', note: '', amount: otherDirect }] : []),
    { id: 'other', name: 'Накладные расходы, налоги и рентабельность', note: 'управление, подбор и обучение персонала, бухгалтерия, налог на прибыль или УСН и прибыль компании', amount: round2(overhead + delayCost + profitTax + netProfit), isMarginLine: true },
  ];

  return {
    insideFot,
    productionTotal,
    overhead,
    delayCost,
    profitTax,
    netProfit,
    priceWithoutNds,
    nds,
    totalWithNds,
    estimateItems,
  };
}
