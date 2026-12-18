# ical-merge

Eine kleine Vercel-Funktion, die mehrere iCal-Feeds (z. B. Stundenpläne, Google Kalender)
zu **einem einzigen abonnierbaren `.ics`-Feed** zusammenführt. Wer den Abo-Link hat, sieht alle
Termine in einem Kalender – in Apple Kalender, Google Kalender, Outlook usw.

- Keine Abhängigkeiten, kein `npm install`, Node 22 mit nativem `fetch`
- Alle Feed-URLs und der Zugriffsschlüssel liegen **nur** in Vercel-Umgebungsvariablen, nie im Repo
- Optionaler Datenschutz-Modus: nur „Besetzt“ statt Details

---

## So funktioniert es

```mermaid
flowchart LR
    subgraph Quellen["Quell-Feeds (FEED_URLS)"]
        A["Stundenplan A<br/>.ics"]
        B["Stundenplan B<br/>.ics"]
        C["Google Kalender<br/>Privatadresse .ics"]
        D["weitere Feeds<br/>.ics / webcal://"]
    end

    subgraph Vercel["Vercel (Region fra1)"]
        R["Rewrite<br/>/k/TOKEN.ics"]
        F["api/calendar.js"]
        CDN[("CDN-Cache<br/>15 min")]
    end

    U["Kalender-App<br/>Apple / Google / Outlook"]

    U -- "abonniert Link" --> CDN
    CDN -- "Cache leer/abgelaufen" --> R
    R --> F
    F -- "parallel abrufen" --> A & B & C & D
    F -- "zusammengeführter Feed" --> CDN
    CDN -- ".ics" --> U
```

### Ablauf einer Anfrage

1. Die Kalender-App ruft `https://<projekt>.vercel.app/k/<TOKEN>.ics` ab. Ein Rewrite in
   `vercel.json` leitet das an `api/calendar.js` weiter.
2. Stimmt der Token nicht, antwortet die Funktion mit **404** (es wird nicht verraten, dass es den Feed gibt).
3. Alle URLs aus `FEED_URLS` werden **parallel** geladen. `webcal://` wird zu `https://`.
4. Aus jedem Feed werden die `VEVENT`-Blöcke übernommen, `VTIMEZONE`-Blöcke nur einmal pro Zeitzone.
5. Bei `MODE=busy` werden Titel durch „Besetzt“ ersetzt und Ort, Beschreibung, Teilnehmer,
   Links, Alarme usw. entfernt.
6. Fällt ein einzelner Feed aus, wird er übersprungen und der Rest trotzdem geliefert. Nur wenn
   **alle** ausfallen, kommt **502**.
7. Das Ergebnis wird 15 Minuten im Vercel-CDN gecacht (`s-maxage=900`), danach bis zu 1 Stunde
   „stale“ ausgeliefert, während im Hintergrund neu geladen wird. Kalender-Apps fragen
   typischerweise stündlich nach (`REFRESH-INTERVAL: PT1H`).

---

## Dateien

| Datei | Zweck |
|---|---|
| `api/calendar.js` | Die Funktion: Feeds laden, zusammenführen, optional anonymisieren |
| `vercel.json` | Region `fra1` (Frankfurt) und Rewrite `/k/:token.ics` → `/api/calendar?token=:token` |
| `package.json` | Node 22, keine Abhängigkeiten |
| `.gitignore` | `.env*`, `.vercel`, `*.ics` u. a. – damit keine Geheimnisse ins Repo gelangen |

---

## Umgebungsvariablen (in Vercel setzen)

| Variable | Pflicht | Beschreibung |
|---|---|---|
| `FEED_URLS` | ja | Quell-Feeds, kommagetrennt **oder** eine URL pro Zeile. `webcal://` ist erlaubt. |
| `TOKEN` | ja | Zufälliger, geheimer Zugriffsschlüssel, z. B. `openssl rand -hex 24` |
| `MODE` | nein | `full` (Default, alle Details) oder `busy` (nur „Besetzt“) |
| `CAL_NAME` | nein | Anzeigename des Kalenders (Default „Kalender“) |

