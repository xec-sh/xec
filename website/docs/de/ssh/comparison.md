---
title: "Vergleich mit ssh2"
description: "Ein evidenzbasierter Vergleich von @xec-sh/ssh und ssh2 1.17.0, einschließlich Sicherheitskorrekturen, API-Änderungen und bewusster Einschränkungen."
slug: "/de/docs/ssh/comparison"
locale: "de"
canonicalId: "ssh/comparison"
canonicalSha256: "9d5d07f6483f149a"
---

# Vergleich mit ssh2 {#compared-with-ssh2}

`@xec-sh/ssh` leitet seine private Wire-Implementierung von
[ssh2 1.17.0](https://github.com/mscdex/ssh2/tree/v1.17.0) ab.
Es kombiniert diese Protokollbasis mit den Verbindungs-, Vertrauens-, Streaming- und
Eigentumsmechanismen, die zuvor innerhalb von Xec Core gepflegt wurden. Der High-Level-Client
behält außerdem die MIT-Attribution für seine [node-ssh-Abstammung](https://github.com/steelbrain/node-ssh) bei.

Der folgende Vergleich bezieht sich auf dieses fixierte Upstream-Release und den in
Entwicklung befindlichen 0.13.0-Quellstand von Xec. Er behauptet nicht, dass
Upstream aufgegeben wurde, dass jeder spätere Upstream-Commit dieselben Defekte
aufweist oder dass Xec ein direkter Drop-in-Ersatz ist.
[PROVENANCE.json](https://github.com/xec-sh/xec/blob/main/packages/ssh/PROVENANCE.json)
dokumentiert den Quellstand und die geprüfte Patch-Historie; Upstream-Hinweise
verbleiben im Paket.

## Architektonische Unterschiede {#architectural-differences}

| Aspekt | ssh2 1.17.0 | @xec-sh/ssh |
| --- | --- | --- |
| Umfang | Client, Server und Hilfs-Agents | Client-Verbindungen, Kanäle, SFTP, Pooling und Weiterleitung |
| Öffentliche API | Event-/Callback-Transport-API; externe TypeScript-Deklarationen | ESM, eigene TypeScript-Verträge, Promise-Operationen und typisierte Streams |
| Host-Vertrauen | Aufrufer stellt Verifizierungsrichtlinie bereit | Striktes `known_hosts` als Standard; expliziter Pin oder eigener Verifier |
| Verbindungen | Aufrufer verwaltet Wiederverwendung und Ausmusterung | Leases, Kapazitätsreservierungen, aktuelles Vertrauen und Schlüsselidentität |
| Remote-Effekte | Anwendung interpretiert Transport-Ereignisse | Explizit unbekannte Ergebnisse; keine automatische Befehlswiederholung |
| Krypto-Auslieferung | Optionale native Bindings und JavaScript-Pfade | Runtime-Kryptografie; eigene OpenSSH-Schlüsselableitung; kein Addon oder Install-Build |
| Algorithmen | Enthält Kompatibilitätsalgorithmen und Kompression | Enge, fähigkeitsgeprüfte Richtlinie; siehe [Aushandlung](./security.md#negotiation) |
| Integration | Konsumenten bauen ihre eigene Ownership-Schicht | Core delegiert SSH-Mechanik an dasselbe eigenständige Paket |

Upstream bietet bereits echtes SSH-Multiplexing, PTYs, SFTP, Forwarding und
Backpressure. Diese Fähigkeiten sind übernommen und angepasst, keine Erfindungen
dieses Forks. Geändert haben sich Eigentümerschaft, unterstützte Richtlinien,
öffentlicher Vertrag und Qualifizierung. Siehe Upstreams [API](https://github.com/mscdex/ssh2/tree/v1.17.0#api)
und [kryptografische Implementierung](https://github.com/mscdex/ssh2/blob/v1.17.0/lib/protocol/crypto.js).

## Konkrete Korrekturen und Prüfungen {#concrete-fixes-and-checks}

Die folgenden Fälle verfügen über spezifische Regressions-Orakel. Ein Upstream-Report
liefert Kontext; eine bestandene Prüfung muss die tatsächliche Implementierung des
Kandidaten testen.

| Grenze | Behobener Fehler | Erforderliches Verhalten |
| --- | --- | --- |
| Kanalöffnung | Paketgröße null kann Sendefortschritt blockieren ([1504](https://github.com/mscdex/ssh2/issues/1504)) | Ungültige Kanalparameter der Gegenstelle ablehnen |
| Empfangsguthaben | Überschüssige Daten können ein Fenster negativ werden lassen ([1505](https://github.com/mscdex/ssh2/issues/1505)) | Überschüssige Bytes vor Zustellung abweisen; gültiges Guthaben wahren |
| Sendeguthaben | Fensteranpassung kann den Protokollbereich überlaufen | Überlauf ablehnen; nutzbares Guthaben nicht aufblähen |
| Geparkte Schreibvorgänge | Das Schließen eines Kanals kann einen wartenden Schreiber unaufgelöst lassen ([1509](https://github.com/mscdex/ssh2/pull/1509)) | Eigene Schreibvorgänge bei endgültigem Schließen abschließen |
| Paketverschlüsselung | Verschachtelte Schreibvorgänge können veränderlichen Nonce-Zustand wiederverwenden ([1523](https://github.com/mscdex/ssh2/pull/1523)) | Nonce-/Zählerzustand vor Callbacks reservieren |
| SFTP-Schließung | Serverseitiges Schließen kann ohne Bestätigung bleiben ([1522](https://github.com/mscdex/ssh2/issues/1522)) | Einmal antworten und ausstehende Operationen abschließen |
| SFTP-Streams | Ausstehendes OPEN/CLOSE und Abbruch können Handles unaufgelöst lassen | Bestätigungs- und Bereinigungseigentum wahren |
| Host-Vertrauen | Zwischengespeicherte Entscheidungen, widerrufene Einträge und First-Use-Wettläufe | Aktuellen Widerruf beachten; First-Use-Schreibvorgänge serialisieren und bestätigen |
| Host-Muster | Backtracking in regulären Ausdrücken kann CPU monopolisieren | Begrenztes Wildcard-Matching |
| Schlüsseldekodierung | PEM-ähnlicher Text kann mit einem gültigen Schlüssel verwechselt werden | Tatsächliches Schlüsselmaterial dekodieren und validieren |
| Agent-Signierung | Übergroße Frames oder abweichende zurückgegebene Algorithmen | Eingabe begrenzen und Signaturvertrag validieren |
| Dispatch | Verlorene Fertigmeldung kann mit sicherem Fehlschlag verwechselt werden | Unbekanntes Ergebnis melden und blinde Wiederholung untersagen |

Nicht alle Zeilen betreffen Upstream-Defekte. Host-Vertrauen, Verbindungs-Leases,
Zugriff auf Schlüsseldateien und Ergebnisklassifizierung korrigieren oder konsolidieren
auch den früheren Wrapper von Xec. Diese Unterscheidung ist wichtig, wenn sowohl
Herkunft als auch Auswirkung bewertet werden.

## Bewusste Kompatibilitätsänderungen {#intentional-compatibility-changes}

Das Paket besitzt keinen öffentlichen `Server`, `HTTPAgent`, `HTTPSAgent`, keine
Pageant-Bridge und keine Cygwin-Bridge. Es behält keine alten Node-Kompatibilitätszweige,
kein PuTTY PPK, keine SHA1-Signaturen, kein DSA, kein CBC/RC4 und keine Kompression.
Es gibt keinen öffentlichen Importpfad in die Wire-Engine.

Einige private Protokolldateien aus Upstream bleiben in JavaScript; öffentliche
API-Deklarationen werden in TypeScript gepflegt. Das Paket wird nicht als
vollständige TypeScript-Neuschreibung bezeichnet. Es hat keine externen
npm-Laufzeitabhängigkeiten. Native IEEE-P1363-Signaturen entfernen die
ASN.1-Abhängigkeit; die schmale, attributierte OpenSSH-bcrypt-Implementierung
verwendet natives SHA512 anstelle von TweetNaCl. Übernommener Quellcode bleibt in
den Lizenz- und Provenance-Dateien dokumentiert.

Ein Server, der einen entfernten Algorithmus voraussetzt, schlägt bei der Aushandlung
fehl. Korrigieren Sie die Richtlinie dieses Servers oder wählen Sie einen anderen
ausdrücklich freigegebenen Client; es gibt keinen stillschweigenden Kompatibilitäts-Fallback.

## Migration einer Anwendung {#migrating-an-application}

| Bisherige Verwendung | Aktuelle API |
| --- | --- |
| `new ssh2.Client()` und `ready`-Callback | `await new SSHClient().connect(config)` |
| Xec `NodeSSH` aus `@xec-sh/core/ssh` | `SSHClient` aus `@xec-sh/ssh` |
| `execCommand(command)` | `exec(command, options)` |
| Low-Level-`cwd` oder argv-Konkatenation | Core `$.ssh(target).cd(path)` und Tagged Templates |
| Rohes Transport-Handle | Typisierte Kanal-/Subsystem-/Weiterleitungsmethoden |
| Verbindungs-Map pro Anwendung | `SSHConnectionPool` und explizite Leases |
| Nur im Root gültiger pnpm-Patch | Eigener Quellcode und das regulär veröffentlichte SSH-Archiv |
| Abgeleiteter Erfolg nach Verbindungsabbruch | Ergebnis prüfen, Remote-Zustand abgleichen, dann entscheiden |

Benutzerdefinierte Host-Verifier erhalten rohe Schlüssel-Bytes und geben ein Boolean
oder ein Promise zurück. Hash-Auswahl und Transport-Callback-Überladungen wurden
entfernt. Übernehmen Sie nicht `hostVerifier: () => true` aus Bequemlichkeit:
stellen Sie bekannte Hosts oder einen unabhängig verifizierten Pin bereit.

Ohne vergleichbare Messungen wird keine Überlegenheit bei Durchsatz oder Startzeit
behauptet. Weniger Eigentumsschichten und kein nativer Installations-Build sind
strukturelle Änderungen; die tatsächliche Latenz hängt von Runtime, Server und
Arbeitslast ab.

## Verifizierungsgrenzen {#verification-boundaries}

Der Quellcode umfasst native Krypto-/Schlüssel-/Agent-/Protokolltests, eine
unabhängige ssh2-Server-Fixture, Verbindungs- und Abbruchregressionen sowie ein
Packed-Consumer-Gate. Letzteres muss exakt die zu veröffentlichenden Core- und
SSH-Archive installieren, anstatt eine nicht qualifizierte Variante neu zu verpacken.

Runtime-Interoperabilitätsprüfungen und Quelltests ersetzen keine Linux-/Windows-CI
oder die Abnahme des installierten Artefakts. Ein erfolgreiches Release-Gate
qualifiziert genau diese Bytes und Szenarien, nicht jede denkbare Gegenstelle
oder eine Produktionsflotte.

## Siehe auch {#see-also}

- [SSH-Bibliothek](./overview.md)
- [Vertrauen und Kryptografie](./security.md)
- [Kanäle und Dateien](./channels-and-files.md)
- [Verifizierte Releases](../ops/release.md)
