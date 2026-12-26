---
title: "SSH-Vertrauen und Kryptografie"
description: "Host-Authentifizierung, native Algorithmen, begrenzte Schlüsseldekodierung und die Grenzen lokaler Bereinigung verstehen."
slug: "/de/docs/ssh/security"
locale: "de"
canonicalId: "ssh/security"
canonicalSha256: "86b0473980dfb158"
---

# SSH-Vertrauen und Kryptografie {#ssh-trust-and-cryptography}

SSH-Verschlüsselung authentifiziert einen Server nur dann, wenn sein Schlüssel gegen eine
vertrauenswürdige Quelle geprüft wird. Der Client verwendet standardmäßig eine strikte Host-Verifizierung; das Verbinden mit
einem unbekannten Server führt zu einem Fehler.

Diese Seite beschreibt die veröffentlichte Implementierung in Version 0.13.0. Sie ist ein technischer
Vertrag und Prüfungsleitfaden, kein Anspruch auf eine unabhängige Sicherheitszertifizierung.

## Host-Vertrauen {#host-trust}

| Richtlinie | Verhalten |
| --- | --- |
| `strict`, der Standard | Erfordert einen vorhandenen passenden vertrauenswürdigen Schlüssel |
| `accept-new` | Speichert einen bisher unbekannten Schlüssel; lehnt einen geänderten oder widerrufenen Schlüssel ab |
| `off` | Deaktiviert die Host-Authentifizierung explizit |
| `expectedHostFingerprint` | Erfordert einen unabhängig verifizierten SHA256-Pin |
| `hostVerifier` | Delegiert die Entscheidung an einen expliziten Boolean/Promise-Verifier |

Ein Pin und ein benutzerdefinierter Verifier lassen sich nicht kombinieren. Jeder von beiden ersetzt für diese
Verbindung die `known_hosts`-Entscheidung; die Datei wird dabei auch nicht zusätzlich auf
Widerruf geprüft. Ein benutzerdefinierter Verifier muss exakt `true` zurückgeben, um den Schlüssel zu akzeptieren. Behandeln Sie `accept-new` als Vertrauen bei der ersten Nutzung (First-Use Trust),
nicht als unabhängige Verifizierung. Weder eine erfolgreiche Verbindung noch
`SSHClient.probeHostKey` belegt die Authentizität eines beobachteten Fingerabdrucks.
`off` ist ausschließlich für absichtlich unauthentifizierte Wegwerf-Fixtures geeignet.

Die Standard-Vertrauensdatei ist `~/.ssh/known_hosts`; setzen Sie `knownHostsPath`, um eine
anwendungseigene Datei zu verwenden. Einfache und gehashte OpenSSH-Host-Einträge, Hostnamen-Muster,
Negationen und `@revoked`-Einträge werden erkannt. Ein Widerruf hat Vorrang vor einem ansonsten
passenden Zulassungseintrag. DNS-Hostnamen werden ohne Berücksichtigung von Groß- und Kleinschreibung verglichen.
Host-Zertifikate und `@cert-authority` werden nicht implizit als vertrauenswürdig eingestuft.

Jede Verifizierung liest die aktuelle Datei. Ein Pool validiert eine Verbindung erneut
vor einer neuen Zuweisung (Lease). Das Ändern des Vertrauensstatus beendet laufende Operationen nicht aus der Ferne;
die Anwendung muss entscheiden, wie bereits aktive Sitzungen beendet werden.

### Schreibvorgänge bei erster Nutzung {#first-use-writes}

Ein `accept-new`-Schreiber hält `<knownHostsPath>.xec-lock`, liest die Vertrauensdatei erneut ein,
hängt seine Entscheidung an und synchronisiert die Datei. Andere Verifier verweigern das Vertrauen,
solange diese Aktualisierung aktiv oder ungeklärt ist. Ein verlorenes Schreib-, Sync- oder Schließergebnis
behält die Sperre bei und meldet `EHOSTKEYSTORE`; keine TTL- oder PID-Heuristik übernimmt sie gewaltsam.

