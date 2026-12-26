---
title: "Fehlercodes"
description: "Die Codes, anhand derer ein Fehler identifiziert werden kann"
slug: "/de/docs/commands/error-codes"
locale: "de"
canonicalId: "commands/error-codes"
canonicalSha256: "f1389dd64216a4cb"
---

# Fehlercodes {#error-codes}

Jeder Fehler trägt ein `code`-Feld. Es ist der Teil, auf den ein Skript oder ein
Agent abgleichen sollte: Die Meldung ist für einen Menschen geschrieben und kann
umformuliert werden; der Code hingegen ist ein verlässlicher Vertrag.

```bash
xec on hosts.web-1 "systemctl restart nginx" -o json
```

```json
{
  "error": true,
  "code": "CONNECTION_FAILED",
  "message": "…",
  "type": "EnhancedConnectionError"
}
```

Das Fehlerdokument wird auf **stderr** ausgegeben, und stdout bleibt im Fehlerfall
leer, sodass ein Aufrufer, der stdout in eine Datei umleitet, darin niemals eine
halbe Diagnosemeldung vorfindet.

## Warum Wörter und keine Nummern {#why-words-and-not-numbers}

Bei `XE0417` müsste man diese Seite in einem anderen Fenster offen haben, um zu
verstehen, was gemeint ist. Bei `CONNECTION_FAILED` nicht. Codes werden weitaus
häufiger gelesen als nachgeschlagen, und das Umbenennen der lesbaren Codes in
Nummern würde jeden bereits dagegen geschriebenen Matcher ohne Gegenwert brechen.

Systemfehlernummern — `ENOENT`, `EACCES`, `ECONNREFUSED`, `ETIMEDOUT` — werden
unverändert durchgereicht, statt übersetzt zu werden. Sie sind bereits ein
Vokabular, das jeder Administrator und jede Programmiersprache kennt.

## Die Codes {#the-codes}

| Code | Bedeutung |
|---|---|
| `USER_ERROR` | Der Befehl wurde angewiesen, etwas zu tun, was er nicht kann; die Meldung erklärt alles. |
| `VALIDATION_ERROR` | Eine Option oder ein Argument hatte nicht die vom Befehl akzeptierte Form. |
| `CONFIG_ERROR` | Die Projektkonfiguration fehlt, ist nicht lesbar oder beschreibt etwas Unmögliches. |
| `RESOURCE_NOT_FOUND` | Ein benanntes Ziel, ein Task oder eine Datei existiert nicht. |
| `COMMAND_FAILED` | Der Befehl wurde auf dem Ziel ausgeführt und endete mit einem Exit-Code ungleich null. |
| `TIMEOUT_ERROR` | Der Befehl lief noch, als sein Zeitlimit abgelaufen ist. |
| `MAX_BUFFER_EXCEEDED` | Der Befehl erzeugte mehr Ausgabe, als der Puffer zulässt; streamen Sie ihn stattdessen. |
| `OPERATION_FAILED` | Eine Operation, die dieses Tool selbst ausführt — ein Kopiervorgang, eine Übertragung — wurde nicht abgeschlossen. |
| `CONNECTION_FAILED` | Das Ziel war nicht erreichbar oder hat die Verbindung abgelehnt. |
| `ADAPTER_ERROR` | Der Adapter für diese Art von Ziel konnte die Anfrage nicht ausführen. |
| `DOCKER_ERROR` | Docker hat die Operation abgelehnt oder der Daemon ist nicht erreichbar. |
| `KUBERNETES_ERROR` | Der Cluster hat die Operation abgelehnt oder kubectl konnte ihn nicht erreichen. |
| `NETWORK_ERROR` | Eine Netzwerkoperation ist aus einem Grund fehlgeschlagen, den der Adapter nicht klassifizieren konnte. |
| `CONTEXT_ERROR` | Das Ziel benennt einen Cluster-Kontext oder eine Kubeconfig, der bzw. die nicht existiert. |
| `TASK_ERROR` | Ein konfigurierter Task ist fehlgeschlagen oder so definiert, dass er nicht ausgeführt werden kann. |
| `RECIPE_ERROR` | Ein Rezept ist fehlgeschlagen oder so definiert, dass es nicht ausgeführt werden kann. |
| `MODULE_ERROR` | Ein Skript oder Modul konnte nicht geladen werden. |
| `FILESYSTEM_ERROR` | Eine Dateioperation ist aus einem Grund ohne spezifischeren Code fehlgeschlagen. |
| `SECRET_NOT_FOUND` | Unter diesem Namen ist kein Secret gespeichert. |
| `GET_ERROR` | Das Secret existiert, konnte aber nicht aus dem Store gelesen werden. |
| `SET_ERROR` | Das Secret konnte nicht in den Store geschrieben werden. |
| `DELETE_ERROR` | Das Secret konnte nicht aus dem Store entfernt werden. |
| `LIST_ERROR` | Der Store konnte nicht aufgelistet werden. |
| `DECRYPTION_FAILED` | Der Eintrag wurde gefunden, konnte aber nicht entschlüsselt werden; die Passphrase oder die Maschine unterscheidet sich. |
| `STORAGE_ACCESS_ERROR` | Das Verzeichnis des Secret-Stores kann nicht gelesen oder beschrieben werden. |
| `GIT_OPERATION_FAILED` | Der Git-Secret-Provider konnte eine Git-Operation nicht abschließen. |
| `TEAM_MEMBER_NOT_FOUND` | Unter diesem Namen ist kein Teammitglied registriert. |
| `UNKNOWN_ERROR` | Der Fehler wurde nicht erkannt; die Meldung und mit --verbose der Stacktrace sind alles, was vorliegt. |
## Exit-Codes {#exit-codes}

Der Code benennt, *was* fehlgeschlagen ist; der Exit-Status sagt nur aus, ob etwas
fehlgeschlagen ist. Sie sind bewusst getrennt — eine Shell kann auf den einen und
ein Programm auf den anderen reagieren.

- `0`: Erfolg.
- Ein gültiger Exit-Status ungleich null eines Kindbefehls bleibt erhalten, wenn die
  Operation diesen Fehlschlag weitergibt, einschließlich der Einzelziel-Ausführung
  mit `on`/`in`.
- Typisierte Ops-Fehler werden auf `2`–`9` abgebildet; Dateisystem-Systemfehler werden
  auf `10`–`13` abgebildet.
- `130` / `143`: Abbruch durch `SIGINT` / `SIGTERM` nach der Bereinigung.
- `1`: ein anderweitig nicht klassifizierter Fehlschlag.

Siehe die [vollständige Zuordnung](cli-reference.md#exit-codes). Fehlerkennungen und
Prozess-Exit-Codes sind getrennte Verträge; `KUBERNETES_ERROR` beispielsweise ist
selbst kein numerischer Status.

## Einen Code hinzufügen {#adding-a-code}

Ein Code ist ein Vertrag, daher ist die Liste fest verankert: `error-codes.test.ts`
schlägt fehl, wenn einer entfernt wird, wenn zwei Codes dieselbe Bedeutung beschreiben
oder wenn der Quellcode einen Code ausgibt, den der Katalog nicht beschreibt. Jeder
Code, den ein Aufrufer sehen kann, ist einer, auf den er abgleichen darf.
