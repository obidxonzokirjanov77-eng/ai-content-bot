import type { Metadata } from "next";

export const metadata: Metadata = { title: "Maxfiylik siyosati — AI CONTENT" };

const S = [
  ["Qanday ma’lumot olinadi", "Telegram orqali kirganingizda ID, ism, username, profil rasmi va til sozlamasi olinadi. Platformada yaratgan natijalaringiz, g‘oyalaringiz, kalendar yozuvlaringiz va chat xabarlaringiz hisobingizga bog‘lanib saqlanadi."],
  ["Ma’lumotlar qanday ishlatiladi", "Faqat xizmatni ko‘rsatish uchun: natijalarni sizga moslashtirish, tarixni saqlash, bot orqali eslatma yuborish. Siz kiritgan matnlar natija yaratish uchun AI provayderga yuboriladi."],
  ["Uchinchi tomonlar", "AI generatsiya uchun AI provayder (masalan, Anthropic, OpenAI yoki Google), trendlar uchun Google Trends va YouTube Data API, to‘lovlar uchun Telegram Stars ishlatiladi. Ma’lumotlaringiz sotilmaydi."],
  ["Ma’lumotlarni o‘chirish", "Sozlamalar bo‘limida hisobingizni istalgan vaqtda o‘chirishingiz mumkin. Bunda barcha ma’lumotlaringiz butunlay o‘chiriladi."],
  ["Aloqa", "Savollar bo‘yicha bot administratoriga murojaat qiling."],
];

export default function Privacy() {
  return (
    <>
      <h1 className="text-[30px]">Maxfiylik siyosati</h1>
      {S.map(([h, p]) => (
        <section key={h} className="mt-7">
          <h2 className="font-sans text-[17px] font-bold tracking-normal">{h}</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-mist">{p}</p>
        </section>
      ))}
    </>
  );
}
