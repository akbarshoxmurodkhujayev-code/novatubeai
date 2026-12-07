# NewTube AI

Haqiqiy YouTube ma'lumotlari (YouTube Data API v3) + Claude AI yordamchi.
Client: React + Vite + Redux Toolkit. Server: Express + MongoDB + JWT (cookie).

## Kerakli kalitlar (server/.env)
- `MONGO_URI`, `JWT_SECRET`
- `YOUTUBE_API_KEY` — Google Cloud Console > YouTube Data API v3 ni yoqing > Credentials > API key
- AI kaliti: `OPENROUTER_API_KEY` (openrouter.ai) yoki `ANTHROPIC_API_KEY` (bittasi yetadi)
- OpenRouter odatda bepul modellar routeridan foydalanadi; pullik model kerak bo'lsa `OPENROUTER_MODEL` ni sozlang. Bepul router ham provayderning tezlik/so'rov limitlariga bog'liq.
- Email tasdiqlash va parolni tiklash havolalari uchun `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` va provayderda tasdiqlangan `EMAIL_FROM` qiymatini kiriting. Havolalar bir martalik va 30 daqiqa amal qiladi.
- Google orqali kirish uchun Google Cloud Console'da OAuth Web client yarating. Client ID'ni `server/.env` dagi `GOOGLE_CLIENT_ID` va `client/.env` dagi `VITE_GOOGLE_CLIENT_ID` ga kiriting; frontend originini OAuth client'ning authorized JavaScript origins qismiga qo'shing.
- Backendda frontend originini `CLIENT_URL` sifatida belgilang. Bu emaildagi tasdiqlash va parol tiklash havolalarini yaratadi.
- Yangi admin hisobi uchun `ADMIN_EMAIL` va `ADMIN_PASSWORD` birga beriladi. Parol oddiy andozalardan xoli, kamida 8 belgi va ko‘pi bilan 72 UTF-8 bayt bo‘lsin. Harf, raqam hamda katta harf yoki maxsus belgi ishlating. `ADMIN_NAME` ixtiyoriy, uzunligi 2–50 belgi. Mavjud hisobning roli va paroli avtomatik o‘zgartirilmaydi.
- SMTP sozlamasini maxfiy qiymatlarni chiqarmasdan tekshirish: `cd server` va `npm run verify:smtp`. Brevo 535 qaytarsa, `SMTP_USER` Brevo SMTP login bo'lishi, `SMTP_PASS` esa SMTP key bo'lishi kerak (Brevo web API key emas); `.env` ni yangilab backendni qayta ishga tushiring.
Kalitlar faqat serverda turadi, brauzerga chiqmaydi.

