// Holt Feeds, die Vercel nicht abrufen kann (z. B. TBZ, PHZH), lokal ab,
// fuehrt sie mit api/calendar.js zusammen und laedt das Ergebnis in Vercel Blob.
// Die Blob-URL steht dann in FEED_URLS neben den uebrigen Feeds.
//
// Geheimnisse kommen aus dem macOS-Schluesselbund (nie aus Dateien):
//   "ical-merge SCHOOL_FEEDS"  Feed-URLs, kommagetrennt
//   "ical-merge BLOB_TOKEN"    Vercel Blob Read-Write-Token
//   "ical-merge BLOB_PATH"     zufaelliger Dateiname im Blob-Store
//
// Aufruf: node scripts/school-feed.js            -> abrufen und hochladen
//         node scripts/school-feed.js --print-url -> Blob-URL in die Zwischenablage

const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const handler = require("../api/calendar.js");

const NPX = process.env.NPX || "/usr/local/bin/npx";
const VERCEL = "vercel@69.1.0";

const secret = (name) =>
  execFileSync("/usr/bin/security", ["find-generic-password", "-s", `ical-merge ${name}`, "-w"], { encoding: "utf8" }).trim();

const log = (...a) => console.log(new Date().toISOString(), ...a);

async function build() {
  const failures = [];
  const origError = console.error;
  console.error = (msg, i, reason) => failures.push(`Feed ${i}: ${reason && (reason.cause?.code || reason.message || reason)}`);

  const env = { TOKEN: process.env.TOKEN, FEED_URLS: process.env.FEED_URLS, MODE: process.env.MODE, CAL_NAME: process.env.CAL_NAME };
  const token = Math.random().toString(36).slice(2);
  Object.assign(process.env, { TOKEN: token, FEED_URLS: secret("SCHOOL_FEEDS"), MODE: "full", CAL_NAME: "Schule" });

  let body = "", status = 0;
  const res = { statusCode: 200, setHeader() {}, end(b) { body = b || ""; status = this.statusCode; } };
  try {
    await handler({ query: { token } }, res);
  } finally {
    console.error = origError;
    for (const [k, v] of Object.entries(env)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }

  const events = (body.match(/^BEGIN:VEVENT$/gm) || []).length;
  if (status !== 200 || failures.length || events === 0) {
    throw new Error(`Nicht hochgeladen: HTTP ${status}, ${events} Termine, ${failures.join("; ") || "keine Feed-Fehler"}`);
  }
  return { body, events };
}

function upload(body) {
  const file = path.join(os.tmpdir(), `ical-merge-${process.pid}.ics`);
  fs.writeFileSync(file, body, { mode: 0o600 });
  try {
    const r = spawnSync(NPX, ["-y", VERCEL, "blob", "put", file,
      "--access", "public", "--pathname", secret("BLOB_PATH"), "--force",
      "--content-type", "text/calendar; charset=utf-8", "--cache-control-max-age", "60", "--no-multipart"],
      { encoding: "utf8", env: { ...process.env, BLOB_READ_WRITE_TOKEN: secret("BLOB_TOKEN") } });
    const out = `${r.stdout || ""}\n${r.stderr || ""}`;
    const url = (out.match(/https:\/\/\S+\.blob\.vercel-storage\.com\/\S+/) || [])[0];
    if (r.status !== 0 || !url) throw new Error(`Upload fehlgeschlagen (exit ${r.status})`);
    return url;
  } finally {
    fs.rmSync(file, { force: true });
  }
}

(async () => {
  try {
    const { body, events } = await build();
    const url = upload(body);
    if (process.argv.includes("--print-url")) {
      execFileSync("/usr/bin/pbcopy", { input: url });
      log(`Hochgeladen: ${events} Termine. Blob-URL liegt in der Zwischenablage.`);
    } else {
      log(`Hochgeladen: ${events} Termine.`);
    }
  } catch (e) {
    log("FEHLER", e.message.replace(/https?:\/\/\S+/g, "<url>"));
    process.exit(1);
  }
})();