Bewahren Sie die ungeklärte Datei und Sperre als Beweismittel auf. Ein sicherer Wiederherstellungsweg besteht darin,
eine separate Vertrauensdatei mit unabhängig verifizierten Schlüsseln vorzubereiten und diese explizit
über `knownHostsPath` auszuwählen. Die Wiederverwendung der ursprünglichen Datei erfordert den Nachweis,
dass ihr Schreiber gestoppt wurde, sowie die Bereinigung des unsicheren Eintrags, bevor genau diese
Sperre freigegeben wird. Die Bibliothek bietet keine automatische Entsperr- oder Abgleichs-API. Andere Software,
die dieselbe Datei beschreibt, muss separat koordiniert werden; die Sperre von Xec ist keine dateisystemweite
Transaktion.

## Schlüssel und Signaturen {#keys-and-signing}

Private Schlüssel werden dekodiert und nicht akzeptiert, nur weil ihr Text wie PEM aussieht.
Asymmetrisches PEM-Parsing, Signieren und Verifizieren nutzen natives `KeyObject` aus der
Kryptografie. Öffentliche Eingaben akzeptieren unverschlüsseltes PEM, OpenSSH-Private-Key-Container, OpenSSH-Public-Key-Zeilen
und binäre SSH-Public-Key-Blobs; beliebige DER-Eingaben sind kein
unterstütztes Schlüsselformat. OpenSSH-Container haben begrenzte Feldlängen und genau einen privaten Schlüssel;
ihre öffentlichen und privaten Teile müssen übereinstimmen.

Verschlüsseltes PKCS8 und veraltetes verschlüsseltes PEM werden vor dem nativen Key-Parsing abgelehnt:
Ihre eingebettete KDF-Arbeit wird von der Laufzeit-API nicht begrenzt. Verwenden Sie einen verschlüsselten
OpenSSH-Container innerhalb der unten stehenden Grenzen oder einen SSH-Agenten, der das Entsperren
des Schlüssels übernimmt. PEM akzeptiert genau einen passenden Public/Private-Key-Umschlag und reicht
niemals eine Passphrase an das native Parsing weiter. Das Umetikettieren verschlüsselter Daten aktiviert keine
native Entschlüsselung. Dieselbe Richtlinie gilt für Validierung, Schlüsseldateien und
Authentifizierung einschließlich benutzerdefinierter Authentifizierungs-Handler.

Unterstützte Schlüssel sind Ed25519, RSA mit 2048–8192 Bit sowie ECDSA P-256/P-384/P-521.
Die Schlüsseleingabe ist auf 1 MiB begrenzt. Verschlüsselte OpenSSH-Container begrenzen zusätzlich
Passphrasen, Salt und bcrypt-Arbeit auf jeweils 1024 Byte, 16–64 Byte und höchstens 64 Runden.
Schlüssel außerhalb dieser Grenzen schlagen explizit fehl. Die OpenSSH-bcrypt-Schlüsselableitung
verwendet eine eigene, mit Herkunftsnachweis versehene Implementierung mit nativem SHA512 und
veröffentlichten Testvektoren: Die native Laufzeit-Kryptografie stellt dieses Container-Primitiv nicht bereit.
Es wird kein externes Krypto-Paket und keine JavaScript-SHA-Implementierung geladen.

ECDSA-Signierung und -Verifizierung verwenden native IEEE-P1363-Signaturen. Die Methoden
`sign`/`verify` eines geparsten Schlüssels verwenden festbreitiges `r || s`: 64, 96 oder 132 Byte für
P-256, P-384 oder P-521. Das Protokoll konvertiert dies einmalig in/aus kanonischen SSH-Integern.
Agent-Antworten verwenden das deklarierte SSH-Wire-Format; der Client
rät das Format nicht anhand des ersten Bytes der Signatur.

