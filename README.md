# NewTube AI

Haqiqiy YouTube ma'lumotlari (YouTube Data API v3) + Claude AI yordamchi.
Client: React + Vite + Redux Toolkit. Server: Express + MongoDB + JWT (cookie).

## Kerakli kalitlar (server/.env)
- `MONGO_URI`, `JWT_SECRET`
- `YOUTUBE_API_KEY` — Google Cloud Console > YouTube Data API v3 ni yoqing > Credentials > API key
- AI kaliti: `OPENROUTER_API_KEY` (openrouter.ai) yoki `ANTHROPIC_API_KEY` (bittasi yetadi)
- OpenRouter odatda bepul modellar routeridan foydalanadi; pullik model kerak bo'lsa `OPENROUTER_MODEL` ni sozlang. Bepul router ham provayderning tezlik/so'rov limitlariga bog'liq.
- Email tasdiqlash, tasdiqlash havolasini qayta yuborish va parolni tiklash uchun `BREVO_API_KEY` hamda Brevo’dagi tasdiqlangan `EMAIL_FROM` ni backendga sozlang. Havolalar bir martalik va 30 daqiqa amal qiladi.
- Google orqali kirish uchun Google Cloud Console'da OAuth Web client yarating. Client ID'ni `server/.env` dagi `GOOGLE_CLIENT_ID` va `client/.env` dagi `VITE_GOOGLE_CLIENT_ID` ga kiriting; frontend originini OAuth client'ning authorized JavaScript origins qismiga qo'shing.
- Backendda CORS uchun frontend originini `CLIENT_URL` sifatida belgilang. Production tasdiqlash va parol tiklash havolalari `https://novatubeai.netlify.app` manzilidan yig‘iladi.
- Yangi admin hisobi uchun `ADMIN_EMAIL` va `ADMIN_PASSWORD` birga beriladi. Parol oddiy andozalardan xoli, kamida 8 belgi va ko‘pi bilan 72 UTF-8 bayt bo‘lsin. Harf, raqam hamda katta harf yoki maxsus belgi ishlating. `ADMIN_NAME` ixtiyoriy, uzunligi 2–50 belgi. Mavjud hisobning roli va paroli avtomatik o‘zgartirilmaydi.
- Brevo’dagi faol yuboruvchini xat jo‘natmasdan tekshirish uchun `server` katalogida `npm run verify:email` ni ishlating. Bu tekshiruv API kaliti va yuboruvchini tekshiradi. Xatning manzilga yetib borishini Transactional Email loglaridan tekshiring.
Kalitlar faqat serverda turadi, brauzerga chiqmaydi.

