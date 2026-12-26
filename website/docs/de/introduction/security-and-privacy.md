---
title: "Sicherheit und Datenschutz"
description: "Verantwortung von Xec für Ausführung, Daten, Abhängigkeiten und Fehlerbehandlung."
slug: "/de/docs/introduction/security-and-privacy"
locale: "de"
canonicalId: "introduction/security-and-privacy"
canonicalSha256: "f18e06d9ec4e3acc"
---

# Sicherheit und Datenschutz {#security-and-privacy}

Xec wurde für Ingenieure und Agenten entwickelt, die Systeme betreiben, bei denen ein falsches Ziel, geleakte Zugangsdaten oder ein mehrdeutiger Wiederholungsversuch reale Folgen haben können. Sicherheit und Datenschutz gehören zum Ausführungsvertrag, zur Paketarchitektur und zum Release-Prozess.

Xec ist für den eigenen Code, die ausgelieferten Artefakte und das eigene Verhalten verantwortlich. Dies umfasst die ausgewählten Netzwerkziele, den geladenen Code, die geschriebenen oder ausgegebenen Daten, die ausgeübte Autorität und die gemeldeten Ergebnisse. Der Aufruf eines externen Programms entschuldigt weder den Verlust seines Ergebnisses noch eine falsche Darstellung seiner Auswirkungen.

## Kontrolle über Ausführung und Daten {#control-over-execution-and-data}

| Grenze | Verantwortung von Xec |
| --- | --- |
| Targets | Auf dem ausgewählten Adapter und Target ausführen; nach einem entfernten Fehler niemals durch lokale Ausführung ersetzen. |
| Host-Identität | SSH-Hosts standardmäßig verifizieren und geänderte oder unbekannte Identitäten sichtbar machen. |
| Modulladen | Lokale Auflösung lokal belassen. Xec 0.13.0 verifiziert entfernte Abhängigkeitsgraphen vor der Ausführung und bewahrt unveränderliche Trust-Pins bei gleichzeitigen Schreibvorgängen. |
| Netzwerkoperationen | Entfernte Targets, Modulquellen, Registries und Release-Ziele im aufgerufenen Vorgang explizit machen. |
| Zugangsdaten | Diagnoseschwärzung von Anwendungs-Payloads getrennt halten; den exakten Payload bewahren, wo die API ihn zusichert. |
| Ergebnisse | Abgeschlossene Ergebnisse von verlorenen Bestätigungen, fehlgeschlagener Bereinigung und unbekannten entfernten Auswirkungen unterscheiden. |
| Releases | Die akzeptierten Archiv-Bytes veröffentlichen; die Wiederaufnahme der Veröffentlichung darf sie nicht neu bauen. |

Der Quellcode enthält keinen von Xec betriebenen Telemetrie-Collector und keinen automatischen Dienst zur Nutzungsberichterstattung. Engine-Events sind anwendungsseitige Hooks: Abonnenten, Skripte, Plugins und aufgerufene Werkzeuge können Daten übertragen und laufen mit der Autorität des Aufrufers. Die Dokumentations-Website und die eigenen Befehle eines Benutzers besitzen getrennte Bereitstellungs- und Datengrenzen.

## Abhängigkeiten sind Teil des Produkts {#dependencies-are-part-of-the-product}

Das Architekturziel lautet: **keine Laufzeitabhängigkeiten von Drittanbieter-npm-Paketen in ausgelieferten Xec-Paketen**. Das Verschieben einer Abhängigkeit in ein Bundle erfüllt dieses Ziel nicht. Entwicklungs- und Qualifizierungswerkzeuge werden getrennt geführt; sie dürfen bei der Supply-Chain-Prüfung des Releases nicht ausgelassen werden.

Dieses Ziel ist noch nicht vollständig umgesetzt. Der in Entwicklung befindliche Quellcode deklariert weiterhin externe Laufzeitpakete:

| Verantwortlicher | Verbleibende externe Laufzeitpakete |
| --- | --- |
| Loader | TypeScript-/JavaScript-Transformation |
| Ops | Environment-Parsing, Dateisystem-Helfer, Globbing, YAML, semantische Versionen und Schemavalidierung |
| CLI | Befehls-Parsing, Dateisystem-Helfer, Globbing, YAML und Schemavalidierung |

