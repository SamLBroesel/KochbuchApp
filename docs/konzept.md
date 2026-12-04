# Konzept Stirwise: Rezepte und Kochmodus

Dec 3, 2026 · @André

## Ziel und Rahmenbedingungen

**Name und Marke:** Die App heißt Stirwise (Claims: „Cook smart. Eat happy.“ und „Your kitchen buddy.“, Markenfarbe #F2A93B). Logo, Favicons und App-Icons stammen aus dem Brand-Kit und liegen in `public/favicons/`, `public/app-icons/` und als Komponente `src/views/Logo.svelte`. Bewusst beim alten Namen bleiben: der Drive-Ordner `Kochbuch/` (dort liegen die Rezepte), die Namen des lokalen Speichers (IndexedDB `kochbuch`, `kochbuch.*` im localStorage, Cache `kochbuch-models-v1`), damit Rezepte, Schlüssel und Anmeldungen auf den Geräten erhalten bleiben, und das Aktivierungswort „Hey Koch“, weil das deutsche Sprachmodell „Stirwise“ nicht erkennt. In der App: Logo und Name in der Kopfzeile, „Cook smart. Eat happy.“ daneben (auf schmalen Bildschirmen ausgeblendet), „Meet Stirwise. Your kitchen buddy.“ als Begrüßung, solange noch keine Rezepte auf dem Gerät sind.

Eine Web-App verwaltet meine Rezepte und führt mich am Android-Tablet freihändig durchs Kochen: Schritte werden vorgelesen, per Sprache weitergeschaltet, Timer laufen im Hintergrund, Nachfragen beantwortet die App.

**Rahmenbedingungen**

- Einzelnutzer: nur ich koche damit, keine Benutzerverwaltung.
- Keine laufenden Kosten: kein Server, kein Abo. Einzige Ausnahme sind Cent-Beträge für Sprachmodell-Aufrufe bei Bedarf.
- Gerät beim Kochen: Android-Tablet. Am PC wird gepflegt und bearbeitet.
- Ablage: Google Drive, damit Tablet und PC auf denselben Bestand zugreifen.
- Echo Show 10 ist nicht Teil der App. Er bleibt für Musik oder eigene Alexa-Timer. Läuft dort Spotify, kann die App die Musik beim Sprechen leiser drehen (optional, siehe „Musik leiser beim Sprechen“).

**Nicht im Umfang (vorerst)**

- Einkaufslisten, Wochenplanung, Nährwerte
- Teilen mit anderen Personen
- Alexa-Skill

## Architektur

Die App ist eine PWA ohne eigenen Server: GitHub Pages liefert sie aus, Google Drive hält die Rezepte, die Claude API wird nur für freie Nachfragen gerufen.

&#91;embedded content: Architektur · Tablet, zwei kostenlose Dienste, eine API\]

Das Tablet arbeitet aus dem lokalen Cache. Fällt das WLAN beim Kochen aus, laufen Kochmodus, Timer und feste Sprachbefehle weiter; nur Nachfragen und Synchronisation pausieren.

**Abgleich mit Drive:** Ein neues Google-Zugriffstoken gibt es nur über das Anmelde-Popup, und Browser blockieren Popups ohne Antippen. Deshalb gleicht die App still im Hintergrund ab (beim Start, wenn das Netz zurückkommt, beim Zurückkehren in die App; höchstens alle 10 Minuten), solange das Token der letzten Anmeldung noch gilt (eine Stunde). Das Token liegt dafür mit Ablaufzeit und erteilten Berechtigungen im lokalen Speicher des Geräts und verfällt von selbst. Die App fragt vollen Drive-Zugriff an (`drive`), weil sie importierte Rezepte in den vorhandenen Ordner `Kochbuch/rezepte/` schreibt; ein älteres Nur-Lese-Token reicht weiter zum Abgleichen, beim ersten Speichern fragt die App dann neu. Fehler beim stillen Abgleich bleiben unsichtbar, der Cache gilt weiter. Ist der letzte Abgleich älter als einen Tag, hebt die Rezeptliste das hervor; ein Tipp auf „Mit Drive abgleichen“ genügt (bei bestehender Zustimmung schließt sich das Popup sofort).

**Technikentscheidung**

| Baustein | Wahl | Begründung |
| --- | --- | --- |
| Sprache und UI | TypeScript, Vite, Svelte | Kleines Bundle, startet auf dem Tablet sofort. Sprach- und Drive-Zugriff sind Browser-APIs; Blazor bräuchte dafür JS-Interop und lädt deutlich mehr. |
| Cooklang-Parser | vorhandene JS-Bibliothek prüfen, sonst eigener | Format ist einfach, ein eigener Parser ist überschaubar |
| Offline | Service Worker + IndexedDB | App und Rezepte liegen lokal auf dem Tablet |
| Hosting | GitHub Pages, Deployment per GitHub Actions | kostenlos, jeder Push aktualisiert die App |
| Drive-Zugriff | Google Identity Services + Drive API im Browser | keine Server-Komponente nötig |
| Musik leiser (optional) | Spotify Web API, Anmeldung per Authorization Code + PKCE im Browser | Spotify spielt auf einem anderen Gerät; nur dessen Lautstärke wird geregelt, ohne Server und ohne Client-Secret |

## Datenformat

Jedes Rezept ist eine Textdatei im Format [Cooklang](https://cooklang.org) (`.cook`). Zutaten, Geräte und Zeiten werden direkt im Schritttext markiert. Daraus leitet die App Zutatenliste, Zutaten pro Schritt und Timer ab.

| Markierung | Bedeutung | Beispiel |
| --- | --- | --- |
| `@Name{Menge%Einheit}` | Zutat | `@Mehl{250%g}` |
| `#Name{}` | Gerät | `#Topf{}` |
| `~Name{Dauer%Einheit}` | Timer | `~Sauce{20%Minuten}` |
| `---` Kopfbereich | Metadaten | Portionen, Tags, Quelle |
| Leerzeile | neuer Schritt |  |

Beispiel:

```
---
title: Rindergulasch
tags: [Fleisch, Schmorgericht, Hauptgericht]
servings: 2-3
---

> Die Schalotten und das Tomatenmark sind entscheidend für die Soße, beim Anrösten Zeit lassen. Zusammen mit dem mehrfach eingekochten Rotwein entsteht ein kräftiger Geschmack, auch ohne viele zusätzliche Gewürze.

= Fleisch anbraten

@Rindergulasch{500%g} trocken tupfen. @Butterschmalz{1-2%EL}(oder Öl) im #Schmortopf{} stark erhitzen und das Fleisch portionsweise bei hoher Hitze anbraten. Herausnehmen, den Bratensatz im Topf lassen.

= Schalotten rösten

@Schalotten{300-350%g} fein würfeln und bei mittlerer Hitze ~Schalotten{10-15%Minuten} goldbraun braten. @Knoblauchzehen{1-2} und @Tomatenmark{1%EL}(gehäuft) dazugeben und ~Tomatenmark{1-2%Minuten} mitrösten. Für eine besonders dunkle Soße @Zucker{1/2%TL}(optional) mitrösten.

> Der Zucker unterstützt die Karamellisierung und rundet die Säure des Rotweins ab.

= Mit Rotwein ablöschen

@Rotwein{100%ml}(trocken) in zwei Portionen angießen und jeweils etwas einkochen lassen, insgesamt ~Rotwein{5%Minuten}. Dabei den Bratensatz vom Topfboden lösen.

= Brühe und Gewürze hinzufügen

@Rinderbrühe{300%ml} angießen. Das Fleisch zurückgeben, @Paprikapulver{1%EL}(edelsüß, gehäuft), @Cayennepfeffer{1%Messerspitze}(klein) und etwas @schwarzer Pfeffer{} einrühren. Zunächst nur leicht mit @Salz{} würzen. Nach Geschmack etwas @Majoran{}(optional) dazugeben.

= Schmoren

Mit Deckel auf kleiner Hitze ~Schmoren{2-2.5%Stunden} sanft köcheln lassen, bis das Fleisch weich ist. Gelegentlich umrühren und bei Bedarf etwas Brühe nachgießen.

= Abschmecken

Ist die Soße zu dünn, ohne Deckel ~Einkochen{10-15%Minuten} einkochen lassen. Zum Schluss mit Salz und Pfeffer abschmecken.
```

**Ordnerstruktur in Google Drive**

```
Kochbuch/
├── rezepte/
│   ├── Spaghetti Bolognese.cook
│   └── Gulasch.cook
├── bilder/
│   └── Gulasch.jpg
└── einstellungen.json
```

Die Dateien bleiben ohne App lesbar und lassen sich mit jedem Editor bearbeiten. Das ist zugleich das Backup-Konzept: Drive versioniert, und der Ordner lässt sich jederzeit kopieren.

### Konventionen für alle Rezepte

Diese Regeln gelten für die Umwandlung der Bestandsrezepte und für neue Rezepte; erprobt am Rindergulasch. Bereiche sind eine eigene Erweiterung, Standard-Cooklang-Werkzeuge kennen sie nicht.

| Regel | Schreibweise | Verhalten der App |
| --- | --- | --- |
| Schritt-Titel | `= Schmoren` vor dem Schritt | zeigt den Titel groß an und liest ihn vor |
| Mengenbereich | `@Schalotten{300-350%g}` | zeigt „300–350 g“, rechnet beide Grenzen um |
| Zeitbereich | `~Schmoren{2-2.5%Stunden}` | Ansage nennt den Bereich, Timer läuft bis zur Untergrenze, dann „bitte prüfen“ |
| Portionen als Bereich | `servings: 2-3` | Umrechnen bezieht sich auf die Untergrenze |
| Optionale Zutat | `@Zucker{1/2%TL}(optional)` | in der Zutatenliste abgesetzt dargestellt |
| Zutat mit Zusatz | `@Paprikapulver{1%EL}(edelsüß, gehäuft)` | Zusatz erscheint hinter der Zutat |
| Zutat ohne Menge | `@Salz{}` | erscheint ohne Menge in der Liste |
| Wiederholte Zutat | beim zweiten Mal ohne `@` | keine doppelte Zeile in der Zutatenliste |
| Allgemeiner Tipp | `> …` vor dem ersten Schritt | wird vor dem Kochstart angezeigt und auf Wunsch vorgelesen |
| Tipp zu einem Schritt | `> …` nach dem Schritt | erscheint unter genau diesem Schritt |
| Bedingter Timer | Timer normal markieren | App bietet ihn an, „Nein“ überspringt |
| Zutat nirgends verwendet | in den passenden Schritt einbauen | jede Zutat erscheint in mindestens einem Schritt |

Dezimalzahlen im Format mit Punkt (`2.5`), die App zeigt sie mit Komma an.

## Funktionen

Die App hat zwei Modi: Übersicht zum Finden und Pflegen, Kochmodus zum freihändigen Kochen.

### Rezeptübersicht und Pflege

- Liste aller Rezepte mit Suche (Titel, Zutat) und Filter nach Tags; jede Kachel zeigt das Bild des Rezepts, ohne Bild einen Platzhalter
- Detailansicht: Bild, Zutatenliste, Schritte, Portionen umrechnen
- Bild pro Rezept (oben auf der Bearbeiten-Seite): höchstens eins, keine Bilder pro Schritt. Zuordnung über den Namen: `bilder/Gulasch.jpg` gehört zu `rezepte/Gulasch.cook`, die Rezeptdatei bleibt unverändert; Umbenennen und Löschen in der App nehmen das Bild mit. Am PC abgelegte Bilder dürfen auch PNG oder WebP sein; gibt es mehrere, gilt das neueste. Die App verkleinert jedes Bild auf höchstens 1200 Pixel und speichert es als JPEG in Drive; der Abgleich lädt die Bilder in den lokalen Speicher, damit sie offline sichtbar sind. Ein neues Bild erscheint erst als Vorschau und wird mit „Bild speichern“ abgelegt. Woher es kommen kann:
  - Zwischenablage: Knopf „Aus Zwischenablage einfügen“ oder Strg+V; ein Bild oder eine kopierte Bildadresse
  - Datei hochladen, am Tablet auch direkt mit der Kamera
  - Bildadresse einfügen; die App lädt das Bild selbst herunter
  - „Bild bei Google suchen“ öffnet die Google-Bildersuche mit dem Rezepttitel. Dort „Bild kopieren“ (klappt immer) oder „Bildadresse kopieren“ und in der App einfügen
  - Suche nach frei lizenzierten Bildern in der App über Openverse (Wikimedia Commons, Flickr u. a.), ohne Schlüssel

  Grenzen ohne eigenen Server: Der Browser darf ein fremdes Bild nur herunterladen, wenn dessen Bildserver das erlaubt (CORS). Viele tun das (Wikimedia, der Bildserver von Chefkoch), andere nicht; dann bleibt „Bild kopieren“. Eine Google-Bildersuche direkt in der App geht nicht: Googles Such-API nimmt keine neuen Nutzer mehr an und wird zum 1.1.2027 abgeschaltet. Die Suche von Chefkoch lässt der Browser nicht zu, Pexels und Unsplash bräuchten einen eigenen Schlüssel.
- Bearbeiten (Stift auf jeder Kachel der Übersicht und in der Detailansicht): `.cook`-Text neben der Live-Vorschau, Speichern überschreibt dieselbe Datei in Drive. Wurde die Datei seit dem letzten Abgleich in Drive geändert (z. B. am PC), verweigert die App das Speichern, damit nichts verloren geht. Statt selbst im Text zu ändern, kann ich die Änderung in Worten beschreiben („Für 4 Personen statt 2“, „Sahne durch Crème fraîche ersetzen“); Claude ändert die Datei, die App prüft sie wie beim Import, und das Ergebnis landet zur Kontrolle im Editor (mit „Rückgängig“). Unten auf der Seite: Datei umbenennen (nie auf einen vorhandenen Namen) und Rezept löschen (die Datei kommt in den Papierkorb von Google Drive, 30 Tage wiederherstellbar). Später (Phase 4) optional ein Formular statt des Textes.
- Neues Rezept aus Freitext (Seite „+ Rezept“): Text einfügen, Claude wandelt ihn in Cooklang um, ich prüfe und speichere (siehe „Rezept-Import per KI“)

### Kochmodus

- Vollbild, ein Schritt pro Bildschirm, große Schrift, lesbar aus ca. 1,5 m
- Die Zutaten genau dieses Schritts mit Mengen für die gewählte Portionenzahl stehen links oben, darunter die angebotenen Timer (einzeilig, ▶ startet, ⊘ lehnt ab). Rechts stehen Schritt-Titel, Schritttext und Tipps. Ist der Text länger, scrollt nur die rechte Seite; die Zutaten bleiben sichtbar. Im Hochformat stehen die Zutaten über dem Text und bleiben beim Scrollen oben angeheftet.
- Fortschritt oben („Schritt 4 von 9“), Wischen als Ersatz für Sprache
- Display bleibt an, solange der Kochmodus aktiv ist
- Vor dem Start optional „Mise en place“: alle Zutaten als Liste zum Abhaken

### Timer

Timer laufen im Hintergrund und blockieren nie das Weiterschalten.

1. Enthält ein Schritt eine Zeitangabe, fragt die App beim Vorlesen: „Timer für die Sauce, 45 Minuten, starten?“
2. „Ja“ startet ihn. Ich kann sofort mit „Weiter“ zum nächsten Schritt.
3. Eine einzeilige Leiste oben zeigt alle laufenden Timer mit Namen und Restzeit, mehrere parallel (passen sie nicht, scrollt die Leiste seitlich). Jeder Timer hat Player-Symbole: ⏸ hält an, ▶ setzt fort, ⏹ stoppt und entfernt ihn. Ein angehaltener Timer speichert den Zeitpunkt des Anhaltens; beim Fortsetzen verschiebt sich die Endzeit um die Pause.
4. Läuft ein Timer ab: Weckton (`public/sounds/Wecker.mp3`, vom Service Worker für offline zwischengespeichert; fehlt er, ersetzt ihn eine erzeugte Tonfolge), direkt danach die Ansage „Die Sauce ist fertig, aus Schritt 3“, dann der Weckton noch einmal; danach endet der Alarm von selbst. „Alarm aus“ bricht ihn vorher ab. Der abgelaufene Timer bleibt in der Timer-Leiste sichtbar markiert, bis ich ihn entferne. Antippen springt zum Schritt.
5. Freie Timer per Sprache: „Stell einen Timer für 5 Minuten, Ofen“.

Timer bleiben erhalten, wenn ich zwischendurch in ein anderes Rezept wechsle (z. B. Beilage aus separatem Rezept).

## Sprachsteuerung

Ein lokales Aktivierungswort startet das Zuhören; feste Befehle erkennt die App selbst, alles andere geht als Nachfrage an das Sprachmodell.

**Ablauf einer Äußerung**

1. Das Aktivierungswort „Hey Koch“ wird lokal auf dem Tablet erkannt (Vosk), ohne Daten zu senden.
2. Kurzer Ton. Vosk erkennt auch den Befehl, entweder im selben Atemzug („Hey Koch, weiter“) oder nach einer Pause; nach 7 Sekunden Stille schläft die App wieder ein.
3. Der erkannte Text wird zuerst gegen die Befehlsliste geprüft. Feste Befehle funktionieren dadurch komplett offline.
4. Kein Befehl erkannt → Nachfrage an das Sprachmodell, mit dem ganzen Rezept und dem aktuellen Schritt als Kontext (Phase 4; ob dafür die genauere, aber netzabhängige Spracherkennung von Chrome übernimmt, wird dann entschieden). Bis dahin sagt die App „Das habe ich nicht verstanden“ mit Beispielen.
5. Die Antwort wird vorgelesen. Während die App spricht oder ein Alarm klingelt, bekommt die Erkennung kein Audio, damit die App sich nicht selbst hört; danach eine halbe Sekunde Nachlauf.

Die Sprachsteuerung wird im Kochmodus per Schalter „🎤“ eingeschaltet; die Einstellung bleibt gespeichert. Ist sie an, lädt die App das Modell schon beim Öffnen eines Rezepts im Hintergrund. Was die App verstanden hat, zeigt sie kurz unter der Kopfzeile an („Gehört: …“).

**Feste Befehle (ohne Sprachmodell)**

| Ich sage | Die App |
| --- | --- |
| „Weiter“, „nächster Schritt“ | zeigt und liest den nächsten Schritt |
| „Zurück“ | vorheriger Schritt |
| „Wiederholen“, „nochmal“ | liest den aktuellen Schritt erneut |
| „Gehe zu Schritt 5“ | springt zu Schritt 5 |
| „Was brauche ich?“ | liest die Zutaten des aktuellen Schritts |
| „Wie viel Mehl?“ | liest die Menge einer Zutat (aus den Daten) |
| „Ja“ / „Nein“ | bestätigt oder verwirft einen angebotenen Timer |
| „Timer 5 Minuten Ofen“ | startet einen freien Timer mit Namen |
| „Wie lange noch?“ | liest die Restzeit aller Timer |
| „Timer Sauce stoppen“ | stoppt einen Timer |
| „Timer Sauce anhalten“ / „Timer Sauce fortsetzen“ | hält einen Timer an oder lässt ihn weiterlaufen; ohne Namen der einzige passende Timer, sonst fragt die App nach |
| „Pause“ / „Stopp“ | unterbricht das Vorlesen |

Die Erkennung soll tolerant sein (Synonyme, „äh“, Zahlwörter wie „fünf“, „fünfundvierzig“, „eine halbe Stunde“). Die Liste ist erweiterbar. Weitere Formen: „Zutaten“ liest am Anfang die Zutaten des ganzen Rezepts; eine bloße Zeitangabe („zehn Minuten für die Nudeln“) startet einen Timer; „Alarm aus“ beendet einen klingelnden Alarm. Weil Vosk mit dem kleinen Modell Wörter manchmal verhört, sind gemessene Fehlhörungen abgefangen: „herr (die) koch“ für „Hey Koch“, „Charlotten“ für „Schalotten“ (Zutaten werden mit kleinem Editierabstand gesucht), einzelne Befehlswörter mit einem Buchstaben Abweichung („weiten“ → weiter), ein „Timer“-ähnliches Wort vor einer Zeitangabe („wimmer zehn Minuten“).

**Nachfragen an das Sprachmodell**

- Beispiele: „Was nehme ich statt Buttermilch?“, „Kann ich das einfrieren?“, „Woran erkenne ich, dass das Öl heiß genug ist?“
- Aufruf direkt vom Tablet an die Claude API, kurze Antworten (1–3 Sätze) zum Vorlesen
- API-Key wird einmal in den Einstellungen eingegeben und nur lokal gespeichert, nie im Code oder in Drive
- Ausgabenlimit in der Anthropic Console, z. B. 5 € pro Monat
- Ohne Internet oder Key: die App sagt „Das kann ich gerade nicht beantworten“, alles andere läuft weiter

**Sprachausgabe**

- Android-Sprachausgabe (Web Speech API), deutsche Stimme, Tempo einstellbar
- Mengen und Einheiten werden ausgeschrieben gesprochen („250 Gramm“, „zwei Esslöffel“)
- Beim Weiterschalten wird der neue Schritt automatisch vorgelesen (abschaltbar)

**Musik leiser beim Sprechen (optional, Spotify)**

Läuft beim Kochen Musik über Spotify auf einem anderen Gerät (Echo, Spotify-Connect-Lautsprecher), dreht die App sie leiser, solange sie nach „Hey Koch“ auf den Befehl wartet, vorliest oder ein Timer klingelt, und danach wieder auf.

- Einmalige Einrichtung in den Einstellungen: eigene Spotify-App im Developer Dashboard (Web API, Redirect URI = Adresse der App, eigenes Konto unter „User Management“), deren öffentliche Client-ID eintragen oder als Repository-Variable `VITE_SPOTIFY_CLIENT_ID` hinterlegen, dann „Mit Spotify verbinden“. Braucht Spotify Premium.
- Anmeldung per Authorization Code + PKCE, Berechtigungen nur `user-read-playback-state` und `user-modify-playback-state`. Die Tokens liegen nur im lokalen Speicher des Geräts; das Zugriffstoken wird mit dem Erneuerungstoken automatisch erneuert. Kommt die Anmeldung auf Android im Browser statt in der App zurück, übernimmt die App sie trotzdem (gleicher Speicher).
- Leiser heißt: ein einstellbarer Anteil der aktuellen Lautstärke (Standard 25 %). Vor dem Vorlesen wartet die App höchstens 0,8 Sekunden auf das Leiserdrehen. Wieder lauter wird es erst nach 1,5 Sekunden Ruhe, damit es zwischen zwei Ansagen nicht pumpt, und nur, wenn die Lautstärke inzwischen nicht von Hand geändert wurde.
- Ohne Netz, ohne Spotify-Verbindung oder wenn nichts läuft, ändert sich nichts; Kochen hängt nie davon ab. Die Logik (Leiserdrehen, Zurückdrehen, Anmeldung) ist ohne Browser getestet.

## Rezept-Import per KI (statt einmaliger Migration)

*Entscheidung 04.12.2026:* Eine einmalige Migration im Chat entfällt. Ich beherrsche das `.cook`-Format nicht selbst und will auch später neue Rezepte anlegen. Deshalb gibt es den Import in der App, und die Bestandsrezepte laufen alle durch ihn. Sie sind zugleich die Testfälle, an denen der Import gehärtet wird.

1. **Einfügen:** Rezepttext so, wie er vorliegt (Word, Google Notizen, Website).
2. **Umwandeln:** Claude bekommt die Formatregeln (wie unter „Datenformat“) und das Rindergulasch als Beispiel, liefert nur die Datei zurück. Unklares hält Claude als Kommentarzeile `-- Unklar: …` fest; die App zeigt diese Hinweise an.
3. **Selbstprüfung:** Der Parser der App liest das Ergebnis. Meldet er Fehler (oder ist keine Zutat markiert), bekommt Claude die Meldungen einmal zurück und korrigiert.
4. **Vorschau und Korrektur:** links der `.cook`-Text zum Bearbeiten, rechts die Vorschau wie in der Detailansicht; jede Änderung wird sofort neu geprüft.
5. **Speichern:** als neue Datei in `Kochbuch/rezepte/` (Name aus dem Titel, änderbar; vorhandene Dateien werden nie überschrieben) und sofort im lokalen Cache.

Technik: Claude API direkt aus dem Browser mit dem offiziellen SDK (nur auf der Import-Seite nachgeladen), Modell einstellbar (voreingestellt Claude Opus 5.5, mittlerer Denkaufwand), API-Schlüssel nur lokal in IndexedDB. Ein Rezept kostet geschätzt wenige Cent. Ein Bild pro Rezept fügt man nach dem Speichern auf der Bearbeiten-Seite hinzu.

Härten: Was beim Import der Bestandsrezepte schiefgeht, wird entweder eine Regel im System-Prompt (`src/lib/import/cookPrompt.ts`) oder eine zusätzliche Prüfung in `reviewCookText`, jeweils mit Test.

## Risiken und offene Punkte

Fünf technische Risiken werden vor der eigentlichen Umsetzung in einem kleinen Prototyp geprüft; für jedes gibt es eine Ausweichlösung.

| Risiko | Warum kritisch | Prüfung im Prototyp | Ausweichlösung |
| --- | --- | --- | --- |
| Google-Anmeldung im Testmodus | Google kann private OAuth-Apps zu regelmäßiger Neuanmeldung zwingen | Eine Woche nutzen, beobachten wie oft neu angemeldet werden muss | Anmeldung nur zum Synchronisieren nötig; Kochen läuft aus dem lokalen Cache |
| Drive-Berechtigung | Mit der eingeschränkten Berechtigung sieht die App nur selbst angelegte Dateien; am PC angelegte wären unsichtbar | Datei am PC anlegen, in der App suchen | Weitere Leseberechtigung für den Ordner anfragen (im Testmodus nur für mich) |
| Aktivierungswort | Freie Bibliotheken unterscheiden sich bei eigenen Wörtern, Lizenz und Deutsch | 2 Bibliotheken mit „Hey Koch“ testen, auch mit laufender Dunstabzugshaube | Vorgefertigtes Wort nutzen, oder Antippen bzw. Hand vor die Kamera als Auslöser |
| Mikrofon in lauter Küche | Fehl- oder Nichterkennung beim Braten | Test am Herd | Freisprecheinrichtung per USB/Bluetooth am Tablet |
| Bildschirm aus / App im Hintergrund | Android kann Browser-Apps einschränken, Timer könnten stocken | Timer 30 Min. laufen lassen, Tablet unberührt | Endzeit statt Countdown speichern; bei Rückkehr neu berechnen |

### Prototyp (Phase 1): Stand und Ergebnisse

**Phase 1 abgeschlossen am 03.12.2026: Die Architektur trägt.** Der Prototyp (PWA mit drei Testbereichen für Timer, Sprache und Drive, Deployment per GitHub Action) hat alle kritischen Punkte bestätigt; die übrigen Prüfungen stehen unter „Später zu prüfen“.

| Prüfung | Ergebnis | Entscheidung |
| --- | --- | --- |
| PWA über GitHub Pages, Start offline | läuft, lässt sich auf dem Tablet installieren | trägt |
| Google-Anmeldung im Testmodus (eine Woche) | Anmeldung auf PC und Tablet erfolgreich, Rezepte sichtbar (nach Eintrag als Testnutzer); Langzeitbeobachtung offen | |
| `drive.file` sieht am PC angelegte Dateien | nein: Rezept am PC angelegt, nur mit `drive.readonly` sichtbar (PC, 03.12.2026) | `drive.readonly`; seit dem Rezept-Import (04.12.2026) voller Zugriff `drive` |
| „Weiter“ per Web Speech API, auch mit Dunstabzug | „Weiter“ und Vorlesen funktionieren; Dauerbetrieb (Zuhören nach jeder Antwort neu starten) unbefriedigend | kein Dauerzuhören über Web Speech; Auslösen per Aktivierungswort oder Antippen |
| Aktivierungswort „Hey Koch“ | am Tablet gut erkannt, reagiert mit kurzer Verzögerung; Laden des Modells ca. 15 s | Vosk (siehe unten) |
| Timer 30 Min. bei Bildschirm aus (Verspätung der Meldung) | Timer läuft bei Bildschirm aus weiter, Bildschirm-an-Sperre funktioniert. Erster Test: Meldung kam „etwas später“, Signalton zu unauffällig. Nach Umbau (lautere Tonfolge) gut hörbar, auch bei Bildschirm aus | trägt; Ablauf des Alarms siehe Abschnitt Timer |

**Aktivierungswort: Auswahl der Bibliothek (Stand 03.12.2026)**

| Kandidat | Bewertung |
| --- | --- |
| Porcupine Web (Picovoice) | ausgeschieden: laut Berichten aus der Home-Assistant-Community funktionieren kostenlose AccessKeys seit 30.06.2026 nicht mehr; widerspricht „keine laufenden Kosten“ |
| openWakeWord | zurückgestellt: kein fertiges deutsches Modell, eigenes Training (Python, synthetische Sprachdaten) nötig, Browser-Betrieb nur über inoffizielle Portierungen |
| **Vosk im Browser (vosk-browser, WASM)** | **gewählt für den Prototyp:** Apache-2.0, vollständig offline, fertiges deutsches Modell (`vosk-model-small-de-0.15`, 45 MB) |

Messung am PC (Chrome, synthetische deutsche Stimme, Satz „Das Wasser kocht gleich. Hey Koch. Weiter. Ich koche heute Gulasch.“):

- Modell lädt in ca. 8 s; vosk-browser selbst ist ca. 6 MB (2,4 MB gzip) und wird erst beim Einschalten geladen.
- **Grammatik-Modus ungeeignet:** Mit einer auf „hey koch“ beschränkten Grammatik presst Vosk jede Äußerung auf diese Wörter, mit Konfidenz 1,0 („Ich koche heute Gulasch“ → „hey koch hey koch“). Ein Schwellwert hilft nicht.
- **Freie Erkennung funktioniert:** Ergebnis „das wasser kocht gleich harry koch weiter ich koche heute gulasch“. „kocht“, „koche“ und „koch“ werden sauber getrennt, „hey“ wurde als „harry“ erkannt. Die App akzeptiert deshalb mehrere Schreibweisen vor „koch“ und prüft schon Zwischenergebnisse.
- Nebenbefund: „weiter“ wurde offline korrekt erkannt. Vosk könnte später auch die festen Befehle offline erkennen; nur freie Nachfragen bräuchten dann noch die Web Speech API.

Umsetzung: Nach „Hey Koch“ gibt Vosk das Mikrofon frei (Android teilt es nicht zuverlässig), ein kurzer Ton folgt, die Web Speech API hört einen Befehl, danach übernimmt Vosk wieder. Das Modell wird beim Deployment von alphacephei.com geladen (`npm run model`), nicht eingecheckt, und im Browser per Cache API für den Offline-Betrieb gespeichert.

Ergebnis am Tablet: „Hey Koch“ wird gut erkannt, mit einer kurzen Bedenksekunde; das Modell lädt in ca. 15 s. Für Phase 3: Modell beim Öffnen eines Rezepts im Hintergrund vorladen, damit es beim Kochstart bereit ist.

**Phase 3, Umsetzung im Kochmodus:** Abweichend vom Prototyp erkennt Vosk auch den Befehl nach „Hey Koch“. Damit laufen die festen Befehle offline (Grundprinzip), die Übergabe des Mikrofons an Chrome entfällt, und „Hey Koch, weiter“ geht in einem Atemzug. Ende-zu-Ende-Test am PC (Windows-Stimme „Hedda“ als simuliertes Mikrofon): Aktivierungswort, Signalton, Befehl und Antwort funktionieren; die Roboterstimme wird aber oft verhört („wappentier“ für „weiter“, „heimat“ für „Timer“). Wie zuverlässig das mit echter Stimme ist, zeigt erst der Test am Tablet. Ausweichlösung, falls zu ungenau: ein zweiter Vosk-Erkenner mit Grammatik nur für die Befehlswörter (nach dem Aktivierungswort ist das Zwangszuordnen erwünscht), oder nach „Hey Koch“ die Spracherkennung von Chrome wie im Prototyp.

**Später zu prüfen** (im Prototyp noch nicht möglich; beim ersten echten Kochen in Phase 3 nachholen)

- [ ] Aktivierungswort mit laufender Dunstabzugshaube
- [ ] Erkennungsrate der festen Befehle über Vosk mit echter Stimme (siehe „Phase 3, Umsetzung im Kochmodus“)
- [ ] Fehlauslösungen des Aktivierungsworts im normalen Gespräch
- [ ] Akku und Wärme des Tablets bei längerem Betrieb mit Aktivierungswort
- [ ] Google-Anmeldung im Testmodus: wie oft innerhalb einer Woche neu angemeldet werden muss

**Offene Fragen**

- ~~Welches Aktivierungswort?~~ Entschieden: „Hey Koch“
- ~~Sollen Bilder pro Schritt möglich sein oder nur ein Titelbild?~~ Entschieden: ein Bild pro Rezept, umgesetzt (siehe „Rezeptübersicht und Pflege“)

## Umsetzungsplan

Die Umsetzung läuft in vier Phasen; jede endet mit etwas, das ich beim Kochen ausprobieren kann.

1. **Prototyp (Risiken klären):** leere PWA auf GitHub Pages, Drive-Anmeldung, eine Datei lesen, Aktivierungswort + „Weiter“, ein Timer mit Bildschirm aus. Ergebnis: Entscheidung, ob die Architektur trägt.
2. **Rezept-Import per KI:** ersetzt die einmalige Migration (Entscheidung 04.12.2026, siehe „Rezept-Import per KI“). Erst zurückgestellt, bis sich das `.cook`-Format im Kochmodus gefestigt hatte; die Bestandsrezepte laufen durch den Import und härten ihn.
3. **Kochmodus (Kern):** Rezeptliste, Detailansicht, Kochmodus mit Schritten, Vorlesen, festen Sprachbefehlen und Hintergrund-Timern, lokaler Cache.
4. **Komfort:** Nachfragen per Sprachmodell, Bearbeiten im Formular, Portionen umrechnen, Mise en place. (Titelbild pro Rezept vorgezogen, umgesetzt.)

Umgesetzt wird gemeinsam mit Claude Code; die Phasen eignen sich direkt als Arbeitspakete.