## Ishga tushirish
1. `server/.env.example` faylidan `server/.env` nusxa oling va maxfiy qiymatlarni kiriting. So'ng `cd server`, `npm install`, `npm run dev`.
2. `client/.env.example` faylidan `client/.env` nusxa oling, Google Client ID'ni kiriting. So'ng `cd client`, `npm install`, `npm run dev` (http://localhost:5173).

`CLIENT_URL` client manziliga teng bo'lsin (CORS).

Tugallanmagan ro‘yxatdan o‘tish uchun kirish sahifasidan tasdiqlash havolasini qayta so‘rash mumkin. Tasdiqlash havolasida avval tanlangan parol so‘raladi. U esdan chiqqan bo‘lsa, parolni tiklash havolasini so‘rang. Emaildagi haqiqiy tiklash havolasi bilan yangi parol saqlanganda hisob tasdiqlanadi va eski havolalar bekor bo‘ladi. Auth frontend va backend yangilanishlarini birga chiqaring.

Yangi hisobning username’i ism yoki taxallusdan avtomatik yaratiladi. Shu username band bo‘lsa, server harf-raqamli qo‘shimcha ajratadi. Bir xil ism ishlatish mumkin, email manzili esa yagona bo‘lishi kerak.

## Imkoniyatlar
- Google yoki email + parol bilan ro'yxatdan o'tish; emailni bir martalik havola bilan tasdiqlash
- Unutilgan parolni email orqali xavfsiz tiklash
- Bosh sahifa (trend + kategoriyalar), qidiruv, video sahifasi, kanal sahifasi
- YouTube video/kanal statistikasi (layk, izoh, obunachi, video va ko'rishlar) 60 soniyada yangilanadi; raqam ustiga bosib ixcham/aniq ko'rinishni almashtirish mumkin
- Shorts: YouTube'dagidek vertikal lenta (scroll, strelka tugmalari, ovoz)
- Like, izoh, obuna (MongoDB'da saqlanadi)
- Profil sahifasidan JPG, PNG yoki WebP formatida rasm tanlab, avatar sifatida saqlash mumkin; brauzer rasmni siqadi va server tekshirib saqlaydi (350 KB gacha)
- Kutubxona: oxirgi 24 soatdagi video va Shorts tarixi MongoDB'da hisob bo‘yicha saqlanadi. Saqlangan videolar va yuklab olishlar ro‘yxati shu brauzerda hisob ID’si bo‘yicha ajratiladi.
- "Yuklab olishlar" hozircha faqat video ro'yxatini saqlaydi, video faylini yuklab olish yoki offline ko'rish imkoniyati keyinroq qo'shiladi
- AI yordamchi: har qanday savol; video sahifasida shu video haqida so'rash
- Admin panel (/admin): statistika, foydalanuvchilar, izohlar moderatsiyasi

## Eslatma
Bosh sahifa va Shorts `/api/yt/feed/:kind` orqali umumiy nomzodlar to‘plamidan foydalanadi. Bosh sahifa uchun ommabop videolar va bir nechta kategoriyalar, Shorts uchun uchta mavzu olinadi. To‘plam yetarli bo‘lmasa, mavjud keyingi sahifa tokeni bilan bitta qo‘shimcha sahifa olinadi. Bosh sahifaning umumiy keshi 15 daqiqa, tanlangan mavzular keshi 60 daqiqa, Shorts keshi 2 soat amal qiladi. Har bir to‘plam uchun parallel upstream so‘rovlar birlashtiriladi. YouTube kvota yoki tarmoq xatosi bo‘lsa, mavjud to‘plam vaqtincha ishlatiladi.

Brauzer Bosh sahifa va Shorts uchun oxirgi 200 ta ko‘rsatilgan video ID’sini sessiyada alohida saqlaydi. Yangilashda avval yangi ID’lar, yetishmasa avvalroq ko‘rsatilgan ID’lar tanlanadi. Navbat kanallar va kategoriyalarni aralashtiradi, obuna bo‘lingan kanallarga biroz ustunlik beradi. Brauzer fokusga qaytganda oqim yangilanmaydi.

YouTube qidiruvi alohida kunlik kvotaga ega. Server qidiruv natijalarini 10 daqiqa, Shorts qidiruvini 5 daqiqa va jonli statistikani 60 soniya keshlaydi. Kanal lentasi va video sahifasidagi shu kanal videolari YouTube yuklamalar ro‘yxatidan olinadi.

## Production muhiti

### Netlify

`netlify.toml` frontendni `client` katalogidan yig‘adi, `dist` ni nashr qiladi va SPA yo‘llariga fallback beradi. `/api/*` qoidasi SPA fallback’dan oldin turadi va so‘rovlarni Render’ga uzatadi. Production frontend har doim nisbiy `/api` ishlatadi. Netlify dashboardidan eski `VITE_API_URL` qiymatini olib tashlang. Lokal Vite dev serverida bu o‘zgaruvchi ixtiyoriy. Google orqali kirish uchun `VITE_GOOGLE_CLIENT_ID` va Google Cloud’dagi Authorized JavaScript origins ro‘yxatiga frontend originini kiriting. Brauzerga ochiq bo‘lgan `VITE_*` o‘zgaruvchilariga kalit yoki parol kiritmang.

### Render

`render.yaml` Node 24, `server` root katalogi, `npm ci --omit=dev`, `npm start` va `/api/health/ready` tekshiruvini belgilaydi. Mavjud xizmat uchun shu qiymatlarni dashboardda moslang. `MONGO_URI`, kamida 32 baytli tasodifiy `JWT_SECRET`, `CLIENT_URL` va ishlatiladigan integratsiya kalitlarini xavfsiz muhit o‘zgaruvchilari sifatida kiriting. `CLIENT_URL` bir nechta originni vergul bilan qabul qiladi. Originlar tartibi production email havolalariga ta’sir qilmaydi. `GET /api/health/live` jarayonni, `GET /api/health/ready` esa MongoDB ulanishi va shutdown holatini tekshiradi.

Render’da `NODE_ENV=production` va `CLIENT_URL=https://novatubeai.netlify.app` ni sozlang. Ishlatilayotgan boshqa ishonchli originlar bo‘lsa, ularni vergul bilan qo‘shing. Eski `SESSION_COOKIE_SAME_SITE` o‘zgaruvchisini olib tashlang. Cookie `__Host-novatube_token` nomi bilan `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/` bayroqlarida beriladi. Netlify URL orqali ochilgan sessiya shu hostga bog‘lanadi. Foydalanuvchilar o‘tishdan keyin bir marta qayta kiradi. `TRUST_PROXY_HOPS` uchun faqat avval tekshirilgan qiymatni saqlang. Tekshirilgan qiymat bo‘lmasa `0` ishlatiladi. Netlify hop’ini ko‘r-ko‘rona qo‘shmang, chunki Render manzili bevosita ham ochiq. Rate limitlar har bir jarayon xotirasida ishlaydi.

`POST /api/ai/chat` Netlify Edge Function orqali javobni bo‘laklab uzatadi. Oddiy proxy rewrite’ning 26 soniyalik chegarasi qolgan yo‘llarga tatbiq etiladi. Edge Function uchun Netlify sozlamasida Split Testing yoqilmagan bo‘lsin. API javoblarida Render `Cache-Control: no-store` va `Netlify-CDN-Cache-Control: no-store` beradi. Yangilanishdan keyin Netlify manzilida login javobidan cookie atributlarini, qayta yuklangandan keyin `/api/auth/me` dagi sessiyani, logout’dan keyin anonim javobni va AI javobining bo‘laklab kelishini tekshiring. [Netlify proxy cheklovlari](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/) · [Edge Function cheklovlari](https://docs.netlify.com/build/edge-functions/limits/)

Avatar uchun `PUBLIC_API_ORIGIN` tashqi HTTPS originini belgilaydi. Render o‘zi e’lon qiladigan origin ishlatilsa `RENDER_EXTERNAL_URL` ham qo‘llanadi. Persist disk mavjud bo‘lsa, `AVATAR_UPLOAD_DIR` ni disk ichidagi yoziladigan papkaga sozlang va eski fayllarni o‘sha joyga ko‘chiring. Lokal ishlashda mavjud uploads papkasi ishlatiladi. Render diskisiz restart yoki deploydan keyin yuklangan fayllar saqlanishi kafolatlanmaydi.

OpenRouter chat javoblarini oqimda yuboradi. Anthropic bilan ayni chat javobi tayyor bo‘lganida yuboriladi. Provayder yoki proksi uzilgan so‘rovni qancha tez bekor qilishi foydalanilayotgan integratsiyaga bog‘liq.

### Render’da email

Render xizmatining **Environment** bo‘limida `BREVO_API_KEY` uchun Brevo API kalitini va `EMAIL_FROM` uchun o‘sha Brevo hisobidagi tasdiqlangan yuboruvchini kiriting. `EMAIL_FROM` oddiy email yoki `NewTube AI <sender@example.com>` shaklida bo‘lishi mumkin. `CLIENT_URL` ro‘yxatiga `https://novatubeai.netlify.app` originini kiriting. Ilova xatlarni Brevo Transactional API’ga HTTPS orqali yuboradi va javob uchun 15 soniya kutadi. Avvalgi `SMTP_*` qiymatlari ishlatilmaydi.

### Mahalliy Shorts va Cloudinary

Mahalliy Shorts uchun alohida Cloudinary product environment va shu muhitning API kalitlari kerak. Free rejasida 25 oylik kredit saqlash, uzatish va transformatsiyalar o‘rtasida ishlatiladi. Ilova limiti 25 MiB va 180 soniya. Bir muhitda 48 ta joy ajratiladi, bunga qoralama, tekshirilayotgan va o‘chirilishi kutilayotgan videolar ham kiradi. Har administrator uchun bir soatda 6 ta yuklash ruxsati beriladi. [Cloudinary narxlari](https://cloudinary.com/pricing)

1. Cloudinary’da alohida sinov muhitini va **Signed** upload preset’ni yarating. Faqat MP4 formatini ruxsat eting. Preset’da tashqi manbadan avtomatik yuklash, unsigned preset, avtomatik ommaviy nashr yoki kiruvchi transformatsiyani yoqmang. Ilova serveri maxsus public ID, `authenticated` turi va `overwrite=false` ni imzolaydi.
2. Sinov Render xizmatining **Environment** bo‘limiga `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` va `CLOUDINARY_NATIVE_SHORTS_PRESET` ni kiriting. Bu o‘zgaruvchilar faqat backend uchun. MongoDB foydalanuvchisiga `nativeshorts` kolleksiyasi va indekslarini yaratish huquqi kerak. Netlify build muhitiga kalit qo‘shish talab etilmaydi.
3. Administrator panelida **Mahalliy Shorts** orqali portret MP4 (H.264, ovoz mavjud bo‘lsa AAC) ni qoralamaga yuklang. O‘zingizga tegishli yoki litsenziyalangan faylni tanlang. Litsenziya matni muallif ko‘rsatishni talab qilsa, tavsifga kreditni kiriting. Xotiradagi format, kodek, hajm, davomiylik va o‘lcham server tomonidan tekshiriladi. Qoralamani ko‘rib, nashr qiling.
4. Sinov brauzerlarida Cloudinary’dan to‘g‘ridan-to‘g‘ri yuklashni, admin qoralama ko‘rishini, oddiy foydalanuvchi ijrosini, mobil Safari va Chrome’da ijro hamda Range so‘rovlarini tekshiring. Qoralamaga qaytarish yangi media havolalari berilishini to‘xtatadi. Oldin berilgan havola 30 daqiqagacha amal qilishi mumkin. Yuklash ruxsati tugashidan oldingi o‘chirish videoni darhol yashiradi. Cloudinary’dan o‘chirish uchun ruxsat muddati tugagach amalni takrorlang. Joy faqat Cloudinary o‘chirishni tasdiqlagach bo‘shaydi.
5. Sinov muvaffaqiyatli yakunlangach, shu konfiguratsiyani production uchun alohida Cloudinary muhitida qo‘llang. Sozlamalar kiritilmagan holda Shorts odatdagidek rasmiy YouTube pleyeriga o‘tadi. Mahalliy videolar mavjud bo‘lsa, ular asosiy rejimda chiqadi. YouTube rejimi `/shorts?mode=youtube` manzilida ochiladi.

Bu versiyada vaqtinchalik imzolangan MP4 havolalari ishlatiladi. Ular CDN’da keshlanmaydi va Cloudinary hisobida yuqoriroq trafik sarflashi mumkin. HLS/DASH yoqilmagan. [Cloudinary media himoyasi](https://cloudinary.com/documentation/control_access_to_media)

### Video tarixi va eski yozuvlar

Backend ishga tushganda `videoarchives` kolleksiyasi va indekslari tayyorlanadi. MongoDB 5.0 yoki yangiroq versiyasi hamda ilova bazasida yozish, kolleksiya va indeks yaratish huquqi kerak. `expiresAt` indeksi faqat video tarixi hujjatlariga qo‘llanadi. API muddati tugagan yozuvlarni TTL tozalash vaqtidan qat’i nazar chiqarib tashlaydi.

Avvalgi versiyada video tarixi brauzerda saqlangan. Brauzer soati yoki egasi tasdiqlanmagan yozuvlar yangi arxivga ko‘chirilmaydi. Saqlangan videolar va yuklab olishlarning mavjud, aniq hisob ID’siga bog‘langan yozuvlari o‘qiladi.

Agar alohida muhitda tarixning maxsus server nusxasi mavjud bo‘lsa, avval MongoDB zaxirasini alohida sinov bazasiga tiklang. Sinovda manba hisob ID’sini `users._id` bilan, asl `viewedAt` qiymatini esa server yaratgan BSON sana bilan tekshiring. Faqat `viewedAt <= hozir` va `viewedAt + 24 soat > hozir` shartlariga mos yozuvlarni ko‘chirish rejasiga kiriting. Bir hisob va video uchun eng so‘nggi yozuvni tanlang, `expiresAt` qiymatini asl `viewedAt` ustiga 24 soat qo‘shib hisoblang va mavjud yangiroq arxiv yozuvini saqlang. Egasi yoki sanasi tasdiqlanmagan yozuvlarni hisobotga kiriting. Sinovda hisoblar bo‘yicha sonlar va 24 soatlik chegarani solishtiring. Bu repoda bunday server manbasi aniqlanmadi. Import faqat alohida, tekshirilgan migratsiya orqali bajariladi.

### Email tasdiqlash

Email boshqa qurilmada tasdiqlanganda kutish sahifasi `POST /api/auth/registration-status` orqali holatni aniqlab, kirish sahifasiga o‘tadi. Avvalgi parol va bir martalik havola tasdiqlash uchun kerak. Sessiya login orqali ochiladi. `POST /api/auth/registration-resend` kutish sahifasidagi maxfiy identifikator orqali havolani yangilaydi. Identifikatorning faqat xeshi serverda saqlanadi va u 24 soatdan keyin yaroqsiz bo‘ladi. Email havolasi 30 daqiqa amal qiladi.

Autentifikatsiya xatlarida Brevo’ga `contactPixelTrackingConsent: false` yuboriladi. Brevo sozlamalarida per-contact consent’ni yoqing va haqiqiy test xatida tugmaning yakuniy manzilini tekshiring. Agar Brevo oraliq click URL qo‘shsa, autentifikatsiya xatlari uchun qayta yozishni o‘chirish imkoniyatini Brevo Support bilan tekshiring. [Brevo tracking sozlamalari](https://help.brevo.com/hc/en-us/articles/37114679474706-About-email-tracking-pixels-and-the-CNIL-recommendation-in-Brevo)

Brevo `429` qaytarsa, server provayder ko‘rsatgan muddatga yangi yuborish so‘rovlarini to‘xtatadi. Ro‘yxatdan o‘tish va takroriy tasdiqlashda frontendga `Retry-After` qaytariladi. Parol tiklash javobi hisob borligini oshkor qilmaslik uchun umumiy shaklda qoladi. `email_delivery_failed` logida oqim nomi, so‘rov ID’si va tasniflangan sabab chiqadi.

### Admin hisobini tekshirish va parolini tiklash

`ADMIN_PASSWORD` yangi admin yaratish uchun ishlatiladi. Mavjud adminning paroli restart orqali o‘zgarmaydi. `server` katalogida `npm run admin:check` orqali `ADMIN_EMAIL` uchun hisob holatini va mavjud hash sozlangan parolga mosligini maxfiy qiymatlarni ko‘rsatmasdan tekshiring. MongoDB’dagi odatiy hisob avtomatik admin qilinmaydi.

Email tiklash ishlasa, mavjud admin ham saytning parol tiklash oqimidan foydalanadi. Vakolatli operator CLI orqali almashtirishi kerak bo‘lsa, to‘g‘ri `MONGO_URI`, `MONGO_DB_NAME` va `ADMIN_EMAIL` ni operator muhitiga sozlang. `MONGO_DB_NAME` URI orqali tanlangan baza bilan aynan mos bo‘lishi shart. Yangi parolni argument yoki buyruq tarixiga yozmasdan, yopiq stdin orqali bering. Masalan, Bash’da:

```bash
read -rs admin_password
printf '%s' "$admin_password" | npm run admin:reset
unset admin_password
```

Bu buyruq faqat mavjud, faol va emaili tasdiqlangan admin parolini o‘zgartiradi. Oldingi sessiyalar va tiklash tokeni bekor qilinadi.

### Bir martalik foydalanuvchi reseti

`server/scripts/resetUsers.js` alohida operator buyrug‘i. U ilovaning `.env` faylini yuklamaydi va faqat `RESET_MONGO_URI` qiymatidan foydalanadi. Production bazasiga ulanishdan oldin egasidan ruxsat oling. Buyruq uchun ilova bazasigagina ruxsat berilgan operator hisobidan foydalaning. Dry-run uchun o‘qish huquqi yetadi.

1. `server` katalogida PowerShell orqali Atlas cluster hostini (URI’dagi port bo‘lsa, porti bilan) va ilova bazasining haqiqiy nomini kiriting. URI ichida ham shu baza nomi bo‘lsin. URI’ni buyruq argumentlariga yoki tarixiga yozmang.

   ```powershell
   $ResetHost = Read-Host 'MongoDB host'
   $ResetDb = Read-Host 'MongoDB baza nomi'
   $null = Read-Host 'URI’ni clipboard’ga nusxalang va Enter bosing'
   try {
       $env:RESET_MONGO_URI = ([string](Get-Clipboard -Raw)).Trim()
   } finally {
       Set-Clipboard -Value ' '
   }
   npm.cmd run users:reset -- --host $ResetHost --database $ResetDb
   Remove-Item Env:RESET_MONGO_URI
   ```

2. `reset_target` va `reset_preview` satrlarini tekshiring. `ordinary` faqat `role: "user"` hisoblari, `unverifiedOrdinary` ularning tasdiqlanmagan qismi. `unverified` barcha rollardagi tasdiqlanmagan hisoblar soni. `administrators` va `otherRoles` saqlanadi. `potentialOrphans` resetdan keyin egasini yo‘qotadigan AI suhbatlari, xotiralari, ish maydoni yozuvlari, obunalar, izohlar va layklar sonini ko‘rsatadi. `existingOrphans` hozirning o‘zida egasi yo‘q yozuvlar soni. `avatarReferences` saqlash joyida qolishi mumkin bo‘lgan yuklangan avatar havolalari soni. `otherCollections` qo‘shimcha tekshiriladigan kolleksiyalar, `uniqueDisplayNameIndexes` esa mavjud bazada topilgan bir maydonli noyob `name` indekslari. Indeks chiqsa, uni alohida ko‘rib chiqing.

3. Backup boshlanishidan oldin ilova va shu bazaga yozadigan boshqa jarayonlarni to‘xtating. Ushbu holatni reset yakunigacha saqlang. Butun ilova bazasini MongoDB Database Tools bilan zaxiralang. Maxfiy `uri` qiymatini shifrlangan, faqat operator o‘qiydigan disk/papkadagi YAML konfiguratsiyada saqlang. Shu papkada yangi arxiv yo‘lini tanlang. Arxivda parol xeshlari, foydalanuvchi ma’lumotlari va token xeshlari bor.

   ```powershell
   $DumpConfig = Read-Host 'Himoyalangan mongodump YAML fayli yo‘li'
   $Archive = Read-Host 'Yangi gzip arxivining to‘liq yo‘li'
   mongodump "--config=$DumpConfig" "--db=$ResetDb" --gzip "--archive=$Archive"
   if ($LASTEXITCODE -ne 0) { throw 'Backup muvaffaqiyatsiz' }
   $BackupHash = (Get-FileHash -LiteralPath $Archive -Algorithm SHA256).Hash
   ```

4. Zaxirani avval dry-run bilan tekshiring, keyin production’dan ajratilgan, bo‘sh MongoDB muhitiga sinov tariqasida tiklang. `$RestoreConfig` test muhitining URI’sini saqlagan **boshqa** himoyalangan YAML fayl. Tiklangan hisoblar va bog‘liq kolleksiyalar sonini dry-run hisoboti bilan solishtiring. Admin hisobi borligini ham tekshiring. Avatar fayllari MongoDB tashqarisida saqlanadi. Ularni saqlash kerak bo‘lsa, `AVATAR_UPLOAD_DIR` zaxirasini ham oling.

   ```powershell
   $RestoreConfig = Read-Host 'Ajratilgan test MongoDB uchun YAML fayli yo‘li'
   if ((Get-FileHash -LiteralPath $Archive -Algorithm SHA256).Hash -ne $BackupHash) { throw 'Arxiv nazorat summasi mos kelmadi' }
   $RestoreDb = 'novatube_restore_' + [guid]::NewGuid().ToString('N')
   $RestoreArgs = @("--config=$RestoreConfig", '--gzip', "--archive=$Archive", "--nsInclude=$ResetDb.*", "--nsFrom=$ResetDb.*", "--nsTo=$RestoreDb.*")
   mongorestore @RestoreArgs --dryRun
   if ($LASTEXITCODE -ne 0) { throw 'Arxiv tekshiruvi muvaffaqiyatsiz' }
   mongorestore @RestoreArgs --stopOnError
   if ($LASTEXITCODE -ne 0) { throw 'Sinov tariqasida tiklash muvaffaqiyatsiz' }
   ```

5. Yakuniy dry-run uchun server katalogida tasdiqlangan arxiv yo‘li va oldindan tasdiqlangan SHA-256 qiymatini ishlating. `$ToolsBin` portativ Database Tools’ning `bin` papkasi. Skript arxivdagi hisoblarni himoyalangan lokal MongoDB’ga (`127.0.0.1:27017`) vaqtinchalik tiklaydi va production’dagi hisoblar bilan solishtiradi. `RESET_MONGO_URI` qiymatini 1-qadamdagi clipboard usuli bilan kiriting.

   ```powershell
   $resetArgs = @('--host', $ResetHost, '--database', $ResetDb, '--backup', $Archive, '--sha256', $BackupHash, '--tools-bin', $ToolsBin)
   node.exe .\scripts\resetUsers.js @resetArgs
   ```

6. `reset_backup_verified` hodisasi chiqqach va egasi alohida rozilik bergach, yozuvlar to‘xtatilgan holda shu buyruqni `--execute` bilan qayta ishlating. Faqat ekranda ko‘rsatilgan `OCHIRISH <host>/<baza> 5` iborasi tasdiq bo‘ladi. Skript tranzaksiyada aynan backupdagi beshta `role: "user"` va `isEmailVerified: false` hisobini qayta tekshiradi. `reset_completed` hodisasida `ordinary: 0`, `administrators: 1` va `adminUnchanged: true` bo‘lishi kerak. Terminaldan `Remove-Item Env:RESET_MONGO_URI` bilan URI’ni olib tashlang.

### Render startup loglari

`server_start_failed` logida `stage`, `reason`, kerak bo‘lsa `variable` va MongoDB yoki tarmoq xatosining tanilgan `code` qiymati chiqadi. Startup MongoDB bilan aloqa, `users` kolleksiyasini o‘qish va indekslar initsializatsiyasi, ixtiyoriy admin seed hamda HTTP portini alohida tekshiradi. `mongodb_permission_denied` chiqsa, Atlas Database Access bo‘limida URI tanlagan ilova bazasi uchun database user’ga `readWrite` yoki teng maxsus ruxsatlar bering. `ADMIN_EMAIL` yoki `ADMIN_PASSWORD` dan bittasi yetishmasa, ixtiyoriy seed logda `optional_admin_seed_incomplete` deb ko‘rsatiladi.

### Tekshiruv buyruqlari

- Frontend, `cd client`  →  `npm run lint`, `npm run build`, `node --test`.
- Backend, `cd server`  →  `npm test`. Lokal MongoDB bilan integratsiya testini ham ishga tushirish uchun `NOVATUBE_TEST_LOCAL_DB=1` sozlang. Test faqat localhost’dagi o‘zi yaratgan vaqtinchalik bazadan foydalanadi.
- Birinchi ishlab chiqarish relizi oldidan staging’da Netlify–Render sessiyasi, Google OAuth, email tasdiqlash, parol tiklash, real video va AI javobini tekshiring.
