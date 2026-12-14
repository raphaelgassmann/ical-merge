// Fasst mehrere iCal-Feeds zu einem zusammen.
// ENV: FEED_URLS (kommagetrennt), TOKEN (geheimer Zugriffsschluessel),
//      MODE ("full" = alle Details, "busy" = nur "Besetzt"), CAL_NAME (optional)

const unfold = (t) => t.replace(/\r?\n[ \t]/g, "");
const lines = (t) => unfold(t).split(/\r?\n/);

function blocks(text, type) {
  const out = [];
  let cur = null;
  for (const l of lines(text)) {
    if (l === `BEGIN:${type}`) cur = [l];
    else if (cur) {
      cur.push(l);
      if (l === `END:${type}`) { out.push(cur); cur = null; }
    }
  }
  return out;
}

const DROP_BUSY = /^(DESCRIPTION|LOCATION|ATTENDEE|ORGANIZER|URL|ATTACH|CONTACT|COMMENT|CATEGORIES|X-ALT-DESC|X-APPLE-STRUCTURED-LOCATION|CONFERENCE|GEO)[;:]/;

function anonymize(ev) {
  let inAlarm = false;
  return ev.filter((l) => {
    if (l === "BEGIN:VALARM") inAlarm = true;
    const keep = !inAlarm && !DROP_BUSY.test(l);
    if (l === "END:VALARM") inAlarm = false;
    return keep;
  }).map((l) => (/^SUMMARY[;:]/.test(l) ? "SUMMARY:Besetzt" : l));
}

function fold(l) {
  const chars = [...l];
  if (chars.length <= 70) return l;
  const parts = [];
  for (let i = 0; i < chars.length; i += 70) parts.push(chars.slice(i, i + 70).join(""));
  return parts.join("\r\n ");
}

module.exports = async (req, res) => {
  const token = process.env.TOKEN;
  const given = (req.query && req.query.token) || "";
  if (!token || given !== token) { res.statusCode = 404; return res.end("Not found"); }

  const urls = (process.env.FEED_URLS || "").split(/[,\n]/).map((u) => u.trim()).filter(Boolean)
    .map((u) => u.replace(/^webcal:\/\//i, "https://"));
  const busy = (process.env.MODE || "full").toLowerCase() === "busy";

  const results = await Promise.allSettled(urls.map(async (u) => {
    const r = await fetch(u, { headers: { "User-Agent": "ical-merge/1.0" } });
    if (!r.ok) throw new Error(`${r.status}`);
    return r.text();
  }));

  const tz = new Map();
  const events = [];
  results.forEach((r, i) => {
    if (r.status !== "fulfilled") { console.error("Feed failed", i, r.reason); return; }
    for (const b of blocks(r.value, "VTIMEZONE")) {
      const id = (b.find((l) => l.startsWith("TZID")) || "").split(":").slice(1).join(":");
      if (id && !tz.has(id)) tz.set(id, b);
    }
    for (const e of blocks(r.value, "VEVENT")) events.push(busy ? anonymize(e) : e);
  });

  if (results.every((r) => r.status !== "fulfilled")) { res.statusCode = 502; return res.end("All feeds failed"); }

  const out = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ical-merge//DE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${process.env.CAL_NAME || "Kalender"}`, "X-WR-TIMEZONE:Europe/Zurich",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H",
    ...[...tz.values()].flat(), ...events.flat(), "END:VCALENDAR",
  ].map(fold).join("\r\n") + "\r\n";

  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=3600");
  res.end(out);
};
