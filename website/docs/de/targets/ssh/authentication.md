---
sidebar_position: 2
title: "SSH-Authentifizierung"
description: "Schlüssel, Agents, Passwörter und strikte Host-Vertrauensstellung über den gemeinsamen Xec-SSH-Verbindungsvertrag konfigurieren."
slug: "/de/docs/targets/ssh/authentication"
locale: "de"
canonicalId: "targets/ssh/authentication"
canonicalSha256: "58ff14a24982d742"
---

# SSH-Authentifizierung {#ssh-authentication}

## Überblick {#overview}

Die veröffentlichte API von Xec 0.13.0 verwendet ein einheitliches `SSHConnectionConfig` aus `@xec-sh/ssh`.
Core akzeptiert diese Verbindungsrichtlinie in `$.ssh(...)`. Die Authentifizierung kann
den Inhalt oder Pfad eines privaten Schlüssels, ein Passwort, einen Agent oder einen Keyboard-Interactive-Handler
nutzen. Die Host-Authentifizierung ist eine separate Anforderung und erzwingt standardmäßig eine strikte
Überprüfung bekannter Hosts.

## Authentifizierung mit privatem Schlüssel {#private-key-authentication}

`privateKey` enthält den Schlüssel selbst, während `privateKeyPath` eine Datei angibt. Geben Sie nur eines
dieser Felder an, nicht beide. Dateisystem-APIs erweitern `~` nicht; erstellen Sie einen absoluten,
auf das Home-Verzeichnis bezogenen Pfad:

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
    passphrase: process.env.SSH_KEY_PASSPHRASE,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

OpenSSH-Container und unverschlüsselte PEM-Schlüssel verwenden denselben Decoder für Validierung
und Authentifizierung. Verschlüsseltes PEM/PKCS8 wird vor dem nativen Parsen abgewiesen; verwenden Sie
stattdessen einen geschützten verschlüsselten OpenSSH-Schlüssel oder einen SSH-Agent. Die unterstützten Algorithmen sowie Größen- und Aufwandsgrenzen sind unter
[Vertrauen und Kryptografie](../../ssh/security.md#keys-and-signing) dokumentiert. PuTTY-PPK- und
veraltete DSA-Schlüssel werden abgewiesen.

### Schlüssel vor der Verwendung validieren {#validating-a-key-before-use}

Verwenden Sie das SSH-Paket, wenn ein Einstellungsformular oder Provisioning-Tool eine Prüfung
vor dem Verbindungsaufbau benötigt. Die Validierung authentifiziert weder einen Host noch autorisiert sie die Verwendung
eines Schlüssels.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SSHKeyValidator } from '@xec-sh/ssh';

const keyPath = join(homedir(), '.ssh', 'id_ed25519');
const result = await SSHKeyValidator.validateKeyFile(keyPath);
if (!result.isValid) throw new Error(result.issues.join('; '));

const access = await SSHKeyValidator.checkKeyFilePermissions(keyPath);
if (!access.isSecure) throw new Error(access.issues.join('; '));
```

`validatePrivateKey` und `validatePublicKey` arbeiten asynchron und dekodieren echtes
Schlüsselmaterial. `validateSSHOptions` prüft Verbindungseingaben und das Vorhandensein
einer expliziten Authentifizierungsmethode. Die Authentifizierung parst einen Schlüssel genau einmal; der Pool
parst ihn nicht erneut separat, bevor er an die Transportschicht übergeben wird.

Die Berechtigungsprüfung ist unabhängig von der kryptografischen Validierung. POSIX-Prüfungen
weisen Gruppen-/Fremdzugriffe ab und verlangen eine vom Eigentümer lesbare reguläre Datei. Windows-ACL-Schutz
erfordert eine plattformspezifische Prüfung und wird vom POSIX-Helfer als nicht unterstützt
gemeldet.

## Passwort-Authentifizierung {#password-authentication}

Verlangen Sie die Anmeldeinformation vor dem Erstellen des Ziels und halten Sie sie aus
Befehlsargumenten und Diagnosen heraus:

```typescript
import { $ } from '@xec-sh/core';

