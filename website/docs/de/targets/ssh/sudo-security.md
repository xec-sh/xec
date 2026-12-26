---
sidebar_position: 6
title: "Sichere Sudo-Passwortverwaltung"
description: "Wie der SSH-Adapter Sudo-Passwörter übermittelt und welche realen Sicherheitseigenschaften jede Methode hat"
slug: "/de/docs/targets/ssh/sudo-security"
locale: "de"
canonicalId: "targets/ssh/sudo-security"
canonicalSha256: "d11210b407d06d3a"
---

# Sichere Sudo-Passwortverwaltung {#secure-sudo-password-handling}

## Übersicht {#overview}

Das Setzen von `sudo` bei einem SSH-Befehl umschließt den *gesamten* Befehl mit `sudo` (oder `sudo -u <user>`) — schreiben Sie `sudo` nicht selbst in den Befehlsstring und übergeben Sie den Befehl nicht als separates Argument an `$.ssh()`: Das Ziel ist das einzige Argument, das `$.ssh()` entgegennimmt, und der Befehl stammt aus dem Tagged-Template.

```typescript
await $.ssh({
  host: 'server.example.com',
  username: 'user',
  sudo: {
    enabled: true,
    password: process.env['SUDO_PASSWORD'],
    passwordMethod: 'secure',
  },
})`apt-get update`;
```

`sudo` kann nur beim initialen Aufruf von `$.ssh({...})` (der Objektform) gesetzt werden — es gibt keine `.sudo(...)`-Kettenmethode, um es nachträglich wie `.env()` oder `.timeout()` hinzuzufügen, und die String-Kurzform (`$.ssh('user@host')`) bietet keinen Platz dafür.

## Passwort-Methoden {#password-methods}

`sudo.passwordMethod` legt fest, wie das Passwort `sudo` auf dem entfernten Host erreicht. Reales Verhalten, verifiziert anhand von `packages/core/src/adapters/ssh/index.ts`:

### `'secure'` (empfohlen) {#secure-recommended}

Schreibt ein einmaliges Askpass-Skript über ein Heredoc nach `/tmp/.xec-askpass-<random>` auf dem **entfernten** Host, setzt `chmod 700` darauf, führt den Befehl über `SUDO_ASKPASS=<path> sudo -A` aus, entfernt das Skript anschließend und bewahrt den echten Exit-Code des Befehls — alles in einem einzigen Round-Trip. Das Passwort erscheint auf dem entfernten Host niemals in der `ps`/Prozesslisten-Ausgabe.

```typescript
await $.ssh({ host: 'server.example.com', username: 'deploy', sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' } })`systemctl restart nginx`;
```

### `'stdin'` (Standard, wenn ein Passwort gesetzt ist) {#stdin-default-when-a-password-is-set}

Leitet das Passwort an `sudo -S` mit `printf` weiter: `printf '%s\n' <password> | sudo -S sh -c '<command>'`. Der Adapter protokolliert ein `console.warn` und empfiehlt stattdessen `'secure'`. Das Passwort ist in den entfernten Shell-Befehl eingebettet. Bevorzugen Sie `secure` für die Passwortübermittlung.

### `'echo'` {#echo}

In der aktuellen Implementierung führt dies exakt denselben `printf ... | sudo -S`-Pfad aus wie `'stdin'` — zwischen beiden gibt es keinen Verhaltensunterschied. Es existiert nur als akzeptierter Wert für Abwärtskompatibilität; bevorzugen Sie `'stdin'` oder besser `'secure'`.

### `'askpass'` {#askpass}

Verwendet dasselbe private, randomisierte Askpass-Skript und denselben Bereinigungspfad wie `'secure'`.

### Kein `password` gesetzt {#no-password-set}

Wenn `sudo.enabled` auf `true` steht, aber kein `password` angegeben ist, läuft der Befehl als einfaches `sudo sh -c '<command>'` ganz ohne Passwortübermittlung. Dies gelingt nur, wenn das Konto auf dem Ziel über `NOPASSWD`-Sudo-Rechte verfügt, da es auf einem SSH-Exec-Kanal kein interaktives Terminal gibt, auf dem `sudo` abfragen könnte.

## Ausführen als bestimmter Benutzer {#running-as-a-specific-user}

```typescript
await $.ssh({
  host: 'db.example.com', username: 'deploy',
  sudo: { enabled: true, user: 'postgres', password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' },
})`psql --version`;
```

erzeugt `sudo -u postgres sh -c '<command>'`. Der Benutzername wird gegen `[A-Za-z0-9._][A-Za-z0-9._-]*` (maximal 32 Zeichen) validiert, bevor er die entfernte Befehlszeile erreicht — ein Wert wie `root; rm -rf /` wird direkt abgelehnt, statt maskiert zu werden und stillschweigend fehlzuschlagen.

