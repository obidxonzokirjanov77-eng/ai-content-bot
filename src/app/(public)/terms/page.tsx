import type { Metadata } from "next";

export const metadata: Metadata = { title: "Foydalanish shartlari — AI CONTENT" };

const S = [
  ["Xizmat", "AI CONTENT kontent yaratish uchun AI vositalarini taqdim etadi. AI natijalari tavsiya xarakterida bo‘ladi. Ularni e’lon qilishdan oldin tekshirish foydalanuvchining mas’uliyatida."],
  ["Foydalanish", "Boshqalarning huquqlarini buzadigan, noqonuniy yoki zararli kontent yaratish taqiqlanadi. Qoidabuzarlik aniqlansa, hisob bloklanishi mumkin."],
  ["Tariflar va to‘lov", "Pullik tariflar Telegram Stars orqali to‘lanadi. Oylik obuna har 30 kunda avtomatik yangilanadi va istalgan vaqtda bekor qilinishi mumkin. Tarif joriy davr oxirigacha ishlaydi. AI so‘rovlar limiti har oy yangilanadi."],
  ["Mualliflik huquqi", "Siz yaratgan natijalardan erkin foydalanasiz. Musiqa va boshqa uchinchi tomon materiallarini ishlatishda litsenziya shartlariga rioya qiling."],
  ["O‘zgarishlar", "Shartlar yangilanishi mumkin. Muhim o‘zgarishlar haqida bot orqali xabar beriladi."],
];

export default function Terms() {
  return (
    <>
      <h1 className="text-[30px]">Foydalanish shartlari</h1>
      {S.map(([h, p]) => (
        <section key={h} className="mt-7">
          <h2 className="font-sans text-[17px] font-bold tracking-normal">{h}</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-mist">{p}</p>
        </section>
      ))}
    </>
  );
}
