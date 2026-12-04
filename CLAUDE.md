# Stirwise – Rezeptverwaltung mit freihändigem Kochmodus

Private Web-App (PWA) für einen einzigen Nutzer. Sie verwaltet Kochrezepte und führt am Android-Tablet per Sprache durchs Kochen: Schritte vorlesen, per Sprachbefehl weiterschalten, Timer im Hintergrund, Nachfragen über die Claude API.

**Name und Marke:** Die App heißt Stirwise (Claims: „Cook smart. Eat happy.“ und „Your kitchen buddy.“, Markenfarbe #F2A93B). Logo, Favicons und App-Icons stammen aus dem Brand-Kit und liegen in `public/favicons/`, `public/app-icons/` und als Komponente `src/views/Logo.svelte`. Bewusst beim alten Namen bleiben: der Drive-Ordner `Kochbuch/` (dort liegen die Rezepte), die Namen des lokalen Speichers (IndexedDB `kochbuch`, `kochbuch.*` im localStorage, Cache `kochbuch-models-v1`), damit Rezepte, Schlüssel und Anmeldungen auf den Geräten erhalten bleiben, und das Aktivierungswort „Hey Koch“, weil das deutsche Sprachmodell „Stirwise“ nicht erkennt.

Das vollständige Konzept steht in `docs/konzept.md`. Bei Unklarheiten zuerst dort nachsehen. Weicht die Umsetzung bewusst davon ab, das Konzept im selben Zug anpassen.

## Grundprinzipien

- **Kein eigener Server, keine laufenden Kosten.** Die App ist rein statisch und wird über GitHub Pages ausgeliefert. Nichts einbauen, das ein Backend, eine Datenbank oder einen kostenpflichtigen Dienst braucht. Einzige Ausnahme: Aufrufe der Claude API bei Bedarf.
- **Offline-first.** Kochmodus, Timer, Vorlesen und feste Sprachbefehle müssen ohne Internet funktionieren. Nur Synchronisation mit Google Drive und Nachfragen an das Sprachmodell dürfen Netz brauchen.
- **Einzelnutzer.** Keine Benutzerverwaltung, keine Rollen, kein Teilen.
- **Deutsch.** Oberfläche, Sprachausgabe, Sprachbefehle und Fehlermeldungen auf Deutsch. Code, Bezeichner und Commit-Messages auf Englisch.

## Technik

| Bereich        | Wahl                                                                                           |
| -------------- | ---------------------------------------------------------------------------------------------- |
| Sprache, Build | TypeScript (strict), Vite                                                                      |
| UI             | Svelte                                                                                         |
| Offline        | Service Worker (App-Dateien), IndexedDB (Rezepte, Einstellungen)                               |
| Rezeptablage   | Google Drive, Ordner `Kochbuch/`, Zugriff über Google Identity Services + Drive API im Browser |
| Spracheingabe  | Aktivierungswort „Hey Koch“ und feste Befehle lokal mit Vosk (`vosk-browser`, deutsches Modell); Web Speech API (`de-DE`) nur im Prototyp, für freie Nachfragen offen (Phase 4) |
| Sprachausgabe  | Web Speech API `speechSynthesis`, deutsche Stimme                                              |
| Nachfragen     | Claude API, direkter Aufruf aus dem Browser                                                    |
| Musik leiser   | optional: Spotify Web API (PKCE im Browser), regelt nur die Lautstärke des Spotify-Geräts       |
| Hosting        | GitHub Pages, Deployment per GitHub Action bei Push auf `main`                                 |

Neue Abhängigkeiten nur mit gutem Grund hinzufügen. Die App soll klein bleiben und auf dem Tablet schnell starten.

## Befehle

```
npm install       # Abhängigkeiten installieren
npm run dev       # Dev-Server
npm run build     # Produktions-Build nach dist/
npm run test      # Tests (Vitest)
npm run check     # Typprüfung (svelte-check)
```

Vor jedem Commit müssen `npm run check` und `npm run test` grün sein.

## Datenformat: Cooklang mit eigenen Erweiterungen

Jedes Rezept ist eine `.cook`-Datei in `Kochbuch/rezepte/`. Bilder liegen in `Kochbuch/bilder/`, eins pro Rezept, zugeordnet über den Namen (`Gulasch.jpg` zu `Gulasch.cook`). Der Parser wird selbst geschrieben (oder eine Bibliothek erweitert), weil wir Erweiterungen brauchen, die Standard-Cooklang nicht kennt. Das Format ist noch nicht endgültig: Ergeben sich in Phase 3 neue Anforderungen, Regeln hier und in `docs/konzept.md` anpassen, solange noch keine Bestandsrezepte migriert sind. Der Parser ist der wichtigste testbare Kern: jede Regel unten bekommt Unit-Tests, `docs/beispiele/Rindergulasch.cook` dient als Referenzrezept.

| Regel                       | Schreibweise                                                         | Verhalten der App                                                          |
| --------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Metadaten                   | `---` Kopfbereich mit `title`, `tags`, `servings`, optional `source` | Titel, Filter, Portionen                                                   |
| Schritt                     | durch Leerzeile getrennter Absatz                                    | ein Bildschirm im Kochmodus                                                |
| Schritt-Titel               | `= Schmoren` vor dem Schritt                                         | groß angezeigt und vorgelesen                                              |
| Zutat                       | `@Mehl{250%g}`, mehrteilig `@schwarzer Pfeffer{}`                    | Zutatenliste und Zutaten pro Schritt                                       |
| Zutat ohne Menge            | `@Salz{}`                                                            | ohne Menge gelistet                                                        |
| Zutat mit Zusatz            | `@Paprikapulver{1%EL}(edelsüß, gehäuft)`                             | Zusatz hinter der Zutat                                                    |
| Optionale Zutat             | `@Zucker{1/2%TL}(optional)`                                          | in der Liste abgesetzt                                                     |
| Gerät                       | `#Schmortopf{}`                                                      | wird angezeigt, nicht in der Zutatenliste                                  |
| Timer                       | `~Schmoren{45%Minuten}`                                              | Timer wird beim Vorlesen angeboten                                         |
| Mengenbereich (Erweiterung) | `@Schalotten{300-350%g}`                                             | „300–350 g“, beide Grenzen umrechnen                                       |
| Zeitbereich (Erweiterung)   | `~Schmoren{2-2.5%Stunden}`                                           | Ansage nennt Bereich, Timer läuft bis zur Untergrenze, dann „bitte prüfen“ |
| Portionen als Bereich       | `servings: 2-3`                                                      | Umrechnung bezieht sich auf die Untergrenze                                |
| Allgemeiner Tipp            | `> …` vor dem ersten Schritt                                         | vor Kochstart angezeigt, auf Wunsch vorgelesen                             |
| Tipp zu einem Schritt       | `> …` nach dem Schritt                                               | unter genau diesem Schritt                                                 |

Weitere Regeln: Dezimalzahlen in der Datei mit Punkt (`2.5`), in der Anzeige und Sprachausgabe mit Komma. Brüche (`1/2`) werden unterstützt. Einheiten werden für die Sprachausgabe ausgeschrieben („EL“ → „Esslöffel“). Eine Zutat, die zweimal vorkommt, steht beim zweiten Mal ohne `@`.

## Verbindliche Umsetzungsregeln

- **Timer:** Endzeitpunkt speichern, nicht herunterzählen. Restzeit immer aus `Endzeit − jetzt` berechnen, damit Timer auch überleben, wenn Android die Seite drosselt oder der Bildschirm ausgeht. Laufende Timer in IndexedDB sichern und nach einem Neuladen wiederherstellen. Mehrere Timer parallel, jeder mit Namen und Verweis auf seinen Schritt. Timer blockieren nie das Weiterschalten.
- **Sprache:** Während die App spricht, ist die Spracherkennung pausiert, damit sie sich nicht selbst hört. Feste Befehle werden lokal erkannt (tolerant gegenüber Synonymen, Füllwörtern, Zahlwörtern). Nur was kein Befehl ist, geht an die Claude API.
- **Claude API:** Den API-Key gibt der Nutzer in den Einstellungen ein. Er wird nur lokal (IndexedDB/localStorage) gespeichert. Nie im Code, in Tests, in Drive oder in Logs. Modellname in den Einstellungen konfigurierbar. Aufruf mit dem offiziellen SDK (`@anthropic-ai/sdk`), nur bei Bedarf nachgeladen. Rezept-Import: Formatregeln und Referenzrezept als System-Prompt, Ergebnis immer durch den Parser prüfen. Nachfragen beim Kochen (Phase 4): Kontext pro Anfrage: aktuelles Rezept + aktueller Schritt. Antworten kurz (1–3 Sätze), zum Vorlesen formuliert. Ohne Netz oder Key: freundliche Ansage, alles andere läuft weiter.
- **Bildschirm:** Im Kochmodus Wake Lock API nutzen, beim Verlassen freigeben.
- **Drive:** Drive ist die Quelle der Wahrheit, IndexedDB der Cache. Beim Start im Hintergrund synchronisieren, Kochen nie davon abhängig machen. Keine Client-Secrets einchecken; die OAuth-Client-ID ist öffentlich und darf in die Konfiguration.
- **Kochmodus-UI:** Lesbar aus ca. 1,5 m Abstand, große Schrift, hoher Kontrast, große Tippflächen. Wischen als Ersatz für Sprachbefehle.

## Testen auf dem Tablet

Mikrofonzugriff braucht HTTPS oder `localhost`. Für die Entwicklung: Tablet per USB verbinden, in Chrome am PC `chrome://inspect` öffnen, Port-Weiterleitung für den Vite-Port einrichten. Dann auf dem Tablet `http://localhost:<port>` öffnen. Die Konsole des Tablets ist am PC sichtbar.

Sprachfunktionen lassen sich nicht sinnvoll automatisiert testen. Logik dahinter (Befehlserkennung aus Text, Timer-Berechnung, Parser) so kapseln, dass sie ohne Browser-APIs mit Unit-Tests prüfbar ist.

## Projektphasen

1. **Prototyp – Risiken klären** (abgeschlossen 03.12.2026: Architektur trägt)
   Leere PWA auf GitHub Pages, Drive-Anmeldung, eine Datei lesen, Aktivierungswort + „Weiter“, ein Timer bei ausgeschaltetem Bildschirm. Ergebnis: Entscheidung, ob die Architektur trägt. Ergebnisse in `docs/konzept.md` unter „Risiken und offene Punkte“ festhalten.
2. **Rezept-Import per KI (statt einmaliger Migration)** (in Arbeit seit 04.12.2026)
   In der App ein Rezept als Freitext einfügen, Claude wandelt es in `.cook` um, die App prüft das Ergebnis mit dem eigenen Parser, ich korrigiere in der Vorschau und speichere in Drive. Die Bestandsrezepte (Word, Google Notizen) laufen alle durch diesen Import; an ihnen wird er gehärtet.
3. **Kochmodus (Kern)** ← aktuell
   Rezeptliste, Detailansicht, Kochmodus, Vorlesen, feste Sprachbefehle, Hintergrund-Timer, lokaler Cache.
4. **Komfort:** Nachfragen per Sprachmodell, Bearbeiten im Formular, Portionen umrechnen, Mise en place. (Titelbild pro Rezept vorgezogen, umgesetzt.)

Beim Abschluss einer Phase den Pfeil „← aktuell“ weiterschieben.
