# gh-pr-compass

Chrome-Erweiterung für die Pull-Request-Liste eines GitHub-Repositorys
(`github.com/<owner>/<repo>/pulls`).

- **Filter-Sheet**: Ein Button am rechten Rand öffnet ein Side Sheet, das alle
  Filter der GitHub-Suche als Formular anbietet: Status, Draft, Personen,
  Reviews, Checks, Labels, Milestone, Branches, Zeiträume, Freitext und
  Sortierung. „Filtern“ trägt die Suchanfrage in GitHubs eigenes Suchfeld ein
  und startet die Suche, damit Seite, URL und Sheet übereinstimmen. Sucht man
  direkt in GitHub, übernimmt das Sheet die neue Anfrage.
- **Gespeicherte Filter**: Den aktuellen Filter unter einem Namen speichern,
  entweder nur für das Repository oder für alle. Ein Klick wendet ihn an.
  Filter lassen sich umbenennen und löschen und werden über das Chrome-Profil
  synchronisiert.
- **Diff-Größe pro PR**: Jede Zeile der Liste zeigt eine Größenstufe
  (XS < 10, S < 100, M < 500, L < 1000 Zeilen, sonst XL), die Anzahl
  geänderter Dateien sowie hinzugefügte und entfernte Zeilen.

## Installieren

1. `chrome://extensions` öffnen und oben rechts den **Entwicklermodus** einschalten.
2. **Entpackte Erweiterung laden** und diesen Ordner auswählen.
3. Auf das Erweiterungs-Icon klicken (öffnet die Einstellungen) und einen
   GitHub-Token hinterlegen, siehe unten.

Nach Änderungen am Code: auf der Karte der Erweiterung „Neu laden“ klicken und
die GitHub-Seite neu laden.

## GitHub-Token

GitHub liefert die Diff-Größe nicht in der Liste mit. Die Erweiterung holt sie
mit einer GraphQL-Anfrage pro Seite über die API. Ohne Token klappt das nur für
öffentliche Repositories und höchstens 60 Anfragen pro Stunde.

Es reicht **ein** Token, eine der beiden Varianten:

- **Fine-grained Token** (empfohlen): Resource owner = Organisation,
  Repositories auswählen, Berechtigung *Pull requests: Read-only*. Je nach
  Einstellung der Organisation muss ein Admin ihn noch genehmigen.
- **oder** ein **Classic Token** mit Scope `repo`. Bei SAML-SSO danach in der
  Token-Liste über „Configure SSO“ für die Organisation freigeben.

Der Token liegt nur in `chrome.storage.local` und wird nur an
`api.github.com` gesendet.

## Aufbau

| Datei | Aufgabe |
| --- | --- |
| `manifest.json` | Manifest V3 |
| `src/query.js` | Suchanfrage ↔ Formular. Was das Formular nicht abbildet, bleibt unter „Weitere Qualifier“ erhalten. |
| `src/content.js` | Button, Side Sheet, gespeicherte Filter, Diff-Spalte |
| `src/sheet-styles.js` | Styles des Sheets (Shadow DOM, nutzt GitHubs Primer-Variablen für Hell- und Dunkelmodus) |
| `src/content.css` | Styles der Diff-Spalte |
| `src/background.js` | GitHub-API: Diff-Statistik, Vorschläge für Labels, Milestones und Personen, Token-Prüfung |
| `options/` | Token und Export/Import der gespeicherten Filter |

GitHub ändert sein DOM ab und zu. Die Erweiterung hängt an
`#repo-pulls-dashboard-filter-input` (Suchfeld), am Lupen-Button daneben und an
`a[data-testid="listitem-title-link"]` (Zeilen). Findet sie das Suchfeld nicht,
lädt sie stattdessen die URL mit `?q=…`.
