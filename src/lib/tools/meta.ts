/**
 * Tool registry (client-safe metadata). Prompts live in ./prompts.ts (server only).
 * To add a tool: add an entry here + a prompt builder in prompts.ts. The UI renders it automatically.
 */
import type { Feature } from "../plans";

export type L = { uz: string; ru: string; en: string };
export type Category = "content" | "script" | "trends" | "business" | "video";

export type FieldDef = {
  name: string;
  type: "text" | "textarea" | "select" | "number" | "date";
  label: L;
  placeholder?: L;
  required?: boolean;
  options?: { value: string; label: L }[];
  default?: string;
  maxLength?: number;
};

export type ToolDef = {
  id: string;
  category: Category;
  feature: Feature;
  icon: string;
  name: L;
  description: L;
  fields: FieldDef[];
  output: "markdown" | "plan" | "srt";
};

const l = (uz: string, ru: string, en: string): L => ({ uz, ru, en });

/* ───── reusable fields ───── */
const F = {
  topic: (req = true): FieldDef => ({
    name: "topic",
    type: "text",
    required: req,
    maxLength: 300,
    label: l("Mavzu yoki nisha", "Тема или ниша", "Topic or niche"),
    placeholder: l("Masalan: uy sharoitida qahva tayyorlash", "Например: кофе в домашних условиях", "e.g. making coffee at home"),
  }),
  audience: (): FieldDef => ({
    name: "audience",
    type: "text",
    maxLength: 200,
    label: l("Auditoriya", "Аудитория", "Audience"),
    placeholder: l("18–30 yosh, talabalar, Toshkent", "18–30 лет, студенты, Ташкент", "18–30, students, Tashkent"),
  }),
  tone: (): FieldDef => ({
    name: "tone",
    type: "select",
    default: "friendly",
    label: l("Ohang", "Тон", "Tone"),
    options: [
      { value: "friendly", label: l("Samimiy", "Дружелюбный", "Friendly") },
      { value: "expert", label: l("Ekspert", "Экспертный", "Expert") },
      { value: "funny", label: l("Hazilomuz", "С юмором", "Funny") },
      { value: "inspiring", label: l("Ilhomlantiruvchi", "Вдохновляющий", "Inspiring") },
      { value: "bold", label: l("Dadil va provokatsion", "Дерзкий", "Bold") },
      { value: "premium", label: l("Premium", "Премиальный", "Premium") },
    ],
  }),
  goal: (): FieldDef => ({
    name: "goal",
    type: "select",
    default: "reach",
    label: l("Maqsad", "Цель", "Goal"),
    options: [
      { value: "reach", label: l("Ko‘proq qamrov", "Охват", "Reach") },
      { value: "followers", label: l("Obunachilar", "Подписчики", "Followers") },
      { value: "engagement", label: l("Faollik", "Вовлечённость", "Engagement") },
      { value: "sales", label: l("Sotuv", "Продажи", "Sales") },
      { value: "trust", label: l("Ishonch va ekspertlik", "Доверие и экспертность", "Trust & authority") },
    ],
  }),
  count: (values: string[], def: string): FieldDef => ({
    name: "count",
    type: "select",
    default: def,
    label: l("Soni", "Количество", "Count"),
    options: values.map((v) => ({ value: v, label: l(v, v, v) })),
  }),
  platform: (def = "instagram", values = ["instagram", "tiktok", "youtube", "telegram", "facebook"]): FieldDef => ({
    name: "platform",
    type: "select",
    default: def,
    label: l("Platforma", "Платформа", "Platform"),
    options: values.map((v) => ({ value: v, label: PLATFORM_LABELS[v] ?? l(v, v, v) })),
  }),
  details: (label: L, placeholder?: L, req = false): FieldDef => ({
    name: "details",
    type: "textarea",
    required: req,
    maxLength: 4000,
    label,
    placeholder,
  }),
};

export const PLATFORM_LABELS: Record<string, L> = {
  instagram: l("Instagram", "Instagram", "Instagram"),
  tiktok: l("TikTok", "TikTok", "TikTok"),
  youtube: l("YouTube", "YouTube", "YouTube"),
  telegram: l("Telegram", "Telegram", "Telegram"),
  facebook: l("Facebook", "Facebook", "Facebook"),
  google: l("Google Ads", "Google Ads", "Google Ads"),
  mixed: l("Bir nechta platforma", "Несколько платформ", "Multiple platforms"),
  other: l("Boshqa", "Другое", "Other"),
};

