# The Art of Home

Ein ruhiger Haushaltsplaner für die eigene Wohnung. Die ganze App steckt in `index.html` (HTML, CSS und JavaScript in einer Datei). Alle Daten bleiben im Browser (localStorage), es gibt keinen Server und kein Konto.

## Erster Start

Beim ersten Öffnen führt eine Einrichtung in zehn kurzen Schritten durch die wichtigsten Fragen: Haushalt, Räume, Zeit, Putzstil, Geräte, Gewohnheiten, Besonderheiten, Unordnungs-Hotspots und fehlende Vorräte. Daraus entsteht ein persönlicher Plan, der auf die Wochentage verteilt wird und in den gewählten Zeitrahmen passt. Später lässt sich die Einrichtung unter Einstellungen → „Plan neu einrichten“ wiederholen.

## Starten

- **Am Computer:** `index.html` per Doppelklick im Browser öffnen.
- **Mit Offline-Modus und Installation:** Den Ordner über einen Webserver ausliefern, z. B. lokal mit `python3 -m http.server 8000` und dann `http://localhost:8000` öffnen.

## Auf dem Handy

Die App ist online unter **https://marlonberger.github.io/the-art-of-home/** (GitHub Pages, aktualisiert sich bei jedem Push auf `main`).

1. Die Adresse auf dem Handy öffnen.
   - iPhone (Safari): Teilen → „Zum Home-Bildschirm“.
   - Android (Chrome): Menü → „App installieren“.
2. Die App startet dann im Vollbild wie eine eigene App und funktioniert auch offline.

Auf dem iPhone am besten **zuerst** zum Home-Bildschirm hinzufügen und dann dort einrichten: Die App auf dem Home-Bildschirm hat einen eigenen Speicher, getrennt von Safari. Die App weist beim ersten Öffnen im Browser darauf hin.

Die Daten liegen **pro Gerät**. Zum Übertragen in den Einstellungen ein Backup sichern (als Datei oder Text) und auf dem anderen Gerät laden. Nach 14 Tagen ohne Sicherung erinnert die App daran.

## Dateien

| Datei | Zweck |
|---|---|
| `index.html` | Die komplette App |
| `manifest.webmanifest` | Name, Farben und Icons für die Installation |
| `sw.js` | Offline-Unterstützung (Service Worker) |
| `icon.svg`, `icon-*.png` | App-Icons |

## Tests

Die App selbst braucht keine Pakete. Für die automatischen Tests (rund 300 Prüfungen im echten Browser, auch mit simuliertem iPhone):

```
npm install
npm test               # alle Testreihen
npm test -- einkauf    # nur Reihen mit „einkauf“ im Namen
```

Benötigt Node.js und Google Chrome. Screenshots der Testläufe landen in `tests/.ausgabe/`. `tests/haushalte-analyse.js` ist kein Test, sondern prüft, wie gut die Einrichtung für verschiedene Haushalte plant.

## Hinweise

- Die Schriften (Cormorant Garamond, Inter, beide unter SIL Open Font License) sind direkt in `index.html` eingebettet. Die App lädt nichts von fremden Servern.
- Der Assistent ist regelbasiert, keine KI. Er rechnet nur mit den Daten in der App.
- Browser-Benachrichtigungen kommen nur, solange die App geöffnet ist oder im Hintergrund läuft.
- **Saugroboter:** Pro Roboter einstellbar unter Haushalt → Geräte: automatisch oder selbst gestartet, Fahrtage, Absaugstation, Wischen, Erinnerung zum Freiräumen und Räume. Dazu für den Haushalt, ob und wie oft man selbst noch saugt oder wischt. Vor jeder Änderung am Plan zeigt die App, welche Aufgaben neu sind, sich ändern oder entfallen.
- **Neu anfangen:** Wurde vier Tage nichts abgehakt und sind mindestens drei Aufgaben überfällig, bietet „Heute“ einen Neustart an (jederzeit auch in den Einstellungen). Verpasstes Wöchentliches entfällt, Seltenes und Einmaliges wird auf zwei Wochen verteilt, für heute bleiben höchstens drei kurze Aufgaben. Vorher gibt es eine Vorschau.
- **Winterpause:** Aufgaben können eine Saison haben (beim Bearbeiten oder unter Einstellungen → Winterpause). Außerhalb ruhen sie, werden nicht überfällig und gehen im ersten Saisonmonat verteilt weiter. Für Fenster, Balkon und Garten schlägt die App März bis Oktober vor. Auf Wunsch erinnert sie im Januar einmal an ein Fenster von innen.
- **Kurz Zeit?** Unter „Heute“ 5, 10 oder 20 Minuten antippen: Die App schlägt genau eine passende Aufgabe vor, auf Wunsch mit Timer.
- **Urlaub:** Eintragen unter Kalender oder Einstellungen. Tägliches pausiert, Wöchentliches geht danach regulär weiter, Seltenes und Einmaliges kommt in die Tage nach der Rückkehr. Ab zwei Tagen vor der Abreise erscheint eine kurze Liste.
- **Feiertage:** Weihnachten, Silvester/Neujahr und Ostern sind frei wie der Sonntag, weitere bundesweite Feiertage lassen sich in den Einstellungen dazuwählen. Wiederkehrendes rückt verteilt auf die Tage danach, der Wocheneinkauf davor. Müll, Tiere, einmalige und bewusst gesetzte Termine bleiben.
- **Verse an Feiertagen:** Beim ersten Öffnen erscheint ein passender Bibelvers mit kurzem Text, abschaltbar unter Einstellungen → Feiertage. Verse aus der Schlachter 2000, © Genfer Bibelgesellschaft.
- **Geburtstag:** Freiwilliges Geburtsdatum unter Einstellungen → Persönlich. Am Tag selbst erscheint ein Gruß mit Vers (vier Texte im Wechsel), und der Tag ist auf Wunsch frei.
- **Der Plan lernt mit:** Klappt eine Wochenaufgabe in acht Wochen mindestens dreimal (und öfter als pünktlich) nicht am geplanten Tag, schlägt die App einen besseren Wochentag vor.
- **Feedback:** Unter Mehr bzw. Einstellungen → „Feedback geben“. Die Nachricht geht über das Teilen-Menü raus, auf Wunsch mit technischen Infos (Version, Gerät, letzte Fehler, keine Haushaltsdaten).
- **Fehler:** Stürzt die App ab, erscheint statt einer leeren Seite eine Notfall-Seite mit „Neu laden“, „Fehlerbericht senden“ und „Daten sichern“.
- **Neue Version veröffentlichen:** `APP_VERSION` in `index.html` und `CACHE` in `sw.js` gemeinsam erhöhen.
