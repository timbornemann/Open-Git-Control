# Zu Open-Git-Control beitragen

Sprache: **Deutsch** | English version: [CONTRIBUTING.md](../../../CONTRIBUTING.md)

Danke, dass du Open-Git-Control verbessern moechtest. Das Projekt freut sich ueber Bug Reports, Feature Requests, Fragen, Dokumentationsverbesserungen, Tests und fokussierte Code-Aenderungen.

## Wie du beitragen kannst

- Nutze die strukturierten GitHub-Formulare fuer Bugs, Feature Requests, Fragen und Dokumentationsmeldungen.
- Suche vor dem Erstellen eines neuen Issues nach bestehenden Issues.
- Halte Pull Requests auf ein Problem oder ein Feature fokussiert.
- Melde Sicherheitsluecken nicht in oeffentlichen Issues. Nutze stattdessen GitHub private vulnerability reporting.

## Entwicklungsumgebung

Voraussetzungen:

- Git ist installiert und im `PATH` verfuegbar
- Node.js 20 und npm
- GitHub CLI (`gh`) nur, wenn du den One-click-GitHub-Login testen willst
- Ollama oder ein Gemini API Key nur, wenn du KI-Funktionen testen willst

Dependencies installieren:

```bash
npm install
```

App im Entwicklungsmodus starten:

```bash
npm run dev
```

Nuetzliche Scripts:

| Script                   | Zweck                                                       |
| ------------------------ | ----------------------------------------------------------- |
| `npm run build:electron` | Electron Main/Preload-Prozess kompilieren                   |
| `npm run build`          | TypeScript, Vite Build und Electron Build ausfuehren        |
| `npm run test`           | Unit Tests ausfuehren                                       |
| `npm run test:coverage`  | Tests mit Coverage-Gates ausfuehren                         |
| `npm run test:ci`        | CI-aehnlichen Compile-, Coverage- und Build-Flow ausfuehren |
| `npm run dist`           | Lokales Paket fuer die aktuelle Plattform bauen             |

## Projektstruktur

- `src/` enthaelt React Renderer, UI-Komponenten, Hooks, Utilities und Renderer-Tests.
- `electron/` enthaelt Electron Main Process, Preload Bridge, Git-/GitHub-Services, Sicherheitslogik und Main-Process-Tests.
- `scripts/` enthaelt Release-, README- und Test-Helfer.
- `.github/workflows/` enthaelt CI- und Release-Automation.
- `Docs/` enthaelt Screenshots fuer die READMEs.

## Die Anwendung übersetzen

Jede Sprache hat einen eigenen Ordner unter `src/locales/`. Um eine vorhandene Übersetzung zu ändern, suche den angezeigten Text im Sprachordner und bearbeite den JSON-Wert. Derselbe Schlüssel im englischen Ordner liefert den Kontext.

| Datei           | Inhalt                                                            |
| --------------- | ----------------------------------------------------------------- |
| `common.json`   | Gemeinsame Beschriftungen, Einstellungen und bestehende Meldungen |
| `ui.json`       | Ansichten, Dialoge, Tooltips und zugängliche Beschriftungen       |
| `utils.json`    | Berichte, Erklärungen und generierte Prompts                      |
| `native.json`   | Desktop-Dialoge, Tastenkürzel und Anwendungsmeldungen             |
| `tutorial.json` | Lektionen, Schritte, Suchbegriffe und lokalisierte Übungsdaten    |
| `practice.json` | Meldungen des simulierten Tutorial-Arbeitsbereichs                |
| `recovery.json` | Das eigenständige Wiederherstellungsprogramm                      |

