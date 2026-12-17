const dbUrl = process.env.FIREBASE_DB_URL.replace(/\/+$/, "");
const secretKey = process.env.FIREBASE_SECRET_KEY;
const topic = process.env.NTFY_TOPIC;

const res = await fetch(`${dbUrl}/plans/${encodeURIComponent(secretKey)}.json`);
const state = await res.json();
if (!state || !Array.isArray(state.planEntries)) {
  throw new Error("No plan data found in Firebase yet. Check off a day in the app first.");
}

const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Chicago",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
}).formatToParts(new Date());

const todayUTC = Date.UTC(
  Number(parts.find(p => p.type === "year").value),
  Number(parts.find(p => p.type === "month").value) - 1,
  Number(parts.find(p => p.type === "day").value)
);

const [sy, sm, sd] = (state.config?.startDate || "2026-12-01").split("-").map(Number);
const startUTC = Date.UTC(sy, sm - 1, sd);
const elapsedDays = Math.floor((todayUTC - startUTC) / 86400000);
const expectedDays = Math.max(0, Math.min(state.planEntries.length, elapsedDays + 1));

const doneSet = new Set(state.completedDays || []);
const doneCount = doneSet.size;
const delta = doneCount - expectedDays;

let paceMsg = "Right on pace";
if (elapsedDays < 0) {
  paceMsg = `Starts ${state.config.startDate}`;
} else if (delta > 0) {
  paceMsg = `${delta} ${delta === 1 ? "day" : "days"} ahead`;
} else if (delta < 0) {
  const behind = Math.abs(delta);
  paceMsg = `${behind} ${behind === 1 ? "day" : "days"} behind`;
}

const nextItem = state.planEntries.find(item => !doneSet.has(item.dayNumber));
const title = nextItem ? `Day ${nextItem.dayNumber}: ${nextItem.passage}` : "All readings complete!";
const body = `${paceMsg} (${doneCount}/${state.planEntries.length} done)`;
const safeTitle = title.replace(/[\u2013\u2014]/g, "-").replace(/[^\x20-\x7E]/g, "").trim();

const pushRes = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
  method: "POST",
  headers: {
    "Title": safeTitle || "Daily Bread",
    "Tags": "leaf,droplet"
  },
  body: `${title}\n${body}`
});

if (!pushRes.ok) {
  throw new Error(`ntfy publish failed: HTTP ${pushRes.status}`);
}
