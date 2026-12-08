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

Die Daten liegen **pro Gerät**. Zum Übertragen in den Einstellungen ein Backup kopieren und auf dem anderen Gerät einfügen.

## Dateien

| Datei | Zweck |
|---|---|
| `index.html` | Die komplette App |
| `manifest.webmanifest` | Name, Farben und Icons für die Installation |
| `sw.js` | Offline-Unterstützung (Service Worker) |
| `icon.svg`, `icon-*.png` | App-Icons |

## Hinweise

- Die Schriften (Cormorant Garamond, Inter, beide unter SIL Open Font License) sind direkt in `index.html` eingebettet. Die App lädt nichts von fremden Servern.
- Der Assistent ist regelbasiert, keine KI. Er rechnet nur mit den Daten in der App.
- Browser-Benachrichtigungen kommen nur, solange die App geöffnet ist oder im Hintergrund läuft.