Kit und SSH haben inzwischen keine externen Laufzeitabhängigkeiten mehr. Kit besitzt seine eigene Terminalsteuerung; SSH nutzt native Kryptografie und besitzt ein eigenes begrenztes OpenSSH-Key-Decoding. Core hängt vom eigenen SSH-Paket ab. Testing deklariert außerdem seinen Test-Runner als Peer-Abhängigkeit; es ist keine Produktions-Ausführungskomponente. Paketmanifeste und der Abhängigkeitsgraph des vorbereiteten Archivs sind maßgeblich. Diese Tabelle beschreibt Arbeitsbereiche, keine Ausnahme und keine Behauptung, dass die Entfernung von Abhängigkeiten bereits abgeschlossen sei.

Nutzen Sie Laufzeit-Primitive, wo sie den erforderlichen Vertrag erfüllen. Wo eine eigene Implementierung nötig ist, bewahren Sie Quellherkunft und Lizenzen, grenzen Sie den Umfang eng ein und qualifizieren Sie die Fehlergrenzen. Das bloße Kopieren oder Umbenennen einer Bibliothek begründet noch keine Eigentumsqualität. Kryptografische Formate müssen interoperabel bleiben und dürfen keine schwächeren Fallback-Algorithmen erhalten.

## Garantien für Agenten und Bediener {#agent-and-operator-guarantees}

Ein von einem Agenten erzeugter Befehl ist nicht vertrauenswürdige Eingabe, bis die Anwendung die Operation autorisiert. Ein typisierter Wert, ein erfolgreicher SSH-Login oder eine Repository-Anweisung verleiht keine zusätzliche Autorität. Begrenzen Sie Ziel, Argumente, Artefakte und Zugangsdaten vor der Ausführung.

Eine Zeitüberschreitung oder ein getrennter Socket beweist nicht, dass ein entfernter Schreibvorgang rückgängig gemacht wurde. Xec muss diese Unsicherheit bewahren. Im veröffentlichten Xec 0.13.0 erlaubt `.nothrow()` die Inspektion eines realen abgeschlossenen Befehlsergebnisses; es erfindet keinen Exit-Code für Transport- oder Eigentumsfehler. Gleichen Sie unsichere Effekte ab, bevor Sie entscheiden, ob ein Wiederholungsversuch sicher ist.

Xec-Skripte und -Plugins laufen mit den Rechten des Host-Prozesses. Sie stellen keine Isolationsgrenze für feindlichen Code dar. Bereitstellungen, die eine Abschottung erfordern, müssen ein Konto, einen Container oder eine OS-Richtlinie mit der beabsichtigten Autorität bereitstellen.

## Nachweise und Grenzen {#evidence-and-limits}

Eine durchsetzbare Garantie benennt ihren Geltungsbereich, ihren Standard, ihr Fehlerverhalten und ihren Test. Für SSH umfasst dies Tests gegen feindliche Gegenstellen, Vertrauensänderungen, begrenztes Parsing, Abbruchverhalten und Prüfungen exakt des installierten Core/SSH-Archivpaars. Veröffentlichte Aussagen müssen das qualifizierte Release beschreiben, nicht eine unfertige Quellcodeänderung.

Laufzeitumgebung, Betriebssystem und vom Bediener gewählte Programme liegen außerhalb der Implementierung von Xec. Ihre erforderlichen Fähigkeiten sind explizite Vorbedingungen. Innerhalb der eigenen Grenze bleibt Xec dafür verantwortlich, diese Fähigkeiten zu validieren und Fehler zu melden, ohne sie zu verbergen.

## Siehe auch {#see-also}

- [Sicherheitspraktiken und Umgang mit Zugangsdaten](../guides/advanced/security.md)
- [SSH-Vertrauen und Kryptografie](../ssh/security.md)
- [SSH im Vergleich zu ssh2](../ssh/comparison.md)
- [Integrität entfernter Module](../scripting/basics/typescript-setup.md#remote-module-integrity)
- [Verifizierte Releases](../ops/release.md)