> **Achtung:** Werden die Variablen als **Secret** gespeichert, kann man sie später weder im
> Dashboard noch per CLI auslesen. Den `TOKEN` deshalb vor dem Speichern sicher ablegen
> (z. B. Passwortmanager oder macOS-Schlüsselbund). Beim Ändern von `FEED_URLS` immer **alle**
> URLs neu eintragen – der alte Wert ist nicht sichtbar.

---

## Einrichtung

1. **Repo** privat auf GitHub halten.
2. **Vercel** → *Add New Project* → Repo importieren, Framework **Other**.
3. **Umgebungsvariablen** unter *Settings → Environment Variables* setzen (Environment: Production).
4. **Deployen.** Achtung: Änderungen an Umgebungsvariablen wirken erst nach einem neuen Deploy.
5. **Testen:** `https://<projekt>.vercel.app/k/<TOKEN>.ics` im Browser öffnen – es sollte eine
   `.ics`-Datei kommen. Mit falschem Token muss **404** kommen.
6. **Abonnieren:**
   - Apple Kalender: *Ablage → Neues Kalenderabonnement…* → Link einfügen
   - Google Kalender: *Weitere Kalender → Per URL* → Link einfügen
   - Outlook: *Kalender hinzufügen → Aus dem Internet abonnieren*

### Feeds finden

| Quelle | Welche URL? |
|---|---|
| Google Kalender | *Einstellungen → [Kalender] → Kalender integrieren →* **„Privatadresse im iCal-Format“** (nicht die öffentliche Adresse, nicht den Einbettungs- oder `cid=`-Link) |
| Stundenplan-/Schulportale | meist „Kalender exportieren“ / „iCal-Abo“ / „ICS-Link“ |
| Andere Dienste | Link muss eine Datei mit `BEGIN:VCALENDAR` liefern (im Browser öffnen und prüfen) |

### Einen Feed hinzufügen oder entfernen

1. In Vercel `FEED_URLS` bearbeiten und **die komplette Liste** neu einfügen (alter Wert ist bei Secrets nicht sichtbar).
2. Speichern → **Redeploy** bestätigen.
3. Link testen.

---

## Sicherheit

- **Wer den Abo-Link hat, sieht den Kalender.** Den Link nur gezielt weitergeben.
- **Bei einem Leak:** `TOKEN` in Vercel ändern und neu deployen – der alte Link liefert dann 404.
  Den neuen Link an alle berechtigten Personen verteilen.
- **Feed-URLs sind selbst Zugangsdaten** (sie enthalten oft Schlüssel oder Benutzernamen).
  Nie ins Repo, in Chats oder Tickets kopieren. Falls doch passiert: beim jeweiligen Dienst
  neu erzeugen (Google: *Privatadresse → Zurücksetzen*) und in `FEED_URLS` ersetzen.
- `MODE=busy` verwenden, wenn die Empfängerin / der Empfänger nur sehen soll, **wann** du belegt bist.

---

## Fehlersuche

| Symptom | Ursache / Lösung |
|---|---|
| **404** | Token im Link stimmt nicht, oder `TOKEN` ist nicht gesetzt bzw. noch nicht deployt. |
| **502 All feeds failed** | Kein einziger Feed war erreichbar – URLs prüfen (im Browser öffnen). |
| Termine einer Quelle fehlen | Feed-URL im Browser testen. Liefert sie HTML statt `BEGIN:VCALENDAR`, ist es die falsche URL (z. B. Google-Einbettungslink). |
| Neue Variable wirkt nicht | Nach jeder Änderung neu deployen. |
| Änderungen kommen verzögert | CDN-Cache (bis 15 min) plus Abrufintervall der Kalender-App (Apple/Google: bis mehrere Stunden). |
| Feed leer, obwohl gültig | Manche Quellen enthalten schlicht (noch) keine Termine – sie erscheinen automatisch, sobald welche eingetragen werden. |

> **Tipp zum Prüfen:** Einige Dienste (z. B. Stundenplan-Exporte) vergeben bei **jedem Abruf neue
> `UID`s**. Wer kontrollieren will, ob die Termine einer Quelle im zusammengeführten Feed stecken,
> sollte daher über **Datum + Titel** (`DTSTART` + `SUMMARY`) vergleichen, nicht über die `UID`.
