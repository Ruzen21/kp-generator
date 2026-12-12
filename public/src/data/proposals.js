import { INDUSTRIES } from './company.js';

export function buildStandardEstimateItems(staff = 0, fotAmount = 0) {
  const taxAmount = fotAmount > 0 ? Math.round(fotAmount * 0.302) : 0;
  const clothAmount = staff > 0 ? staff * 150 : 0;
  const equipAmount = fotAmount > 0 ? 8500 : 0;
  const chemAmount = fotAmount > 0 ? 14500 : 0;
  const otherAmount = fotAmount > 0 ? Math.round(fotAmount * 0.45) : 0;

  return [
    {
      id: 'fot',
      name: 'Фонд оплаты труда персонала и менеджера',
      note: staff > 0 ? `${staff} клинеров и выделенный менеджер объекта` : 'клинеры на объекте и менеджер-технолог',
      amount: fotAmount,
    },
    {
      id: 'tax',
      name: 'Налоговые взносы и отчисления с ФОТ',
      note: 'страховые взносы и налоги за официальное трудоустройство',
      amount: taxAmount,
    },
    {
      id: 'cloth',
      name: 'Рабочая одежда (спецодежда)',
      note: 'брендированная форма, сменные комплекты и бейджи',
      amount: clothAmount,
    },
    {
      id: 'equip',
      name: 'Инвентарь и оборудование',
      note: 'тележки, мопы, профессиональный инвентарь и техника',
      amount: equipAmount,
    },
    {
      id: 'chem',
      name: 'Химия и расходные материалы',
      note: 'профессиональные моющие и дезсредства под тип покрытий',
      amount: chemAmount,
    },
    {
      id: 'other',
      name: 'Прочие расходы, транспорт, налоги и рентабельность',
      note: 'накладные, логистика, налоги и прибыль компании',
      amount: otherAmount,
      isMarginLine: true,
    },
  ];
}

export function buildDefaultPackages(baseTotal = 0, proposal = {}) {
  const staff = Number(proposal.staffCount) || 4;
  const ecoStaff = Math.max(1, Math.round(staff * 0.7));
  const premStaff = Math.max(staff + 1, Math.round(staff * 1.4));

  const standardPrice = baseTotal > 0 ? Math.round(baseTotal) : 0;
  const economPrice = baseTotal > 0 ? Math.round((baseTotal * 0.82) / 1000) * 1000 : 0;
  const premiumPrice = baseTotal > 0 ? Math.round((baseTotal * 2) / 1000) * 1000 : 0;

  return [
    {
      id: 'econom',
      name: 'Эконом',
      badge: 'Базовый минимум',
      subtitle: 'Сниженный объём работ на 30%, химия и расходники — на стороне заказчика',
      price: economPrice,
      recommended: false,
      features: [
        `${ecoStaff} спец. по уборке по базовому графику`,
        'Химия и расходные материалы предоставляет заказчик',
        'Поддерживающая уборка основных зон без цикличной генуборки',
        'Плановый контроль менеджера 1 раз в неделю',
      ],
    },
    {
      id: 'standard',
      name: 'Стандарт',
      badge: 'Оптимальный выбор',
      subtitle: 'Полный ежедневный цикл уборки, наша химия и трёхступенчатый контроль',
      price: standardPrice,
      recommended: true,
      features: [
        `${staff} спец. по уборке + выделенный менеджер-технолог`,
        'Профессиональный инвентарь, тележки и химия включены',
        'Цикличная генеральная уборка всех зон за месяц',
        'Трёхступенчатый контроль качества и проверки аудитора',
      ],
    },
    {
      id: 'premium',
      name: 'Премиум',
      badge: 'Максимум под ключ',
      subtitle: 'Расширенная команда, ежемесячные генуборки, усиленный контроль и доп. работы',
      price: premiumPrice,
      recommended: false,
      features: [
        `${premStaff} спец. по уборке + приоритетный кадровый резерв`,
        'Всё включено: химия, расходники, техника и спецодежда',
        'Ежемесячные комплексные генеральные уборки и мойка остекления',
        'IT-платформа контроля с QR-кодами и онлайн-фотоотчётами',
      ],
    },
  ];
}