1. Kopiere für eine neue Sprache `src/locales/en/` in einen benachbarten Ordner mit dem gewünschten Sprachcode. Trage Code, Eigenname und Formatierungs-Locale in `src/locales/languages.json` ein.
2. Übersetze die Werte. Benannte Platzhalter wie `{branch}` und `{count}` kannst du im Satz verschieben. `$plural` benennt die Zahl, die über die Wortform entscheidet. Hinterlege `other` sowie die Formen deiner Sprache, beispielsweise `one`, `few` oder `many`. Stimme in Tutorials die Übungseingaben, erwarteten Ergebnisse und Anweisungen aufeinander ab. Auch Leerzeichen und Zeilenumbrüche können dort wichtig sein.
3. Führe nach der Registrierung `npm run i18n:generate` aus und übernimm die erzeugten Importe und Ressourcen für die Verknüpfungen des Wiederherstellungsprogramms. `npm run i18n:check` prüft die Katalogstruktur, Platzhalter und direkt verwendeten Schlüssel. Es meldet auch fest eingetragene Texte in JSX-Beschriftungen und Benachrichtigungen. Mit `npm run build` und `npm test` prüfst du die Anwendung.

Ergänze für einen neuen Oberflächentext denselben Schlüssel in der `ui.json` jeder installierten Sprache. Der Aufruf kann beispielsweise `t('ui.repository.openBranch', { branch })` lauten. Verwende für Meldungen aus dem Electron-Hauptprozess `NativeMessageError` und für gemeinsam genutzte Funktionen `UtilityError`. So kann die Oberfläche die Meldung anhand ihres Schlüssels und ihrer Platzhalter in der aktiven Sprache ausgeben. Kennungen, Befehle, Nutzereingaben und Ausgaben externer Werkzeuge behalten ihren Wortlaut.

## Pull-Request-Ablauf

1. Erstelle einen Branch vom Default Branch.
2. Mache die kleinste sinnvolle Aenderung.
3. Fuege Tests hinzu oder passe sie an, wenn sich Verhalten aendert.
4. Aktualisiere englische und deutsche Dokumentation, wenn sich nutzerseitiges Verhalten oder Setup aendert.
5. Fuehre die passenden Checks lokal aus.
6. Oeffne einen Pull Request und fuelle das Template aus.

Commit Messages sollten zum bestehenden Stil im Repository passen, zum Beispiel:

- `feat(scope): add new behavior`
- `fix(scope): correct broken behavior`
- `docs(scope): update documentation`
- `test(scope): cover behavior`
- `chore(scope): maintain project setup`

## Test-Erwartungen

- Fuer App-Verhaltensaenderungen mindestens `npm run test` und passende fokussierte Tests ausfuehren.
- Fuer Aenderungen an gemeinsam genutzter Electron-, Git-, GitHub-, Security-, Parsing- oder Settings-Logik nach Moeglichkeit `npm run test:coverage` oder `npm run test:ci` ausfuehren.
- Fuer reine Dokumentations- oder GitHub-Template-Aenderungen sind App-Tests nicht noetig, aber Links und YAML-Syntax sollten geprueft werden.
- Falls ein relevanter Check nicht ausgefuehrt werden konnte, erklaere das im Pull Request.

## UI- und Dokumentationsaenderungen

- Halte dich an den bestehenden UI-Stil und die vorhandenen Interaktionsmuster.
- Fuege Screenshots oder kurze Screen Recordings fuer sichtbare UI-Aenderungen hinzu.
- Halte englische und deutsche Dokumentation fuer nutzerseitige Aenderungen synchron.
- Bearbeite generierte Release-Download-Links nicht von Hand, ausser du aktualisierst bewusst Release-Dokumentation. Der Release-Workflow aktualisiert sie automatisch.

## Sicherheit

Oeffne keine oeffentlichen Issues fuer Sicherheitsluecken, geleakte Secrets oder Umgehungen sicherheitsrelevanter Ablaeufe. Nutze GitHub private vulnerability reporting wie in [sicherheit.md](sicherheit.md) beschrieben.

## Lizenz

Mit deinem Beitrag stimmst du zu, dass er unter derselben Lizenz wie das Projekt steht: GNU General Public License v3.0.