Agent-Sockets und der typisierte `SSHAgent`-Vertrag unterstützen externes Signieren. Der
integrierte Socket-Client begrenzt Frames auf 1 MiB, Identitäten auf 256 und jede Socket-Anfrage
auf zehn Sekunden; der zurückgegebene Signaturalgorithmus muss der Anfrage entsprechen.
`SSHAgent` ist eine Callback-Schnittstelle, die von der Anwendung implementiert wird, kein öffentlicher
Konstruktor. Benutzerdefinierte Signer verantworten ihre Callbacks und die angeforderte Hash-Richtlinie selbst; Agent-Forwarding
erfordert zusätzlich ihre optionale Implementierung von `getStream`. Pageant/Cygwin-Bridges und das Parsen von PuTTY PPK gehören nicht zu
diesem Client. Eine Windows-POSIX-Modusprüfung kann keine ACL-Sicherheit beweisen;
`checkKeyFilePermissions` meldet diese Einschränkung.

## Aushandlung {#negotiation}

| Schicht | Richtlinie |
| --- | --- |
| Schlüsselaustausch | Curve25519-SHA256; ECDH P-256/P-384/P-521; festes DH group14-SHA256/group16-SHA512 falls verfügbar |
| Host-Signaturen | Ed25519, ECDSA und RSA-SHA256/SHA512 |
| Paketverschlüsselung | AES-128-GCM und AES-256-GCM |
| Optionale Paketverschlüsselung | OpenSSH ChaCha20-Poly1305 nur nach nativer Fähigkeits- und Known-Answer-Prüfung |
| Kompression | `none` |

Der Client bietet keine SHA1-Signaturen, kein DSA, kein CBC, kein RC4, kein ausgehandeltes AES-CTR und keine
zlib-Kompression an. AES-CTR kann weiterhin verwendet werden, um einen verschlüsselten Schlüsselcontainer zu dekodieren;
es wird jedoch nicht als Transport-Cipher angeboten. Gehashte OpenSSH-`known_hosts`-Einträge verwenden
ihr spezifiziertes HMAC-SHA1-Format für das lokale Nachschlagen von Hostnamen, nicht als Netzwerksignatur.

OpenSSH ChaCha20-Poly1305 hat andere Framing- und Nonce-Regeln als IETF
ChaCha20-Poly1305. Die Implementierung erfordert natives rohes ChaCha20 und Poly1305;
sie ersetzt diese nicht durch die IETF-AEAD-API oder einen JavaScript-Krypto-Fallback.
Die Verfügbarkeit hängt daher von der Laufzeitumgebung ab. AES-GCM bleibt der Standardpfad.

Pakete werden vor der Auslieferung authentifiziert. Zähler werden reserviert, bevor Callbacks
verschachtelte Schreibvorgänge auslösen können. Empfangsfenster, Kanalpaketgrößen und Rekey-Warteschlangen
sind begrenzt. Der Client führt laufzeitbasiertes Rekeying durch und beendet ein
nicht bestätigtes Rekeying innerhalb seiner Frist.

## Umfang der Garantien {#scope-of-the-guarantees}

Verschlüsselung macht entfernte Ausgaben nicht vertrauenswürdig und autorisiert nicht deren Verwendung als
Befehl, Pfad oder Deployment-Entscheidung. Erzwingen Sie Autorisierung in der konsumierenden
Anwendung. SFTP-Bestätigungen bieten keine Dateiübergreifende Transaktion.
Ein Transportverlust beweist nicht, dass ein Befehl oder Schreibvorgang zurückgerollt wurde.

Native Protokoll-Regressionstests und Tests gegen unabhängige Gegenstellen prüfen die unterstützten
Pfade. Sie beweisen nicht die Sicherheit gegenüber jeder Gegenstelle, jedem FIPS-Provider, jedem Betriebssystem oder feindseligen
Eingaben. Der [Vergleich](./comparison.md) trennt übernommene Funktionalität,
neue Richtlinien, entfernte Kompatibilität und konkrete Regressionsprüfungen.

## Siehe auch {#see-also}

- [Verbindungen und Fehler](./connections.md)
- [Vergleich mit ssh2](./comparison.md)
- [Node.js-Kryptografie](https://nodejs.org/api/crypto.html)
- [OpenSSH-Protokollerweiterungen](https://www.openssh.com/specs.html)