export const INITIAL_PROPOSALS = [
  {
    id: 'stroydormash-2026-12',
    clientName: 'АО «Стройдормаш»',
    objectLabel: 'Машиностроительный завод · Алапаевск, ул. Серова, 1',
    industry: 'factory',
    status: 'review',
    locked: true,
    legalEntity: 'ooo',
    pricingMode: 'single',
    area: 16372.95,
    staffCount: 13,
    managerCount: 1,
    hourlyRate: 300,
    scheduleText: '5/2 по 4 часа, утренняя уборка по графику цехов',
    equipmentText: 'Ручной инвентарь, тележки и химия (без поломоечных машин)',
    dateLabel: '3 декабря 2026 г.',
    validUntilLabel: '31 января 2027 г.',
    startDateLabel: 'По итогам тендера',
    marginPct: 18,
    floorPrice: 650000,
    coverTitle: 'Разработка и внедрение единой системы управления уборочным процессом для АО «Стройдормаш»',
    coverSubtitle: 'Цель — порядок и безопасность в цехах каждый день без вашего участия в контроле',
    stakesTitle: 'По цеху судят о заводе',
    stakesText: 'Завод — объект повышенной опасности. Мусор и грязь в проходах и на участках — это риск травм, поэтому порядок в цехах — прежде всего безопасность и здоровье людей. Уборка должна идти каждый день по графику, без напоминаний.',
    symptoms: [
      'Контроля на месте не хватает',
      'Трудно удерживать людей в городе',
      'Замечания повторяются по кругу',
      'Уборку приходится напоминать',
    ],
    outcomes: [
      {
        title: 'Безопасные и чистые цеха по графику',
        text: 'Уборка идёт ежедневно по согласованным маршрутам во всех 17 подразделениях, санузлах, душевых и комнатах приёма пищи.',
      },
      {
        title: 'Сохраняем и удерживаем действующую команду',
        text: 'Разговариваем с нынешними уборщицами, переводим их к нам, мотивируем премией за качество и держим местный кадровый резерв.',
      },
      {
        title: 'Контроль берём полностью на себя',
        text: 'Менеджер объекта в Алапаевске проверяет участки и закрывает замечания на месте, а аудитор качества приезжает без предупреждения.',
      },
      {
        title: 'Предсказуемый бюджет с НДС 22%',
        text: 'Фиксированная ежемесячная стоимость по договору, работа через ЭДО, прозрачная структура затрат без скрытых доплат.',
      },
    ],
    projectMetrics: [
      { num: '16 373 м²', text: '17 подразделений, цеха, АБК и 5-этажное заводоуправление' },
      { num: '13 + 1', text: '13 специалистов по уборке (5/2 по 4 ч) и менеджер объекта' },
      { num: '100% РФ', text: 'Граждане РФ, переход действующей команды с объекта' },
      { num: '3 ступени', text: 'Сотрудник, менеджер в Алапаевске и аудитор качества' },
    ],
    estimateItems: [
      { id: 'fot', name: 'Фонд оплаты труда персонала и менеджера', note: '13 клинеров (5/2 по 4 ч) и менеджер объекта', amount: 236000.00 },
      { id: 'tax', name: 'Налоговые взносы и отчисления с ФОТ', note: 'страховые взносы за официальное трудоустройство', amount: 71272.00 },
      { id: 'cloth', name: 'Рабочая одежда', note: 'форма для сотрудников на объекте', amount: 1625.00 },
      { id: 'equip', name: 'Инвентарь и оборудование', note: 'профессиональный ручной инвентарь и тележки', amount: 9674.90 },
      { id: 'chem', name: 'Расходные материалы и чистящие средства', note: 'моющие и средства с дезэффектом для с/у и душевых', amount: 21433.01 },
      { id: 'other', name: 'Прочие расходы, транспорт, налоги и рентабельность', note: 'накладные, транспортные, налоги и прибыль компании', amount: 238896.72, isMarginLine: true },
    ],
    packages: null,
    contactId: 'director',
    contactOverride: null,
    chatHistory: [],
    options: {
      includePayPage: false,
      includeItPlatform: false,
      includeDosers: false,
      includeMigration: false,
      fastReplace2h: false,
      showLineAmounts: false,
    },
    updatedAt: '07.12.2026',
  },
  {
    id: 'sok-2026-12',
    clientName: 'Коворкинг SOK',
    objectLabel: 'Смарт-офис и коворкинг · Екатеринбург, ул. Декабристов, 69',
    industry: 'office',
    status: 'review',
    locked: true,
    legalEntity: 'ip',
    pricingMode: 'single',
    area: 1850,
    staffCount: 2,
    managerCount: 1,
    hourlyRate: 300,
    scheduleText: 'Ежедневно по 12 ч: 1 клинер + 1 кофе-леди',
    equipmentText: 'Ручной инвентарь (2 уборочные тележки, мопы, комплекты для с/у)',
    dateLabel: '7 декабря 2026 г.',
    validUntilLabel: '7 января 2027 г.',
    startDateLabel: 'По согласованию',
    marginPct: 21.8,
    floorPrice: 435000,
    coverTitle: 'Разработка и внедрение единой системы управления уборочным процессом для Коворкинга SOK',
    coverSubtitle: 'Цель — опрятная рабочая среда для резидентов и стабильное качество без переплат',
    stakesTitle: 'Арендаторы платят за состояние пространства',
    stakesText: 'Резиденты выбирают SOK за ремонт, красивую картинку и статусную рабочую среду. Пыль, разводы на стёклах или неубранный кофе-пойнт сразу портят впечатление. А регулярное удаление пыли и обработка контактных поверхностей создают здоровую микросреду.',
    symptoms: [
      'Нужно поднять качество без раздувания бюджета',
      'Капли и разводы на стёклах и в кофе-пойнтах',
      'Повторяющиеся мелкие замечания резидентов',
      'Контроль уборки отнимает время управляющего',
    ],
    outcomes: [
      {
        title: 'Опрятное пространство для резидентов каждый час',
        text: 'Чёткое разделение ролей: специалист по внутренней уборке и кофе-леди работают по маршрутным листам все 12 часов.',
      },
      {
        title: 'Здоровая микросреда без пыли',
        text: 'Регулярное удаление пыли и обработка дверных ручек, столов переговорных и сантехники моющими и дезинфицирующими средствами.',
      },
      {
        title: 'Стабильный персонал без скрытой текучки',
        text: 'Честная рыночная ставка 300 ₽/ч на руки (ФОТ с налогами и формой — 295 430 ₽/мес) удерживает опытных сотрудников.',
      },
      {
        title: 'Прозрачный трёхступенчатый контроль',
        text: 'Фотоотчёты в контрольных точках, регулярные выезды менеджера-технолога и внезапные проверки аудитора качества.',
      },
    ],
    projectMetrics: [
      { num: '1 объект', text: 'Екатеринбург, ул. Декабристов, 69 — рабочие зоны и переговорные' },
      { num: '2 + 1', text: '1 специалист уборки + 1 кофе-леди (12 ч ежедневно) и менеджер' },
      { num: '300 ₽/ч', text: 'Ставка на руки; ФОТ с налогами и формой — 295 430 ₽/мес' },
      { num: '2 часа', text: 'Гарантированный выход замены из кадрового резерва' },
    ],
    estimateItems: [
      { id: 'fot', name: 'ФОТ линейного персонала', note: '1 специалист уборки + 1 кофе-леди, 12 ч ежедневно по 300 ₽/ч', amount: 216000.00 },
      { id: 'mgr', name: 'Оплата труда менеджера объекта', note: 'выделенный менеджер-технолог', amount: 10000.00 },
      { id: 'tax', name: 'Налоговые взносы и отчисления с ФОТ', note: 'официальное оформление и страховые взносы', amount: 68930.00 },
      { id: 'cloth', name: 'Спецодежда', note: 'брендированная форма и бейджи', amount: 500.00 },
      { id: 'equip', name: 'Аренда инвентаря и оборудования', note: '2 уборочные тележки, мопы, комплекты для с/у', amount: 2462.50 },
      { id: 'chem', name: 'Химия и расходные материалы', note: 'профессиональные биоразлагаемые средства', amount: 5715.33 },
      { id: 'other', name: 'Организационные, транспорт, налоги и рентабельность', note: 'накладные, УСН, транспорт и прибыль компании', amount: 169550.14, isMarginLine: true },
    ],
    packages: null,
    contactId: 'director',
    contactOverride: null,
    chatHistory: [],
    options: {
      includePayPage: true,
      includeItPlatform: true,
      includeDosers: true,
      includeMigration: true,
      fastReplace2h: true,
      showLineAmounts: true,
    },
    updatedAt: '07.12.2026',
  },
  {
    id: 'giperbola-2026-12',
    clientName: 'Сеть гипермаркетов «Гипербола»',
    objectLabel: '2 гипермаркета · ЦУ «Пассаж» и ТРЦ «Гринвич»',
    industry: 'retail',
    status: 'approved',
    locked: true,
    legalEntity: 'ooo',
    pricingMode: 'single',
    area: 11200,
    staffCount: 13,
    managerCount: 1,
    hourlyRate: 325,
    scheduleText: '9 клинеров днём и 4 ночью, смены по 12 ч ежедневно',
    equipmentText: '3 поломоечные машины, химия и инвентарь включены',
    dateLabel: '1 декабря 2026 г.',
    validUntilLabel: '31 декабря 2026 г.',
    startDateLabel: '1 января 2027 г.',
    marginPct: 20,
    floorPrice: 3250000,
    coverTitle: 'Разработка и внедрение единой системы управления уборочным процессом для «Гиперболы»',
    coverSubtitle: 'Цель — стабильное качество уборки на обоих объектах',
    stakesTitle: 'Встречают по одёжке',
    stakesText: '«Гипербола» — гипермаркеты премиум-сегмента в центре города. Премиальный уровень — это не только продукты и сервис, но и детали. Чистый пол у входа, в торговом зале и у касс — часть первого впечатления о магазине.',
    symptoms: [
      'Нестабильное качество',
      'Замечания повторяются',
      'Уборку приходится напоминать и проверять',
      'Риск невыходов и текучести',
    ],
    outcomes: [
      {
        title: 'Чистота по согласованному стандарту',
        text: 'Технологию уборки согласовываем с вами, оба гипермаркета убирают по единым правилам и критериям приёмки.',
      },
      {
        title: 'Устраняем причины замечаний',
        text: 'Мелкие замечания закрываем сразу; при повторе меняем график, химию или инструкцию сотруднику.',
      },
      {
        title: 'Меньше напоминаний и проверок',
        text: 'Фото из контрольных точек и понятная отчётность — администрации реже приходится контролировать уборку.',
      },
      {
        title: 'Стабильная команда на объектах',
        text: 'Закреплённые сотрудники знают оба объекта; при невыходе подмена из резерва приезжает в течение 2 часов.',
      },
    ],
    projectMetrics: [
      { num: '2', text: 'гипермаркета: ЦУ «Пассаж» и ТРЦ «Гринвич»' },
      { num: '9 + 4', text: 'клинеров на сменах днём и ночью, смены по 12 часов' },
      { num: '3', text: 'поломоечные машины, химия и инвентарь включены' },
      { num: '1 января', text: '2027 года — старт работ, подготовка в декабре' },
    ],
    estimateItems: [
      { id: 'fot', name: 'Фонд оплаты труда клинеров', note: '9 клинеров днём и 4 ночью, смены по 12 часов ежедневно', amount: 1580000.00 },
      { id: 'mgr', name: 'Оплата труда менеджера-технолога', note: 'один на два адреса, 5 дней в неделю по 4 часа', amount: 95000.00 },
      { id: 'tax', name: 'Налоговые взносы и отчисления с ФОТ', note: 'за клинеров и менеджера', amount: 268000.00 },
      { id: 'cloth', name: 'Спецодежда', note: 'брендированная форма и бейджи для клинеров', amount: 18500.00 },
      { id: 'equip', name: 'Техника и инвентарь', note: 'в том числе 3 поломоечные машины', amount: 195000.00 },
      { id: 'chem', name: 'Химия и расходные материалы для уборки', note: 'для обоих гипермаркетов', amount: 112000.00 },
      { id: 'other', name: 'Накладные, транспорт, налоги и прибыль компании', note: 'полное административное и логистическое сопровождение', amount: 601104.75, isMarginLine: true },
    ],
    packages: null,
    contactId: 'director',
    contactOverride: null,
    chatHistory: [],
    options: {
      includePayPage: true,
      includeItPlatform: true,
      includeDosers: true,
      includeMigration: true,
      fastReplace2h: true,
      showLineAmounts: false,
    },
    updatedAt: '03.12.2026',
  },
];

