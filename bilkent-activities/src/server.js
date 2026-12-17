// Optional .env (RESEND_API_KEY, MAIL_FROM, SITE_URL, SESSION_SECRET, PORT)
try { process.loadEnvFile(); } catch {}
import { buildApp } from "./app.js";
import { startReminderWorker } from "./reminders.js";

const app = buildApp();
startReminderWorker(app.locals.db);
const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Bilkent Activities: http://localhost:${port}`));