## Standard für jeden Befehl festlegen {#setting-a-default-for-every-command}

Um `sudo` nicht bei jedem Aufruf wiederholen zu müssen, konfigurieren Sie es einmalig am Adapter statt pro Befehl:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      sudo: { enabled: false, method: 'secure-askpass' }, // per-command sudo.enabled still overrides this
    },
  },
});
```

Auf dieser Ebene der Adapter-Konfiguration heißt das Feld `method` (nicht `passwordMethod`), und es akzeptiert zusätzlich `'secure-askpass'` als Alias für `'secure'` — beide nehmen denselben oben beschriebenen Codepfad. Der befehlsbezogene Typ `sudo.passwordMethod` stellt nur `'secure'` bereit.

## `SecurePasswordHandler` {#securepasswordhandler}

`SecurePasswordHandler` (`packages/core/src/adapters/ssh/secure-password.ts`) ist ein allgemeiner In-Memory-Speicher für Zugangsdaten: Er verschlüsselt übergebene Werte mit AES-256-GCM, kann ein *lokales* Askpass-Skript schreiben und überschreibt seine Puffer bei `dispose()` mit Nullen. Er ist **nicht** das, was das entfernte Askpass-Skript für die oben beschriebene `'secure'`-SSH-Sudo-Methode erstellt — diese Methode konstruiert ihr Skript direkt auf dem entfernten Host per Shell-Heredoc. `sudo.secureHandler` akzeptiert aus Gründen der Vorwärtskompatibilität eine `SecurePasswordHandler`-Instanz, aber das Bereitstellen einer solchen hat derzeit keine Auswirkung auf das SSH-Sudo-Verhalten.

Seine reale, funktionierende API:

```typescript
import { SecurePasswordHandler } from '@xec-sh/core';

const handler = new SecurePasswordHandler();
handler.storePassword('id', 'secret');
const value = handler.retrievePassword('id'); // 'secret'
await handler.cleanup(); // wipes memory and any local temp files it created
```

Ebenfalls verfügbar: statisches `SecurePasswordHandler.maskPassword(command, password)` zum Bereinigen eines Passworts aus einem String vor dem Logging sowie die statischen Helfer `generatePassword(length?)` / `validatePassword(password)`. Es gibt keine Methoden `getPassword(service)`, `promptPassword()` oder Schlüsselbund-Integration — es liest nicht aus einer interaktiven Sitzung und fordert auch keine Eingaben ab.

## Sicherheitsüberlegungen {#security-considerations}

1. Sichtbarkeit in der Prozessliste: `'stdin'`/`'echo'` legen das Passwort während der Pipe kurzzeitig für alles offen, was die entfernte Prozesstabelle lesen kann; `'secure'` tut dies nicht.
2. Shell-Verlauf: Keine dieser Methoden schreibt das Passwort in die Verlaufsdatei der entfernten Shell, da es über eine Pipe übergeben oder aus einem Skript gelesen wird, statt als Befehlsargument getippt zu werden.
3. Bereinigung: `'secure'` entfernt sein temporäres Skript bedingungslos, auch wenn der umschlossene Befehl fehlschlägt.
4. Bevorzugen Sie für vollständig automatisierte Szenarien SSH-Schlüssel zusammen mit `NOPASSWD`-Sudoers-Einträgen, statt überhaupt ein Sudo-Passwort zu übergeben.

## Fehlerbehebung {#troubleshooting}

- **"sudo: no askpass program specified"** — prüfen Sie, ob das entfernte Konto sein privates temporäres Askpass-Skript erstellen und ausführen kann.
- **Befehl scheint erfolgreich zu sein, hat aber nichts bewirkt** — prüfen Sie, ob der Befehl nicht selbst mit `sudo` beginnt; das Umschließen eines bereits mit `sudo` versehenen Befehls führt `sudo sh -c 'sudo …'` aus, was typischerweise trotzdem funktioniert, aber nicht beabsichtigt ist und den Passwortabfragepfad verdoppelt.
- **Funktioniert interaktiv über `ssh`, schlägt aber über Xec fehl** — Sudo-Befehle laufen hier über einen nicht-interaktiven Exec-Kanal; alles, was auf ein TTY angewiesen ist (eine interaktive Passwortabfrage oder `sudo`-Richtlinien, die eines verlangen), benötigt `passwordMethod: 'secure'` oder einen `NOPASSWD`-Eintrag statt eines einfachen Passworts.

## Siehe auch {#see-also}

- [SSH-Übersicht](./overview.md) - das Feld `sudo` im Kontext
- [Authentifizierung](./authentication.md) - Zugangsdaten auf Verbindungsebene (ein anderes Thema als das Sudo-Passwort)
- [Verbindungskonfiguration](./connection-config.md) - adapterweite Konfiguration über `configure()`
