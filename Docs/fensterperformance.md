# Fensterbewegung und Größenänderungen unter Windows

Am 5. Dezember 2026 ließ sich das Stocken mit 200 gespeicherten Test-Repositories und einer laufenden Speicherprüfung reproduzieren. Beim Verbreitern der lokalen Repository-Liste blieb der dargestellte Inhalt vor dem Umbau in den fünf Läufen jeweils 80 bis 129 ms stehen, während sich der Zeiger weiterbewegte. Nach dem Umbau erkannte die Aufnahme in diesen fünf Läufen keinen solchen Stillstand.

## Vergleich unter Last

Für jede Ansicht wurden fünf Paare mit identischer Geste und wechselnder Reihenfolge gemessen. Die ersten drei Messspalten zeigen in physischen Pixeln, wie weit die sichtbare Fensterkante dem Mauszeiger oder der Inhalt der Fensterkante hinterherlief. Angegeben ist der Median der fünf 95. Perzentile. Die letzte Spalte zeigt den Median der längsten Inhaltspause je Lauf.

Für alle 192 ausgewerteten Gesten stehen auch der typische Abstand zur Maus (50. Perzentil), die längsten Stillstände und der zeitliche Versatz beim Richtungswechsel zur Verfügung. Ein positiver Wert beim Richtungswechsel bedeutet, dass der Inhalt seinen Umkehrpunkt nach der Fensterkante erreichte. [Einzelmessungen als CSV](fensterperformance-messwerte.csv)

| Ansicht             | Fenster verschieben, Kante zum Zeiger | Breite ändern, Kante zum Zeiger | Breite ändern, Inhalt zur Kante |      Längste Inhaltspause |
| ------------------- | ------------------------------------: | ------------------------------: | ------------------------------: | ------------------------: |
| Lokale Repositories |                         15,3 → 4,3 px |                   14,4 → 2,0 px |                   15,6 → 3,0 px |   99,9 ms → keine erkannt |
| Repository-Verlauf  |                         10,5 → 5,0 px |                    7,3 → 2,0 px |                    6,0 → 4,0 px | 40,9 ms → keine im Median |
| Einstellungen       |                         12,6 → 5,6 px |                    8,5 → 2,0 px |                    7,0 → 3,0 px |   50,5 ms → keine erkannt |

Beim Richtungswechsel sank die Verzögerung zwischen Kante und Inhalt in der lokalen Liste von rund 50 auf 10 ms und im Verlauf von 29 auf 10 ms. Für die Einstellungen lag sie in beiden Ständen bei rund 10 ms. Auch der typische Abstand zwischen Maus und Kante beim Verbreitern sank in der lokalen Liste von 6,5 auf 1,5 px. In zwei korrigierten Verlaufsläufen blieb der Inhalt noch für etwa ein Bild stehen. Beim Verschieben der Einstellungen verbesserten sich vier von fünf Paaren.

## Wo die Zeit verloren ging

- **Hintergrundprozesse.** Die Speicherprüfung startete aus dem Electron-Hauptprozess Hilfsprozesse für die Erreichbarkeit von Repositories und die Bestandsaufnahme der Wiederherstellungsdaten. Derselbe Thread verarbeitet die native Fenstergeste. Im Verlauf wurden vor dem Umbau 166 solcher Starts im mittleren Abschnitt der zehn gemessenen Gesten aufgezeichnet, danach keiner. Neue Prüfungen warten jetzt bis zum Loslassen oder Schließen des Fensters. Bereits gestartete Prüfungen können fertiglaufen. Die Gegenprobe mit regelmäßig angefordertem `git log` zeigte, dass der vorhandene Git-Scheduler neue Git-Leseprozesse während der Geste bereits zurückhielt.
- **Vorschau-Cache.** Beim Speichern eines Stapels las die App das Cache-Verzeichnis für jeden Eintrag erneut und prüfte bestehende Dateien synchron. Bei 366 vorhandenen Testdateien und zwölf zusätzlichen Vorschauen sank die Zahl der Verzeichnisauflistungen von 13 auf 1 und die der synchronen JSON-Dateilesevorgänge von 4.836 auf 0. Beide Stände hinterließen 378 Dateien. Die App ermittelt die Größen jetzt einmal pro Stapel asynchron. Bevor sie eine Datei ersetzt oder zur Größenbegrenzung entfernt, prüft sie deren Format. Unbekannte Formate zählen zum Limit und bleiben erhalten.
- **Lange Listen.** Mit 200 Hosting-Einträgen wurde das Layout auch für Zeilen außerhalb des sichtbaren Ausschnitts neu berechnet. In einer eigenen Gegenprobe mit einem lokalen Repository sank der Abstand zwischen Inhalt und Kante beim Skalieren von 10,0 auf 3,6 px. Alle fünf Paare verbesserten sich. Lokale Liste und Hosting lassen den Browser die Arbeit an nicht sichtbaren Karten jetzt während der Größenänderung aufschieben. Nach 150 ms ohne weiteres Größenereignis berechnet der Browser wieder das vollständige Layout.

