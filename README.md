# Stirwise

_Cook smart. Eat happy._

Private PWA zum Verwalten von Rezepten und zum freihändigen Kochen am Android-Tablet. Konzept: [docs/konzept.md](docs/konzept.md), Arbeitsregeln: [CLAUDE.md](CLAUDE.md).

Aktueller Stand: **Phase 1 – Prototyp**. Die App zeigt drei Testbereiche (Timer, Sprache, Google Drive), mit denen die Risiken aus dem Konzept geprüft werden.

## Entwicklung

```
npm install
npm run model    # deutsches Vosk-Sprachmodell (45 MB) nach public/models/ laden, einmalig
npm run dev      # Dev-Server, auch im LAN erreichbar
npm run test     # Unit-Tests (Vitest)
npm run check    # Typprüfung (svelte-check)
npm run lint     # ESLint
npm run format   # Prettier
npm run build    # Produktions-Build nach dist/
```

## Google Drive einrichten (einmalig)

1. In der [Google Cloud Console](https://console.cloud.google.com/) ein Projekt anlegen.
2. **APIs & Dienste → Bibliothek:** „Google Drive API“ aktivieren.
3. **OAuth-Zustimmungsbildschirm:** Typ „Extern“, Status „Testmodus“, eigene Google-Adresse als Testnutzer eintragen. Bereiche `drive.file` und `drive.readonly` hinzufügen.
4. **Anmeldedaten → OAuth-Client-ID** vom Typ „Webanwendung“ anlegen. Autorisierte JavaScript-Quellen:
   - `http://localhost:5173` (Entwicklung)
   - `https://<github-name>.github.io` (Produktion)
5. Client-ID lokal in `.env.local` eintragen (Vorlage: `.env.example`) und auf GitHub als Repository-Variable `VITE_GOOGLE_CLIENT_ID` hinterlegen (**Settings → Secrets and variables → Actions → Variables**).

Die Client-ID ist öffentlich. Ein Client-Secret wird nicht gebraucht und darf nie ins Repository.

## Deployment auf GitHub Pages

1. Repository auf GitHub anlegen und pushen. Deployt wird bei jedem Push auf `main`.
2. **Settings → Pages → Source:** „GitHub Actions“.
3. Die Action prüft Typen, führt die Tests aus, baut und veröffentlicht `dist/`.

Die App nutzt relative Pfade und läuft deshalb unter `https://<github-name>.github.io/<repo>/` ohne weitere Anpassung. Die Build-Zeit oben in der App zeigt, ob das Tablet die neueste Version hat.

## Testen auf dem Tablet

Mikrofon und Service Worker brauchen HTTPS oder `localhost`:

1. Tablet per USB verbinden, USB-Debugging aktivieren.
2. Am PC in Chrome `chrome://inspect` öffnen, **Port forwarding** `5173 → localhost:5173` einrichten.
3. `npm run dev` starten und auf dem Tablet `http://localhost:5173` öffnen. Die Konsole des Tablets ist in `chrome://inspect` sichtbar.

## Prototyp-Checkliste (Phase 1)

| Prüfung                                                                             | Testbereich |
| ----------------------------------------------------------------------------------- | ----------- |
| App über GitHub Pages installierbar, startet offline                                | –           |
| Anmeldung bei Google, Häufigkeit der Neuanmeldung über eine Woche beobachten        | Drive       |
| Mit `drive.file` eine am PC angelegte Datei in `Stirwise/rezepte/` sehen?           | Drive       |
| Datei lesen, offline aus dem Cache erneut anzeigen                                  | Drive       |
| „Weiter“ per Sprache, auch mit laufender Dunstabzugshaube                           | Sprache     |
| „Hey Koch“ mit Vosk: Trefferquote, Fehlauslösungen, Akku und Wärme über eine Stunde | Sprache     |
| 30-Minuten-Timer bei ausgeschaltetem Bildschirm: Verspätung der Meldung, Tick-Lücke | Timer       |
| Timer überlebt Neuladen der Seite                                                   | Timer       |

Ergebnisse kommen in `docs/konzept.md` unter „Risiken und offene Punkte“.
