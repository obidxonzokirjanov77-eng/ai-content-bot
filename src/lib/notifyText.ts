/** Localized texts for server-generated notifications (rendered in the recipient's interface language). */
type L = "uz" | "ru" | "en";
const T = {
  planExpiredTitle: { uz: "Obuna muddati tugadi", ru: "Срок подписки истёк", en: "Your subscription has ended" },
  planExpiredBody: {
    uz: "{plan} tarifi muddati tugadi. Hisobingiz Free tarifiga o‘tkazildi.",
    ru: "Срок тарифа {plan} истёк. Аккаунт переведён на тариф Free.",
    en: "Your {plan} plan has ended. Your account is now on the Free plan.",
  },
  planActivatedTitle: { uz: "{plan} faollashtirildi", ru: "Тариф {plan} активирован", en: "{plan} activated" },
  planActivatedBody: { uz: "Obuna {date} gacha amal qiladi.", ru: "Подписка действует до {date}.", en: "Your subscription is valid until {date}." },
  paymentRejectedTitle: { uz: "To‘lov so‘rovi rad etildi", ru: "Заявка на оплату отклонена", en: "Payment request rejected" },
  paymentRejectedBody: {
    uz: "Batafsil ma’lumot uchun yordam xizmatiga murojaat qiling",
    ru: "За подробностями обратитесь в поддержку",
    en: "Contact support for details",
  },
  newPaymentTitle: { uz: "Yangi to‘lov so‘rovi", ru: "Новая заявка на оплату", en: "New payment request" },
  teamInviteTitle: { uz: "“{team}” jamoasiga taklif", ru: "Приглашение в команду «{team}»", en: "Invitation to “{team}”" },
  teamInviteBody: { uz: "{name} sizni jamoaga taklif qildi", ru: "{name} приглашает вас в команду", en: "{name} invited you to the team" },
  inviteAcceptedTitle: { uz: "Taklif qabul qilindi", ru: "Приглашение принято", en: "Invite accepted" },
  inviteAcceptedBody: { uz: "{name} jamoaga qo‘shildi", ru: "{name} присоединился к команде", en: "{name} joined the team" },
  newChat: { uz: "Yangi suhbat", ru: "Новый чат", en: "New chat" },
  invoiceMonthly: {
    uz: "{plan} tarifi: 30 kun. Har oy avtomatik yangilanadi, istalgan vaqtda bekor qilish mumkin.",
    ru: "Тариф {plan}: 30 дней. Продлевается автоматически каждый месяц, можно отменить в любой момент.",
    en: "{plan} plan for 30 days. Renews monthly, cancel anytime.",
  },
  invoiceYearly: { uz: "{plan} tarifi: 1 yil.", ru: "Тариф {plan}: 1 год.", en: "{plan} plan for 1 year." },
  openApp: { uz: "📱 Ilovani ochish", ru: "📱 Открыть приложение", en: "📱 Open the app" },
  reminderTitle: { uz: "⏰ Eslatma", ru: "⏰ Напоминание", en: "⏰ Reminder" },
  openCalendar: { uz: "📅 Kalendarni ochish", ru: "📅 Открыть календарь", en: "📅 Open calendar" },
} as const;

export function nt(locale: string | null | undefined, key: keyof typeof T, vars: Record<string, string | number> = {}) {
  const l = (["uz", "ru", "en"].includes(locale ?? "") ? locale : "uz") as L;
  return T[key][l].replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}