/**
 * Чистый бланк нового КП (нулевые суммы и пустые поля клиента — по запросу директора).
 */
export function createBlankProposal(overrides = {}) {
  const industryKey = overrides.industry || 'factory';
  const ind = INDUSTRIES[industryKey] || INDUSTRIES.factory;
  const today = new Date();
  const formattedToday = today.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  const valid = new Date(today.getTime() + 30 * 86400000);
  const formattedValid = valid.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

  const clientName = overrides.clientName ?? '';
  const area = Number(overrides.area) || 0;
  const staff = Number(overrides.staffCount) || 0;
  const hourly = Number(overrides.hourlyRate) || 300;
  const estFot = staff > 0 ? staff * 4 * 22 * hourly : 0;

  return {
    id: `kp-${Date.now()}`,
    clientName,
    objectLabel: overrides.objectLabel ?? '',
    industry: industryKey,
    status: 'draft',
    locked: false,
    legalEntity: overrides.legalEntity || 'ooo',
    pricingMode: overrides.pricingMode || 'single',
    area,
    staffCount: staff,
    managerCount: 1,
    hourlyRate: hourly,
    scheduleText: overrides.scheduleText || '5/2 по 4 часа, поддерживающая и цикличная генуборка',
    equipmentText: overrides.equipmentText || 'Профессиональный инвентарь, тележки и сертифицированная химия',
    dateLabel: formattedToday,
    validUntilLabel: formattedValid,
    startDateLabel: 'В течение 14 дней',
    marginPct: 18,
    floorPrice: 0,
    coverTitle: clientName
      ? `Разработка и внедрение единой системы управления уборочным процессом для ${clientName}`
      : 'Разработка и внедрение единой системы управления уборочным процессом',
    coverSubtitle: industryKey === 'factory'
      ? 'Цель — чистые цеха и порядок по графику без вашего участия в контроле'
      : 'Цель — стабильное качество уборки и опрятное пространство каждый день',
    stakesTitle: industryKey === 'factory'
      ? 'По цеху судят о заводе'
      : industryKey === 'office'
        ? 'Арендаторы платят за состояние пространства'
        : 'Встречают по одёжке',
    stakesText: ind.values.join('. ') + '.',
    symptoms: [
      'Нестабильное качество уборки',
      'Замечания повторяются по кругу',
      'Приходится тратить время на контроль',
      'Сложно удерживать персонал на объекте',
    ],
    outcomes: [
      { title: 'Порядок по согласованному стандарту', text: 'Разрабатываем техкарты и маршрутные листы под специфику объекта.' },
      { title: 'Устраняем причины замечаний', text: 'При повторе недочёта корректируем график, химию или регламент.' },
      { title: 'Трёхступенчатый контроль качества', text: 'Сотрудник на участке, менеджер-технолог и проверки аудитора качества.' },
      { title: 'Стабильная команда без провалов', text: 'Официальное оформление, мотивация от качества и кадровый резерв.' },
    ],
    projectMetrics: [
      { num: area ? `${Math.round(area).toLocaleString('ru-RU')} м²` : '—', text: overrides.objectLabel || 'площадь объекта по ТЗ' },
      { num: staff ? `${staff} + 1` : '—', text: 'клинеры на объекте и менеджер-технолог' },
      { num: `${hourly} ₽/ч`, text: 'рыночная ставка для удержания опытных сотрудников' },
      { num: '3 ступени', text: 'контроль качества: клинер, менеджер и аудитор' },
    ],
    estimateItems: buildStandardEstimateItems(staff, estFot),
    packages: null,
    contactId: 'director',
    contactOverride: null,
    chatHistory: [],
    options: {
      ...ind.defaultOptions,
      ...(overrides.options || {}),
    },
    updatedAt: today.toLocaleDateString('ru-RU'),
  };
}

export function createProposalFromTemplate(overrides = {}) {
  return createBlankProposal(overrides);
}