## Ishga tushirish
1. `server/.env.example` faylidan `server/.env` nusxa oling va maxfiy qiymatlarni kiriting. So'ng `cd server`, `npm install`, `npm run dev`.
2. `client/.env.example` faylidan `client/.env` nusxa oling, Google Client ID'ni kiriting. So'ng `cd client`, `npm install`, `npm run dev` (http://localhost:5173).

`CLIENT_URL` client manziliga teng bo'lsin (CORS).

## Imkoniyatlar
- Google yoki email + parol bilan ro'yxatdan o'tish; emailni bir martalik havola bilan tasdiqlash
- Unutilgan parolni email orqali xavfsiz tiklash
- Bosh sahifa (trend + kategoriyalar), qidiruv, video sahifasi, kanal sahifasi
- YouTube video/kanal statistikasi (layk, izoh, obunachi, video va ko'rishlar) 60 soniyada yangilanadi; raqam ustiga bosib ixcham/aniq ko'rinishni almashtirish mumkin
- Shorts: YouTube'dagidek vertikal lenta (scroll, strelka tugmalari, ovoz)
- Like, izoh, obuna (MongoDB'da saqlanadi)
- Profil sahifasidan JPG, PNG yoki WebP formatida rasm tanlab, avatar sifatida saqlash mumkin; brauzer rasmni siqadi va server tekshirib saqlaydi (350 KB gacha)
- Kutubxona: oxirgi 24 soatda ko'rilgan video va Shorts tarixi, keyinroq ko'rish uchun saqlangan videolar va "Yuklab olishlar" ro'yxati; brauzerda foydalanuvchi bo'yicha saqlanadi
- "Yuklab olishlar" hozircha faqat video ro'yxatini saqlaydi, video faylini yuklab olish yoki offline ko'rish imkoniyati keyinroq qo'shiladi
- AI yordamchi: har qanday savol; video sahifasida shu video haqida so'rash
- Admin panel (/admin): statistika, foydalanuvchilar, izohlar moderatsiyasi

## Eslatma
YouTube qidiruvi alohida kunlik kvotaga ega. Server qidiruv natijalarini 10 daqiqa, Shorts qidiruvini 5 daqiqa va jonli statistikani 60 soniya keshlaydi. Kanal lentasi va video sahifasidagi shu kanal videolari YouTube yuklamalar ro‘yxatidan olinadi.

## Production muhiti

### Netlify

`netlify.toml` frontendni `client` katalogidan yig‘adi, `dist` ni nashr qiladi va SPA yo‘llariga fallback beradi. Netlify dashboardida `VITE_API_URL` qiymatini Render API’ning HTTPS manzili va `/api` bilan sozlang. Google orqali kirish uchun `VITE_GOOGLE_CLIENT_ID` va Google Cloud’dagi Authorized JavaScript origins ro‘yxatiga frontend originini kiriting. Brauzerga ochiq bo‘lgan `VITE_*` o‘zgaruvchilariga kalit yoki parol kiritmang.

### Render

`render.yaml` Node 24, `server` root katalogi, `npm ci --omit=dev`, `npm start` va `/api/health/ready` tekshiruvini belgilaydi. Mavjud xizmat uchun shu qiymatlarni dashboardda moslang. `MONGO_URI`, kamida 32 baytli tasodifiy `JWT_SECRET`, `CLIENT_URL` va ishlatiladigan integratsiya kalitlarini xavfsiz muhit o‘zgaruvchilari sifatida kiriting. `CLIENT_URL` bir nechta originni vergul bilan qabul qiladi. Birinchi origin email havolalari uchun ishlatiladi. `GET /api/health/live` jarayonni, `GET /api/health/ready` esa MongoDB ulanishi va shutdown holatini tekshiradi.

Brauzer sessiyasi uchun frontend va API’ni bitta saytning HTTPS subdomenlarida joylashtiring, masalan `app.example.com` va `api.example.com`. Netlify va Render alohida sayt domenlarida qolsa, backendda `SESSION_COOKIE_SAME_SITE=none` kerak. Brauzer third-party cookie’larni bloklasa, bu konfiguratsiyada sessiya ishlamasligi mumkin. `TRUST_PROXY_HOPS` qiymatini Render va har qanday oraliq reverse proxy zanjirida staging trafik bilan tekshiring. `0` qiymati forwarded IP manzilini o‘qimaydi. Rate limitlar hozir har bir jarayon xotirasida ishlaydi.

Avatar uchun `PUBLIC_API_ORIGIN` tashqi HTTPS originini belgilaydi. Render o‘zi e’lon qiladigan origin ishlatilsa `RENDER_EXTERNAL_URL` ham qo‘llanadi. Persist disk mavjud bo‘lsa, `AVATAR_UPLOAD_DIR` ni disk ichidagi yoziladigan papkaga sozlang va eski fayllarni o‘sha joyga ko‘chiring. Lokal ishlashda mavjud uploads papkasi ishlatiladi. Render diskisiz restart yoki deploydan keyin yuklangan fayllar saqlanishi kafolatlanmaydi.

OpenRouter chat javoblarini oqimda yuboradi. Anthropic bilan ayni chat javobi tayyor bo‘lganida yuboriladi. Provayder yoki proksi uzilgan so‘rovni qancha tez bekor qilishi foydalanilayotgan integratsiyaga bog‘liq.

### Render startup loglari

`server_start_failed` logida `stage`, `reason`, kerak bo‘lsa `variable` va MongoDB yoki tarmoq xatosining tanilgan `code` qiymati chiqadi. Startup MongoDB bilan aloqa, `users` kolleksiyasini o‘qish va indekslar initsializatsiyasi, ixtiyoriy admin seed hamda HTTP portini alohida tekshiradi. `mongodb_permission_denied` chiqsa, Atlas Database Access bo‘limida URI tanlagan ilova bazasi uchun database user’ga `readWrite` yoki teng maxsus ruxsatlar bering. `ADMIN_EMAIL` yoki `ADMIN_PASSWORD` dan bittasi yetishmasa, ixtiyoriy seed logda `optional_admin_seed_incomplete` deb ko‘rsatiladi.

### Tekshiruv buyruqlari

- Frontend, `cd client`  →  `npm run lint`, `npm run build`, `node --test`.
- Backend, `cd server`  →  `npm test`. Lokal MongoDB bilan integratsiya testini ham ishga tushirish uchun `NOVATUBE_TEST_LOCAL_DB=1` sozlang. Test faqat localhost’dagi o‘zi yaratgan vaqtinchalik bazadan foydalanadi.
- Birinchi ishlab chiqarish relizi oldidan staging’da Netlify–Render sessiyasi, Google OAuth, email tasdiqlash, parol tiklash, real video va AI javobini tekshiring.
