# Spike Python+

Eine eigene Web-IDE, um den LEGO® SPIKE™ Prime Hub mit Python zu programmieren.
Inoffizielles Projekt, nicht mit der LEGO Gruppe verbunden.

## Was geht

- Python-Editor mit Farben, Zeilennummern, Autovervollständigung und automatischem Einrücken
- Hub per Bluetooth verbinden
- Programm in Slot 0–19 übertragen, starten, stoppen
- Konsole mit der Ausgabe vom Hub
- Live-Anzeige von Motoren, Sensoren, Akku, Lage und Lichtmatrix
- Mehrere Projekte (im Browser gespeichert), `.py`-Dateien öffnen und speichern
- Anklickbare Python-Hilfe

## Was noch fehlt

Wortblöcke und Icon-Blöcke, USB-Verbindung, Firmware-Update, Import von `.llsp3`-Dateien.

## Voraussetzungen

- Chrome oder Edge am Computer oder auf Android (Web Bluetooth). Firefox, Safari und iOS gehen nicht.
- Hub mit SPIKE-3-Firmware

## Starten

```sh
npm start        # oder: python3 -m http.server 8000
```

Dann <http://localhost:8000> öffnen. `index.html` direkt doppelklicken reicht nicht.
Alternativ lässt sich der Ordner ohne Build-Schritt über GitHub Pages hosten.

Zum Verbinden die Bluetooth-Taste am Hub drücken (er blinkt), dann **Hub verbinden** klicken.
Der Hub darf nicht gleichzeitig mit der offiziellen App verbunden sein.

## Tastenkürzel

| Taste | Aktion |
| --- | --- |
| Strg/Cmd + Enter | Ausführen |
| Strg/Cmd + . | Stopp |
| Strg/Cmd + S | Als Datei speichern |
| Strg/Cmd + / | Zeilen auskommentieren |

## Tests

```sh
npm test
```

## Quellen

Protokoll: [LEGO spike-prime-docs](https://github.com/LEGO/spike-prime-docs).
Kodierung und Prüfsumme in `js/protocol.js` sowie ein Testvektor sind daraus übernommen
(Apache License 2.0, Copyright 2024 The LEGO Group).