const password = process.env.SSH_PASSWORD;
if (!password) throw new Error('Provide SSH_PASSWORD through the credential provider');
try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    password,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

Für einen Agent geben Sie dessen Socket-Pfad oder eine typisierte `SSHAgent`-Implementierung an.
Das Weiterleiten eines Agents gewährt der Gegenseite Zugriff auf dessen Signaturfähigkeit;
aktivieren Sie `agentForward` nur für ein beabsichtigtes Ziel. `authHandler` steuert eine
explizite Authentifizierungssequenz; `tryKeyboard` und `onKeyboardInteractive`
behandeln interaktive Abfragen.

## Überprüfung des Hostschlüssels {#host-key-verification}

| Konfiguration | Wirkung |
| --- | --- |
| `hostKeyChecking: 'strict'` | Standard: unbekannten, geänderten oder widerrufenen Schlüssel abweisen |
| `hostKeyChecking: 'accept-new'` | Unbekannten Schlüssel explizit erfassen; Änderungen und Widerrufe abweisen |
| `hostKeyChecking: 'off'` | Host-Authentifizierung explizit deaktivieren |
| `expectedHostFingerprint` | Unabhängig verifizierten SHA256-Fingerabdruck verlangen |
| `hostVerifier` | Anwendungsseitigen Boolean-/Promise-Verifier für Rohschlüssel anwenden |

Setzen Sie `knownHostsPath` für eine explizite Vertrauensdatei; andernfalls verwendet der Client
`~/.ssh/known_hosts`. Kombinieren Sie kein Pinning mit einem benutzerdefinierten Verifier. Die veraltete
Option `hostHash` wird abgewiesen. Algorithmuseinschränkungen werden unterstützt, können jedoch
keine Algorithmen aktivieren, die von der Laufzeit- oder Paketrichtlinie nicht unterstützt werden.

Eine Authentifizierungs- oder Hostschlüssel-Abweisung wird nicht automatisch erneut versucht. Ein neuer
Schlüssel, der über `probeHostKey` beobachtet wird, gilt bis zur unabhängigen Verifizierung als nicht vertrauenswürdig.
Informationen zur Wiederherstellung bei Erstschreibvorgängen und zum Widerrufsverhalten finden Sie unter
[Host-Vertrauen](../../ssh/security.md#host-trust).

## Bewährte Sicherheitspraktiken {#security-best-practices}

Stellen Sie das Host-Vertrauen vor Produktivverbindungen her. Bewahren Sie private Schlüssel und
Passwörter in einem geeigneten Anmeldeinformationsspeicher auf. Bevorzugen Sie einen Agent oder Schlüssel mit
den minimal erforderlichen Rechten. Vermeiden Sie Agent-Forwarding, wenn die Remote-Operation
eine dedizierte Anmeldeinformation verwenden kann.

Eine Schlüsselrotation ändert die Authentifizierungsidentität des Pools. Das Host-Vertrauen wird erneut geprüft,
bevor eine zwischengespeicherte Verbindung erneut ausgeliehen wird, aktive Sitzungen werden durch eine Dateiänderung
jedoch nicht remote widerrufen. Beenden Sie solche Sitzungen gemäß der
Autorisierungsrichtlinie der Anwendung.

SSH-Login und `sudo` bilden getrennte Grenzen: Die Übergabe von sudo-Anmeldeinformationen ist unter
[Sudo-Sicherheit](./sudo-security.md) beschrieben.

## Weiterführende Dokumentation {#related-documentation}

- [SSH-Bibliothek](../../ssh/overview.md)
- [Verbindungskonfiguration](./connection-config.md)
- [Interaktive Shells und Host-Pins](./interactive-shell.md)
- [Vertrauen und Kryptografie](../../ssh/security.md)
