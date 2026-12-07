require("dotenv").config({ quiet: true });

const nodemailer = require("nodemailer");

const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
const port = Number(process.env.SMTP_PORT || 587);
const secure = String(process.env.SMTP_SECURE || "").toLowerCase() === "true";

if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !Number.isInteger(port) || port < 1 || port > 65535) {
  console.error("SMTP sozlamalari to'liq emas: SMTP_HOST, SMTP_PORT, SMTP_USER va SMTP_PASS ni tekshiring.");
  process.exit(1);
}

const transport = nodemailer.createTransport({
  host: SMTP_HOST,
  port,
  secure,
  auth: { user: SMTP_USER, pass: SMTP_PASS },
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000
});

transport.verify()
  .then(() => {
    console.log("SMTP ulanishi va autentifikatsiya muvaffaqiyatli.");
    return transport.close();
  })
  .catch(async (error) => {
    const responseCode = Number(error.responseCode);
    if (responseCode === 535 || /authentication failed|invalid login/i.test(String(error.message))) {
      console.error("SMTP login yoki parol Brevo tomonidan rad etildi (535). Yangi SMTP key va to'g'ri SMTP login kiriting.");
    } else if (responseCode === 525 || /unauthorized ip address/i.test(String(error.message))) {
      console.error("Brevo server IP manziliga ruxsat bermadi (525). Brevo ruxsat etilgan IP sozlamasini tekshiring.");
    } else if (error.code === "ETIMEDOUT" || error.code === "ECONNECTION" || error.code === "ESOCKET") {
      console.error(`SMTP serveriga ulanish amalga oshmadi (${error.code}). Host, port, secure va tarmoqni tekshiring.`);
    } else {
      console.error(`SMTP tekshiruvi muvaffaqiyatsiz (${error.code || responseCode || "noma'lum xato"}). Server logidagi SMTP sozlamalarini tekshiring.`);
    }
    await transport.close();
    process.exitCode = 1;
  });
