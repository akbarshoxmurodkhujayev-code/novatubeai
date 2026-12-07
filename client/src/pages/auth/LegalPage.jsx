import { Link, useLocation } from "react-router-dom";

function LegalPage() {
  const { pathname } = useLocation();
  const isPrivacy = pathname === "/privacy";

  return (
    <main className="auth-page">
      <article className="auth-card legal-card">
        <h1>NewTube <span>AI</span></h1>
        <h2>{isPrivacy ? "Maxfiylik siyosati" : "Foydalanish shartlari"}</h2>
        {isPrivacy ? (
          <>
            <p>Hisob ochganingizda email manzilingiz va profilingiz uchun kiritgan ma'lumotlaringiz saqlanadi. Email tasdiqlash, kirish, xavfsizlik va xizmatni ishlatish uchun zarur texnik ma'lumotlar qayta ishlanishi mumkin.</p>
            <p>Parollar bcrypt yordamida xeshlanadi va oddiy matn ko'rinishida saqlanmaydi. Sessiya cookie orqali boshqariladi. Parol tiklash yoki emailni tasdiqlash havolalari bir martalik va muddati cheklangan.</p>
            <p>Ma'lumotlar hisobni taqdim etish, xavfsizlikni ta'minlash va foydalanuvchi so'ragan funksiyalarni bajarish maqsadida ishlatiladi. Hisob yoki ma'lumotlarni o'chirish bo'yicha sayt ma'muriga murojaat qiling.</p>
          </>
        ) : (
          <>
            <p>NewTube AI hisobidan foydalanishda to'g'ri ma'lumot taqdim eting, hisobingiz maxfiyligini saqlang va xizmatdan qonuniy foydalaning.</p>
            <p>Saytga joylangan video, izoh, profil rasmi va boshqa materiallar uchun ularni joylagan foydalanuvchi javobgar. Boshqa shaxslarning huquqlarini buzuvchi yoki noqonuniy kontent joylamang.</p>
            <p>Xavfsizlik va xizmat barqarorligi uchun qoidabuzarlik yoki zararli faoliyatga aloqador hisoblar cheklanishi mumkin. Xizmat funksiyalari va ushbu shartlar o'zgarishi mumkin.</p>
          </>
        )}
        <p className="auth-switch"><Link to="/register">Ro'yxatdan o'tishga qaytish</Link></p>
      </article>
    </main>
  );
}

export default LegalPage;
