---
title: "Windows und plattformübergreifende Skripte"
description: "Was auf jedem Betriebssystem identisch funktioniert, was nicht und wie man Befehle schreibt, die überall bestehen"
slug: "/de/docs/targets/local/cross-platform"
locale: "de"
canonicalId: "targets/local/cross-platform"
canonicalSha256: "114d706312e3c9ee"
---

# Windows und plattformübergreifende Skripte {#windows-and-cross-platform-scripts}

Xec läuft unter Linux, macOS und Windows, und seine Unit-Test-Suite läuft in der CI auch unter Windows. Diese Seite zieht die Grenze zwischen dem, was dadurch garantiert wird, und dem, was nicht garantiert werden kann.

Die Kurzfassung: **Xec vereinheitlicht Befehlsergebnisse, Quoting und Lebenszyklus, während die Shell-Syntax der jeweils gewählten Shell folgt.** Ein Skript, das Befehle als Programme mit Argumenten behandelt, ist portabel. Eines, das Shell-Syntax schreibt, ist nur so portabel wie diese Syntax.

## Was auf jeder Plattform identisch ist {#what-is-identical-on-every-platform}

Dies ist Xecs eigenes Verhalten, und es variiert nicht:

| | |
|---|---|
| **Maskierung (Escaping)** | Ein interpolierter Wert erreicht den Befehl als genau ein Argument, unabhängig von seinem Inhalt – gequotet für die Shell, die ihn parsen wird, welche auch immer das ist. |
| **Pfade** | `cd`, `cwd` und jede Pfadoption setzen sich über `path.resolve` zusammen, sodass ein Laufwerksbuchstabe dort erscheint, wo die Plattform einen hat. |
| **`glob`** | Liefert überall `/`-getrennte Pfade zurück, sodass Ergebnisse verglichen und wieder in Muster eingespeist werden können. Ein einzelnes `*` überschreitet niemals eine Verzeichnisgrenze. |
| **`lines()` und Zeileniteration** | Eine Zeile endet mit `\n` oder `\r\n`; das Zeilenendezeichen ist niemals Teil der Zeile. |
| **Timeouts und `.kill()`** | Beenden den Prozess und alles, was er gestartet hat – eine Prozessgruppe unter POSIX, `taskkill /t` unter Windows. |
| **Streams** | `stdout`, `stderr`, `buffer()` und asynchrone Iteration liefern exakt dieselben Bytes. |
| **Exit-Codes und `ok`** | Ein abgebrochener oder fehlgeschlagener Prozess wird niemals als Erfolg gemeldet. |

## Was die Plattform entscheidet {#what-the-platform-decides}

### Die Shell {#the-shell}

Bei `shell: true` – dem Standard – laufen Befehle unter POSIX über `/bin/sh` und unter Windows über `cmd.exe`. Die Maskierung folgt dieser Wahl: Werte werden im Dialekt dieser Shell gequotet, sodass der Schutz immer zum Parser passt.

Geben Sie eine andere Shell an, und beide folgen ihr:

```javascript
const pattern = 'error';
const file = 'app.log';

// bash on Windows (Git Bash, WSL), with POSIX quoting to match
await $.with({ shell: 'bash' })`grep ${pattern} ${file}`;
```

Xec sucht unter Windows nicht eigenmächtig nach `bash`. Eine Shell anhand dessen auszuwählen, was zufällig installiert ist, würde bedeuten, dass sich dieselbe Maschine vor und nach der Installation von Git unterschiedlich verhält – daher bleibt der Standard die plattformeigene Shell, und ein Wechsel erfolgt explizit.

### Was die Shell mit Ihrem Befehl macht {#what-the-shell-does-with-your-command}

Hier endet die Portabilität, und keine noch so sorgfältige Maskierung ändert etwas daran:

```javascript
// cmd.exe prints the quotes; its echo does not strip them
await $`echo ${'hello world'}`;   // POSIX: hello world   cmd: "hello world"

// Variable references are spelled differently
await $`echo $HOME`;              // POSIX: expands        cmd: literal $HOME

// Separators, subshells, redirection to a file descriptor
await $`a && b`;                  // sh and cmd.exe support &&
await $`( a; b ) & c`;            // POSIX only

// And the tools themselves
await $`sleep 1`;                 // absent from Windows unless Git Bash is installed
await $`cat f | grep x | tr a-z A-Z`;
```

Zugriffsmodus-Bits (`chmod`) und POSIX-Signale fallen in dieselbe Kategorie. Windows kennt keines von beiden: `.kill('SIGKILL')` beendet den Prozess und meldet einen gewöhnlichen Exit-Code ungleich null ohne `signal`-Feld, weil es kein Signal zu melden gibt.

## Befehle schreiben, die auf beiden Plattformen funktionieren {#writing-commands-that-work-on-both}

### Werte als Argumente übergeben, nicht als Shell-Text {#pass-values-as-arguments-not-as-shell-text}

Das ist die gesamte Technik. Ein Programm und seine Argumente sind portabel; ein Shell-Ausdruck ist es nicht.

```javascript
const outputPath = 'report.txt';

// Portable — the value is an argument, escaped for whichever shell runs it
await $`node scripts/report.js ${outputPath}`;

// Not portable — `>` and `$HOME` are the shell's
await $`node scripts/report.js > $HOME/report.txt`;
```

### Statt Shell-Built-ins die Laufzeitumgebung nutzen {#reach-for-the-runtime-instead-of-shell-built-ins}

Alles, was Sie mit `echo`, `cat`, `printf` oder `test` schreiben würden, hat ein Äquivalent, das sich überall identisch verhält, weil es dasselbe Programm ist:

```javascript
// Instead of `echo "$SOME_VAR"`
const value = (await $`node -e ${'process.stdout.write(process.env.SOME_VAR ?? "")'}`).stdout;

// Instead of `test -d path && echo yes`
import { existsSync } from 'node:fs';
if (existsSync('reports')) { /* ... */ }
```

Meistens lautet die Antwort einfach, gar nicht erst eine Shell aufzurufen: `node:fs`, `node:path` und die [Skript-Globals](../../scripting/basics/execution-context.md) decken bereits ab, wofür diese Befehle gedacht waren.

### Oder eine Shell benennen und es ernst meinen {#or-name-a-shell-and-mean-it}

Wenn ein Skript wirklich POSIX-Syntax benötigt, sagen Sie es einmal explizit:

```javascript
const sh = $.with({ shell: 'bash' });

await sh`for f in *.log; do gzip "$f"; done`;
```

Unter Windows setzt dies voraus, dass `bash` vorhanden ist – über Git for Windows oder WSL – und schlägt eindeutig fehl, falls nicht, was besser ist als ein stillschweigend abweichendes Verhalten.

## Entfernte Ziele sind keine lokalen Ziele {#remote-targets-are-not-local-ones}

Ein SSH-, Docker- oder Kubernetes-Ziel führt Befehle auf dem *entfernten* Host aus, sodass die Shell der Gegenseite zählt, nicht Ihre eigene. Wenn Sie Xec von Windows gegen einen Linux-Server ausführen, erhalten Sie POSIX-Semantik, weil diese am anderen Ende läuft.

## Siehe auch {#see-also}

- [Shell-Konfiguration](./shell-config.md) – Shell auswählen und deaktivieren
- [Template-Literale](../../core/execution-engine/template-literals.md) – Wie Interpolation und Maskierung funktionieren
- [Portable Skripte](../../introduction/portable-scripts.md) – `$target` und Portabilität über Umgebungen hinweg statt zwischen Betriebssystemen