const ideaFields = (platform: string): FieldDef[] => [
  F.topic(),
  F.audience(),
  F.goal(),
  F.tone(),
  F.count(["5", "10", "15"], "10"),
  { ...F.platform(platform), name: "platform", type: "select", options: [{ value: platform, label: PLATFORM_LABELS[platform] }] },
];

export const TOOLS: ToolDef[] = [
  /* ───────── CONTENT GENERATOR ───────── */
  {
    id: "reels-ideas",
    category: "content",
    feature: "basic",
    icon: "Clapperboard",
    output: "markdown",
    name: l("Reels g‘oyalari", "Идеи для Reels", "Reels ideas"),
    description: l(
      "Hook, syujet va kadr bilan tayyor Instagram Reels g‘oyalari",
      "Готовые идеи Reels с хуком, сюжетом и кадрами",
      "Ready Reels ideas with hook, plot and shots",
    ),
    fields: ideaFields("instagram"),
  },
  {
    id: "tiktok-ideas",
    category: "content",
    feature: "basic",
    icon: "Music2",
    output: "markdown",
    name: l("TikTok g‘oyalari", "Идеи для TikTok", "TikTok ideas"),
    description: l(
      "TikTok algoritmiga mos formatlar, trend shablonlar va hooklar",
      "Форматы под алгоритм TikTok, шаблоны и хуки",
      "Formats built for TikTok's algorithm, templates and hooks",
    ),
    fields: ideaFields("tiktok"),
  },
  {
    id: "shorts-ideas",
    category: "content",
    feature: "basic",
    icon: "MonitorPlay",
    output: "markdown",
    name: l("YouTube Shorts g‘oyalari", "Идеи для YouTube Shorts", "YouTube Shorts ideas"),
    description: l(
      "Qayta ko‘rishga undaydigan Shorts g‘oyalari va sarlavhalar",
      "Идеи Shorts с высоким досмотром и заголовки",
      "Shorts ideas built for rewatch, with titles",
    ),
    fields: ideaFields("youtube"),
  },
  {
    id: "ad-copy",
    category: "content",
    feature: "basic",
    icon: "Megaphone",
    output: "markdown",
    name: l("Reklama matni", "Рекламный текст", "Ad copy"),
    description: l(
      "AIDA va PAS formulalari asosida sotadigan reklama matnlari",
      "Продающие тексты по формулам AIDA и PAS",
      "Selling copy built on AIDA and PAS",
    ),
    fields: [
      {
        name: "product",
        type: "text",
        required: true,
        maxLength: 300,
        label: l("Mahsulot yoki xizmat", "Продукт или услуга", "Product or service"),
        placeholder: l("Masalan: onlayn ingliz tili kursi", "Например: онлайн-курс английского", "e.g. online English course"),
      },
      F.details(
        l("Taklif va afzalliklar", "Оффер и преимущества", "Offer and benefits"),
        l("Narx, chegirma, nima bilan farq qiladi...", "Цена, скидка, отличия...", "Price, discount, what makes it different..."),
      ),
      F.audience(),
      F.platform("instagram", ["instagram", "facebook", "telegram", "tiktok", "google"]),
      F.tone(),
      F.count(["3", "5"], "3"),
    ],
  },
  {
    id: "caption",
    category: "content",
    feature: "basic",
    icon: "Type",
    output: "markdown",
    name: l("Instagram caption", "Подпись для Instagram", "Instagram caption"),
    description: l(
      "Birinchi qatordayoq ushlab qoladigan postga matn va heshteglar",
      "Подписи, цепляющие с первой строки, и хештеги",
      "Captions that hook in the first line, plus hashtags",
    ),
    fields: [
      F.details(
        l("Post nima haqida?", "О чём пост?", "What is the post about?"),
        l("Rasm/video tavsifi va asosiy fikr", "Описание фото/видео и главная мысль", "Describe the visual and the main point"),
        true,
      ),
      F.tone(),
      {
        name: "length",
        type: "select",
        default: "medium",
        label: l("Uzunligi", "Длина", "Length"),
        options: [
          { value: "short", label: l("Qisqa", "Короткая", "Short") },
          { value: "medium", label: l("O‘rtacha", "Средняя", "Medium") },
          { value: "long", label: l("Uzun (storytelling)", "Длинная (сторителлинг)", "Long (storytelling)") },
        ],
      },
      {
        name: "hashtags",
        type: "select",
        default: "yes",
        label: l("Heshteglar", "Хештеги", "Hashtags"),
        options: [
          { value: "yes", label: l("Qo‘shilsin", "Добавить", "Include") },
          { value: "no", label: l("Kerak emas", "Не нужно", "No") },
        ],
      },
      F.count(["3", "5"], "3"),
    ],
  },
  {
    id: "hooks",
    category: "content",
    feature: "basic",
    icon: "Anchor",
    output: "markdown",
    name: l("Kuchli hooklar", "Сильные хуки", "Strong hooks"),
    description: l(
      "Videoning birinchi 3 soniyasi uchun matn, ovoz va vizual hooklar",
      "Текстовые, голосовые и визуальные хуки для первых 3 секунд",
      "Text, voice and visual hooks for the first 3 seconds",
    ),
    fields: [
      F.topic(),
      F.platform("instagram", ["instagram", "tiktok", "youtube"]),
      {
        name: "style",
        type: "select",
        default: "mixed",
        label: l("Uslub", "Стиль", "Style"),
        options: [
          { value: "mixed", label: l("Aralash", "Смешанный", "Mixed") },
          { value: "question", label: l("Savol", "Вопрос", "Question") },
          { value: "shock", label: l("Kutilmagan fakt", "Неожиданный факт", "Surprising fact") },
          { value: "story", label: l("Hikoya", "История", "Story") },
          { value: "mistake", label: l("Xato / muammo", "Ошибка / боль", "Mistake / pain") },
          { value: "curiosity", label: l("Qiziqish uyg‘otish", "Интрига", "Curiosity gap") },
        ],
      },
      F.count(["10", "20"], "10"),
    ],
  },
  {
    id: "cta",
    category: "content",
    feature: "basic",
    icon: "MousePointerClick",
    output: "markdown",
    name: l("Video uchun CTA", "CTA для видео", "Video CTA"),
    description: l(
      "Obuna, izoh, saqlash yoki xaridga undaydigan chaqiriqlar",
      "Призывы подписаться, комментировать, сохранить или купить",
      "Calls to follow, comment, save or buy",
    ),
    fields: [
      F.topic(),
      {
        name: "action",
        type: "select",
        default: "follow",
        label: l("Qanday harakat kerak?", "Какое действие нужно?", "Desired action"),
        options: [
          { value: "follow", label: l("Obuna bo‘lish", "Подписка", "Follow") },
          { value: "comment", label: l("Izoh yozish", "Комментарий", "Comment") },
          { value: "save", label: l("Saqlash", "Сохранение", "Save") },
          { value: "share", label: l("Ulashish", "Репост", "Share") },
          { value: "dm", label: l("Direktga yozish", "Написать в директ", "Send a DM") },
          { value: "buy", label: l("Xarid qilish", "Покупка", "Buy") },
          { value: "link", label: l("Havolaga o‘tish", "Переход по ссылке", "Click the link") },
        ],
      },
      F.platform("instagram", ["instagram", "tiktok", "youtube", "telegram"]),
      F.count(["5", "10"], "10"),
    ],
  },
  {
    id: "content-plan",
    category: "content",
    feature: "calendar",
    icon: "CalendarRange",
    output: "plan",
    name: l("Kontent reja", "Контент-план", "Content plan"),
    description: l(
      "Kunlik, haftalik yoki oylik reja — bir bosishda kalendarga qo‘shiladi",
      "План на день, неделю или месяц — в календарь одним кликом",
      "Daily, weekly or monthly plan — added to your calendar in one click",
    ),
    fields: [
      F.topic(),
      F.goal(),
      {
        name: "period",
        type: "select",
        default: "week",
        label: l("Davr", "Период", "Period"),
        options: [
          { value: "day", label: l("1 kun", "1 день", "1 day") },
          { value: "week", label: l("1 hafta", "1 неделя", "1 week") },
          { value: "month", label: l("1 oy", "1 месяц", "1 month") },
        ],
      },
      F.platform("instagram", ["instagram", "tiktok", "youtube", "telegram", "mixed"]),
      {
        name: "perWeek",
        type: "select",
        default: "5",
        label: l("Haftasiga nechta post", "Постов в неделю", "Posts per week"),
        options: ["3", "5", "7", "10", "14"].map((v) => ({ value: v, label: l(v, v, v) })),
      },
      {
        name: "startDate",
        type: "date",
        label: l("Boshlanish sanasi", "Дата начала", "Start date"),
      },
    ],
  },

  /* ───────── SCRIPT WRITER ───────── */
  {
    id: "video-script",
    category: "script",
    feature: "basic",
    icon: "ScrollText",
    output: "markdown",
    name: l("Video ssenariy", "Сценарий видео", "Video script"),
    description: l(
      "Hook, asosiy qism, qiziqarli faktlar, CTA va kadrma-kadr jadval",
      "Хук, основная часть, факты, CTA и покадровая таблица",
      "Hook, main part, facts, CTA and a shot-by-shot table",
    ),
    fields: [
      F.topic(),
      F.platform("instagram", ["instagram", "tiktok", "youtube"]),
      {
        name: "duration",
        type: "select",
        default: "30s",
        label: l("Davomiyligi", "Длительность", "Duration"),
        options: [
          { value: "15s", label: l("15 soniya", "15 секунд", "15 seconds") },
          { value: "30s", label: l("30 soniya", "30 секунд", "30 seconds") },
          { value: "60s", label: l("60 soniya", "60 секунд", "60 seconds") },
          { value: "3m", label: l("3 daqiqa", "3 минуты", "3 minutes") },
          { value: "10m", label: l("8–12 daqiqa (YouTube)", "8–12 минут (YouTube)", "8–12 minutes (YouTube)") },
        ],
      },
      F.audience(),
      F.tone(),
      F.details(
        l("Muhim faktlar yoki xabar (ixtiyoriy)", "Ключевые факты или посыл (необязательно)", "Key facts or message (optional)"),
        l("Videoda albatta aytilishi kerak bo‘lgan narsalar", "Что обязательно должно прозвучать", "What must be said in the video"),
      ),
    ],
  },
  {
    id: "script-rewrite",
    category: "script",
    feature: "pro_tools",
    icon: "Wand2",
    output: "markdown",
    name: l("Ssenariyni kuchaytirish", "Улучшить сценарий", "Improve a script"),
    description: l(
      "Mavjud ssenariyingizni qisqaroq, qiziqarliroq va sotuvchanroq qiladi",
      "Сделает ваш сценарий короче, интереснее и сильнее",
      "Makes your script tighter, more engaging and persuasive",
    ),
    fields: [
      F.details(l("Ssenariy matni", "Текст сценария", "Script text"), undefined, true),
      {
        name: "goal",
        type: "select",
        default: "retention",
        label: l("Nimani yaxshilash kerak?", "Что улучшить?", "What to improve"),
        options: [
          { value: "retention", label: l("Oxirigacha ko‘rish", "Досматриваемость", "Retention") },
          { value: "shorter", label: l("Qisqartirish", "Сократить", "Make it shorter") },
          { value: "viral", label: l("Viral potensial", "Вирусность", "Viral potential") },
          { value: "sales", label: l("Sotuv", "Продажи", "Sales") },
        ],
      },
      F.platform("instagram", ["instagram", "tiktok", "youtube"]),
    ],
  },

  /* ───────── TRENDS (manual competitor analysis) ───────── */
  {
    id: "competitor-manual",
    category: "trends",
    feature: "trends",
    icon: "ScanSearch",
    output: "markdown",
    name: l("Raqobatchi tahlili (Instagram/TikTok)", "Анализ конкурента (Instagram/TikTok)", "Competitor analysis (Instagram/TikTok)"),
    description: l(
      "Siz kiritgan postlar va ko‘rsatkichlar asosida raqobatchi strategiyasini tahlil qiladi",
      "Анализ стратегии конкурента по данным, которые вы вставите",
      "Analyses a competitor's strategy from the posts and numbers you paste",
    ),
    fields: [
      F.platform("instagram", ["instagram", "tiktok", "telegram", "facebook"]),
      {
        name: "account",
        type: "text",
        required: true,
        maxLength: 120,
        label: l("Akkaunt nomi", "Название аккаунта", "Account name"),
        placeholder: l("@raqobatchi", "@konkurent", "@competitor"),
      },
      F.details(
        l("Postlar, captionlar va ko‘rsatkichlar", "Посты, подписи и показатели", "Posts, captions and metrics"),
        l(
          "Oxirgi 5–15 post: mavzu, caption, ko‘rishlar, layklar, izohlar...",
          "Последние 5–15 постов: тема, подпись, просмотры, лайки...",
          "Last 5–15 posts: topic, caption, views, likes, comments...",
        ),
        true,
      ),
      F.topic(false),
    ],
  },

  /* ───────── BUSINESS MARKETING ───────── */
  {
    id: "ad-strategy",
    category: "business",
    feature: "business",
    icon: "Target",
    output: "markdown",
    name: l("Reklama strategiyasi", "Рекламная стратегия", "Advertising strategy"),
    description: l(
      "Kanallar, byudjet taqsimoti, kreativlar va KPI bilan to‘liq reja",
      "Каналы, бюджет, креативы и KPI — полный план",
      "Channels, budget split, creatives and KPIs — a complete plan",
    ),
    fields: [
      {
        name: "business",
        type: "text",
        required: true,
        maxLength: 300,
        label: l("Biznes va mahsulot", "Бизнес и продукт", "Business and product"),
        placeholder: l("Masalan: Chilonzordagi kofeynya", "Например: кофейня в Чиланзаре", "e.g. a coffee shop in Chilanzar"),
      },
      F.audience(),
      {
        name: "budget",
        type: "text",
        maxLength: 100,
        label: l("Oylik byudjet", "Месячный бюджет", "Monthly budget"),
        placeholder: l("Masalan: 5 000 000 so‘m", "Например: 5 000 000 сум", "e.g. $500"),
      },
      F.goal(),
      {
        name: "region",
        type: "text",
        maxLength: 120,
        label: l("Hudud", "Регион", "Region"),
        placeholder: l("Toshkent", "Ташкент", "Tashkent"),
      },
      F.details(l("Qo‘shimcha ma’lumot", "Дополнительно", "Extra context")),
    ],
  },
  {
    id: "target-texts",
    category: "business",
    feature: "pro_tools",
    icon: "Crosshair",
    output: "markdown",
    name: l("Target uchun matnlar", "Тексты для таргета", "Targeted ad texts"),
    description: l(
      "Har bir auditoriya segmenti uchun sarlavha, asosiy matn va CTA",
      "Заголовок, основной текст и CTA под каждый сегмент",
      "Headline, primary text and CTA for each audience segment",
    ),
    fields: [
      {
        name: "product",
        type: "text",
        required: true,
        maxLength: 300,
        label: l("Mahsulot yoki xizmat", "Продукт или услуга", "Product or service"),
      },
      F.details(l("Taklif (offer)", "Оффер", "Offer")),
      {
        name: "segments",
        type: "text",
        maxLength: 300,
        label: l("Auditoriya segmentlari", "Сегменты аудитории", "Audience segments"),
        placeholder: l("Yosh onalar; talabalar; ofis xodimlari", "Молодые мамы; студенты; офисные", "young mums; students; office workers"),
      },
      F.platform("instagram", ["instagram", "facebook", "telegram", "tiktok", "google"]),
    ],
  },
  {
    id: "sales-ideas",
    category: "business",
    feature: "pro_tools",
    icon: "TrendingUp",
    output: "markdown",
    name: l("Sotuvni oshirish g‘oyalari", "Идеи для роста продаж", "Sales growth ideas"),
    description: l(
      "Aksiya, upsell, kontent va xizmat orqali sotuvni oshirish yo‘llari",
      "Акции, допродажи, контент и сервис для роста продаж",
      "Promotions, upsells, content and service ideas to grow sales",
    ),
    fields: [
      {
        name: "business",
        type: "text",
        required: true,
        maxLength: 300,
        label: l("Biznes turi", "Тип бизнеса", "Business type"),
      },
      F.details(
        l("Hozirgi holat va muammo", "Текущая ситуация и проблема", "Current situation and problem"),
        l("Masalan: mijozlar bir marta keladi, qaytmaydi", "Например: клиенты не возвращаются", "e.g. customers don't come back"),
      ),
      {
        name: "avgCheck",
        type: "text",
        maxLength: 60,
        label: l("O‘rtacha chek", "Средний чек", "Average order value"),
      },
    ],
  },
  {
    id: "customer-acquisition",
    category: "business",
    feature: "business",
    icon: "Users",
    output: "markdown",
    name: l("Mijoz jalb qilish strategiyasi", "Стратегия привлечения клиентов", "Customer acquisition strategy"),
    description: l(
      "Voronka, kanallar, lead magnitlar va 30 kunlik harakat rejasi",
      "Воронка, каналы, лид-магниты и план на 30 дней",
      "Funnel, channels, lead magnets and a 30-day action plan",
    ),
    fields: [
      {
        name: "business",
        type: "text",
        required: true,
        maxLength: 300,
        label: l("Biznes va mahsulot", "Бизнес и продукт", "Business and product"),
      },
      F.audience(),
      {
        name: "channels",
        type: "text",
        maxLength: 200,
        label: l("Hozir ishlatilayotgan kanallar", "Текущие каналы", "Current channels"),
      },
      {
        name: "budget",
        type: "text",
        maxLength: 100,
        label: l("Byudjet", "Бюджет", "Budget"),
      },
    ],
  },
  {
    id: "business-content-strategy",
    category: "business",
    feature: "business",
    icon: "LayoutGrid",
    output: "markdown",
    name: l("Biznes uchun kontent strategiya", "Контент-стратегия для бизнеса", "Business content strategy"),
    description: l(
      "Kontent ustunlari, formatlar, chastota, jamoa resurslari va KPI",
      "Рубрики, форматы, частота, ресурсы команды и KPI",
      "Content pillars, formats, cadence, team resources and KPIs",
    ),
    fields: [
      {
        name: "business",
        type: "text",
        required: true,
        maxLength: 300,
        label: l("Biznes", "Бизнес", "Business"),
      },
      F.goal(),
      F.audience(),
      F.platform("mixed", ["instagram", "tiktok", "youtube", "telegram", "mixed"]),
      {
        name: "resources",
        type: "text",
        maxLength: 200,
        label: l("Resurslar", "Ресурсы", "Resources"),
        placeholder: l("1 SMM, 1 mobilograf, haftasiga 10 soat", "1 SMM, 1 мобилограф, 10 часов в неделю", "1 SMM, 1 videographer, 10 h/week"),
      },
    ],
  },

  /* ───────── VIDEO ASSISTANT ───────── */
  {
    id: "editing-ideas",
    category: "video",
    feature: "pro_tools",
    icon: "Scissors",
    output: "markdown",
    name: l("Montaj g‘oyalari", "Идеи для монтажа", "Editing ideas"),
    description: l(
      "O‘tishlar, effektlar, ritm va matn animatsiyalari bo‘yicha aniq g‘oyalar",
      "Переходы, эффекты, ритм и анимация текста",
      "Transitions, effects, pacing and text animation ideas",
    ),
    fields: [
      F.topic(),
      F.platform("instagram", ["instagram", "tiktok", "youtube"]),
      {
        name: "style",
        type: "select",
        default: "dynamic",
        label: l("Uslub", "Стиль", "Style"),
        options: [
          { value: "dynamic", label: l("Dinamik", "Динамичный", "Dynamic") },
          { value: "cinematic", label: l("Kinematografik", "Кинематографичный", "Cinematic") },
          { value: "minimal", label: l("Minimalistik", "Минималистичный", "Minimal") },
          { value: "vlog", label: l("Vlog", "Влог", "Vlog") },
          { value: "commercial", label: l("Reklama", "Рекламный", "Commercial") },
        ],
      },
      {
        name: "software",
        type: "select",
        default: "capcut",
        label: l("Dastur", "Программа", "Software"),
        options: [
          { value: "capcut", label: l("CapCut", "CapCut", "CapCut") },
          { value: "premiere", label: l("Premiere Pro", "Premiere Pro", "Premiere Pro") },
          { value: "davinci", label: l("DaVinci Resolve", "DaVinci Resolve", "DaVinci Resolve") },
          { value: "finalcut", label: l("Final Cut Pro", "Final Cut Pro", "Final Cut Pro") },
        ],
      },
      F.details(l("Mavjud kadrlar (ixtiyoriy)", "Имеющиеся кадры (необязательно)", "Footage you have (optional)")),
    ],
  },
  {
    id: "music-recommendations",
    category: "video",
    feature: "pro_tools",
    icon: "AudioLines",
    output: "markdown",
    name: l("Musiqa tavsiyalari", "Подбор музыки", "Music recommendations"),
    description: l(
      "Janr, kayfiyat, BPM va litsenziyali kutubxonalarda qidirish uchun so‘zlar",
      "Жанр, настроение, BPM и запросы для лицензионных библиотек",
      "Genre, mood, BPM and search terms for licensed libraries",
    ),
    fields: [
      F.topic(),
      {
        name: "mood",
        type: "select",
        default: "energetic",
        label: l("Kayfiyat", "Настроение", "Mood"),
        options: [
          { value: "energetic", label: l("Energiyali", "Энергичное", "Energetic") },
          { value: "calm", label: l("Sokin", "Спокойное", "Calm") },
          { value: "emotional", label: l("Emotsional", "Эмоциональное", "Emotional") },
          { value: "luxury", label: l("Hashamatli", "Люксовое", "Luxury") },
          { value: "funny", label: l("Kulgili", "Весёлое", "Playful") },
          { value: "epic", label: l("Epik", "Эпичное", "Epic") },
        ],
      },
      F.platform("instagram", ["instagram", "tiktok", "youtube"]),
    ],
  },
  {
    id: "shot-sequence",
    category: "video",
    feature: "pro_tools",
    icon: "Film",
    output: "markdown",
    name: l("Kadrlar ketma-ketligi", "Раскадровка", "Shot sequence"),
    description: l(
      "Plan turi, rakurs, harakat va davomiylik bilan shot-list",
      "Шот-лист с планом, ракурсом, движением и длительностью",
      "Shot list with framing, angle, movement and timing",
    ),
    fields: [
      F.topic(),
      {
        name: "duration",
        type: "select",
        default: "30s",
        label: l("Davomiyligi", "Длительность", "Duration"),
        options: [
          { value: "15s", label: l("15 soniya", "15 секунд", "15 seconds") },
          { value: "30s", label: l("30 soniya", "30 секунд", "30 seconds") },
          { value: "60s", label: l("60 soniya", "60 секунд", "60 seconds") },
          { value: "3m", label: l("3 daqiqa", "3 минуты", "3 minutes") },
        ],
      },
      {
        name: "location",
        type: "text",
        maxLength: 150,
        label: l("Joy", "Локация", "Location"),
        placeholder: l("Kafe, ko‘cha, studiya...", "Кафе, улица, студия...", "Café, street, studio..."),
      },
      {
        name: "equipment",
        type: "select",
        default: "phone",
        label: l("Texnika", "Техника", "Equipment"),
        options: [
          { value: "phone", label: l("Telefon", "Телефон", "Phone") },
          { value: "phone_gimbal", label: l("Telefon + stabilizator", "Телефон + стабилизатор", "Phone + gimbal") },
          { value: "camera", label: l("Kamera", "Камера", "Camera") },
          { value: "drone", label: l("Kamera + dron", "Камера + дрон", "Camera + drone") },
        ],
      },
    ],
  },
  {
    id: "subtitles",
    category: "video",
    feature: "pro_tools",
    icon: "Captions",
    output: "srt",
    name: l("Subtitr (SRT)", "Субтитры (SRT)", "Subtitles (SRT)"),
    description: l(
      "Matndan vaqt belgilari bilan SRT subtitr. Audio/videodan ham olish mumkin",
      "SRT-субтитры из текста с таймкодами. Можно и из аудио/видео",
      "Timed SRT subtitles from text — or straight from audio/video",
    ),
    fields: [
      F.details(l("Video matni (voiceover)", "Текст видео (озвучка)", "Video text (voiceover)"), undefined, true),
      {
        name: "seconds",
        type: "number",
        default: "30",
        label: l("Video davomiyligi (soniya)", "Длительность видео (сек)", "Video length (seconds)"),
      },
      {
        name: "maxChars",
        type: "select",
        default: "32",
        label: l("Bir qatordagi belgilar", "Символов в строке", "Characters per line"),
        options: ["24", "32", "42"].map((v) => ({ value: v, label: l(v, v, v) })),
      },
    ],
  },
  {
    id: "montage-script",
    category: "video",
    feature: "pro_tools",
    icon: "SlidersHorizontal",
    output: "markdown",
    name: l("Montaj ssenariysi", "Монтажный сценарий", "Editing script"),
    description: l(
      "Taymkodlar bilan: qaysi kadr, qaysi o‘tish, qaysi matn va ovoz",
      "С таймкодами: какой кадр, переход, текст и звук",
      "Timecoded: which shot, transition, text and sound",
    ),
    fields: [
      F.details(
        l("Mavjud kadrlar ro‘yxati", "Список отснятых кадров", "List of footage"),
        l("1) mijoz kirib keladi 2) qahva tayyorlash close-up...", "1) клиент входит 2) крупный план кофе...", "1) customer walks in 2) coffee close-up..."),
        true,
      ),
      {
        name: "duration",
        type: "select",
        default: "30s",
        label: l("Yakuniy davomiylik", "Итоговая длительность", "Final length"),
        options: [
          { value: "15s", label: l("15 soniya", "15 секунд", "15 seconds") },
          { value: "30s", label: l("30 soniya", "30 секунд", "30 seconds") },
          { value: "60s", label: l("60 soniya", "60 секунд", "60 seconds") },
          { value: "3m", label: l("3 daqiqa", "3 минуты", "3 minutes") },
        ],
      },
      F.platform("instagram", ["instagram", "tiktok", "youtube"]),
      F.topic(false),
    ],
  },
  {
    id: "cover-prompts",
    category: "video",
    feature: "pro_tools",
    icon: "ImagePlus",
    output: "markdown",
    name: l("Reels cover promptlari", "Промпты для обложки Reels", "Reels cover prompts"),
    description: l(
      "Midjourney, DALL·E, Ideogram uchun muqova promptlari va dizayn maslahatlari",
      "Промпты для Midjourney, DALL·E, Ideogram и советы по дизайну",
      "Cover prompts for Midjourney, DALL·E, Ideogram plus design tips",
    ),
    fields: [
      F.topic(),
      {
        name: "coverText",
        type: "text",
        maxLength: 80,
        label: l("Muqovadagi yozuv", "Текст на обложке", "Text on the cover"),
      },
      {
        name: "style",
        type: "select",
        default: "bold",
        label: l("Vizual uslub", "Визуальный стиль", "Visual style"),
        options: [
          { value: "bold", label: l("Yorqin va dadil", "Яркий и смелый", "Bold") },
          { value: "minimal", label: l("Minimal", "Минимализм", "Minimal") },
          { value: "cinematic", label: l("Kinematografik", "Кинематографичный", "Cinematic") },
          { value: "3d", label: l("3D", "3D", "3D") },
          { value: "photo", label: l("Real foto", "Реалистичное фото", "Photographic") },
        ],
      },
      F.count(["3", "5"], "5"),
    ],
  },
];