## Gegenprobe auf allen sechs Seiten

Für diesen Vergleich war ein Test-Repository geöffnet und es lief keine eigens angestoßene Speicherprüfung. Jede Tabellenzelle enthält drei Werte in Pixeln. Sie stehen der Reihe nach für **Kante beim Verschieben / Kante beim Verbreitern / Inhalt beim Verbreitern**, jeweils als 95. Perzentil. Die Ausgangswerte stammen aus drei Messläufen je Geste, die Kontrollwerte aus je einem Lauf nach dem Aufwärmen. Einzelne Unterschiede um ein Bild sind bei diesem kleinen Vergleich nicht belastbar.

| Ansicht             | Installierte 3.3.2 vorher | Entwicklungs-App vorher | Windows-Paket nachher | Entwicklungs-App nachher |
| ------------------- | ------------------------: | ----------------------: | --------------------: | -----------------------: |
| Verlauf             |             3,5 / 2,5 / 3 |               3 / 2 / 3 |           3,6 / 2 / 3 |                3 / 2 / 5 |
| Hosting             |                 3 / 2 / 3 |             4 / 2,5 / 3 |             3 / 2 / 3 |                3 / 2 / 3 |
| Lokale Repositories |                 3 / 2 / 3 |               3 / 2 / 3 |             3 / 2 / 3 |                4 / 2 / 3 |
| Statistik           |               4,5 / 3 / 4 |           3,3 / 2,5 / 3 |             3 / 2 / 5 |                3 / 2 / 3 |
| Projektplanung      |               3,5 / 2 / 3 |               4 / 2 / 3 |           3 / 2,6 / 3 |                3 / 2 / 3 |
| Einstellungen       |                 3 / 2 / 3 |               3 / 2 / 3 |             4 / 2 / 3 |                5 / 2 / 3 |

Ein einfaches Electron-Referenzfenster kam auf 3,0 px beim Verschieben und 2,3 px beim Verbreitern. Die Einstellungen ohne geöffnetes Repository lagen bei 3,0 und 2,0 px. Im zusätzlichen Entwicklungs-Test mit angedockten Entwicklerwerkzeugen lag der Inhaltsversatz im Verlauf bei 8,5 px. Alle Tabellenwerte wurden mit geschlossenen Entwicklerwerkzeugen erhoben.

## Versuchsaufbau und Bedienprüfung

- Windows, Electron 43.8.3, Hauptmonitor mit 3440 × 1440 Pixeln, 100 Hz und 100 % Skalierung. Ausgangsgröße des Fensters war 1350 × 800 Pixel. Die Maus zog an der Titelleiste oder am rechten Rand über 104 Pixel hin und zurück, zusammen in 1,12 s. Als alter Quellstand diente `1c7d953d`. Die installierte Ausgabe und das separat erzeugte Windows-Paket wurden mit ihren jeweiligen ausführbaren Dateien gestartet.
- Die Messung erfasste den Desktop ungefähr alle 10 ms und las die Zeigerposition unmittelbar vor und nach jedem Bild. Ein zuvor kalibriertes Merkmal der Titelleiste lieferte die Lage der sichtbaren Kante. Ein zweites, an der rechten Seite der jeweiligen Ansicht ausgerichtetes Merkmal lieferte die Lage des Inhalts. Als Stillstand zählte eine unveränderte Bildposition bei mehr als zwei Pixeln Zeigerbewegung. Kürzere Verzögerungen können unter der Auflösung liegen. Ein Verlaufspaar mit nicht zuverlässig erkennbarem Bildmerkmal wurde wiederholt.
- Die Profile und Repositories waren eigens für die Messung angelegt. Der Verlauf enthielt 600 Commits. Von 600 versionierten Dateien waren 125 lokal geändert. Der Lastvergleich startete die lesende Speicherprüfung ausdrücklich. Ob beim Arbeiten mit einem persönlichen Profil dieselbe Hintergrundlast auftritt, hängt vom jeweiligen Zustand ab.
- Beide Kataloge wurden bei 790, 1120 und 1380 Pixeln Breite mit 200 unterschiedlich langen Einträgen geprüft. Am Anfang, in der Mitte, am Ende und nach der Rückkehr zum Anfang stimmten Scrollhöhe und sichtbare Zeile in allen 24 Vergleichen überein. In allen sechs Kombinationen blieb der Tastaturfokus auf derselben Schaltfläche. Die Bildausschnitte der fokussierten Zeile stimmten nach Ende der Größenänderung pixelgenau überein.
