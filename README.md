# ical-merge

Vercel-Funktion, die mehrere iCal-Feeds zu einem einzigen abonnierbaren `.ics`-Feed zusammenführt.
Keine Abhängigkeiten, Node 22, natives `fetch`.

## Umgebungsvariablen (in Vercel setzen)

| Variable    | Beschreibung |
|-------------|--------------|
| `FEED_URLS` | Quell-Feeds, kommagetrennt. `webcal://` ist erlaubt. |
| `TOKEN`     | Zufälliger, geheimer Zugriffsschlüssel. |
| `MODE`      | `full` (alle Details, Default) oder `busy` (nur „Besetzt“, ohne Ort/Beschreibung/Teilnehmer/Alarme). |
| `CAL_NAME`  | Optional: Anzeigename des Kalenders. |

## Abo-Link

```
https://<projekt>.vercel.app/k/<TOKEN>.ics
```

## Hinweis

Wer den Link hat, sieht den Kalender. Bei einem Leak `TOKEN` ändern und neu deployen.

## Feeds, die Vercel nicht abrufen kann (TBZ, PHZH)

Manche Server blockieren Anfragen aus Rechenzentren. Diese Feeds holt `scripts/school-feed.js`
lokal auf dem Mac ab, führt sie mit `api/calendar.js` zusammen und lädt das Ergebnis in Vercel Blob.
Die Blob-URL steht dann in `FEED_URLS` neben den übrigen Feeds.

- Geheimnisse liegen im macOS-Schlüsselbund: `ical-merge SCHOOL_FEEDS` (URLs, kommagetrennt),
  `ical-merge BLOB_TOKEN` (Blob Read-Write-Token), `ical-merge BLOB_PATH` (zufälliger Dateiname).
- Scheitert ein Feed, wird nichts hochgeladen (der letzte gute Stand bleibt).
- Stündlicher Job: `sh scripts/install-launchd.sh` (nach Änderungen erneut ausführen),
  entfernen mit `sh scripts/install-launchd.sh --uninstall`. Log: `~/Library/Logs/ical-merge.log`.
- Blob-URL in die Zwischenablage: `node scripts/school-feed.js --print-url`.