export const TOOL_MAP = Object.fromEntries(TOOLS.map((t) => [t.id, t])) as Record<string, ToolDef>;

export const CATEGORY_META: Record<Category, { icon: string; name: L; description: L; href: string }> = {
  content: {
    icon: "Sparkles",
    href: "/create#content",
    name: l("Kontent generator", "Генератор контента", "Content generator"),
    description: l(
      "Reels, TikTok va Shorts g‘oyalari, captionlar, hook va CTA",
      "Идеи для Reels, TikTok и Shorts, подписи, хуки и CTA",
      "Reels, TikTok and Shorts ideas, captions, hooks and CTAs",
    ),
  },
  script: {
    icon: "ScrollText",
    href: "/create#script",
    name: l("Ssenariy yozuvchi", "Сценарист", "Script writer"),
    description: l(
      "Mavzu kiriting — kadrma-kadr ssenariy oling",
      "Введите тему — получите покадровый сценарий",
      "Enter a topic, get a shot-by-shot script",
    ),
  },
  trends: {
    icon: "Radar",
    href: "/trends",
    name: l("Trend tahlilchi", "Анализ трендов", "Trend analyzer"),
    description: l(
      "Google Trends va YouTube’dan jonli ma’lumot, raqobatchi tahlili",
      "Живые данные Google Trends и YouTube, анализ конкурентов",
      "Live data from Google Trends and YouTube, competitor analysis",
    ),
  },
  business: {
    icon: "Briefcase",
    href: "/create#business",
    name: l("Biznes marketing", "Бизнес-маркетинг", "Business marketing"),
    description: l(
      "Reklama strategiyasi, target matnlari va sotuv g‘oyalari",
      "Рекламная стратегия, таргет и идеи для продаж",
      "Ad strategy, targeted copy and sales ideas",
    ),
  },
  video: {
    icon: "Video",
    href: "/create#video",
    name: l("Video yordamchi", "Видео-ассистент", "Video assistant"),
    description: l(
      "Montaj, musiqa, shot-list, subtitr va muqova promptlari",
      "Монтаж, музыка, шот-лист, субтитры и обложки",
      "Editing, music, shot lists, subtitles and covers",
    ),
  },
};

export function toolsByCategory(c: Category) {
  return TOOLS.filter((t) => t.category === c);
}
