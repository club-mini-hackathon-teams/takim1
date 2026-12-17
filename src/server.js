import { buildApp } from "./app.js";
import { startReminderWorker } from "./reminders.js";

const app = buildApp();
startReminderWorker(app.locals.db);
const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Bilkent Activities: http://localhost:${port}`));
