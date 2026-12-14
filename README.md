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
