---
title: "Codici di errore"
description: "I codici tramite cui è possibile identificare un errore"
slug: "/it/docs/commands/error-codes"
locale: "it"
canonicalId: "commands/error-codes"
canonicalSha256: "f1389dd64216a4cb"
---

# Codici di errore {#error-codes}

Ogni errore trasporta un `code`. È la parte su cui uno script o un agente dovrebbe fare matching: il messaggio è scritto per una persona e può essere riformulato; il codice è una promessa.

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

Il documento di errore viene inviato su **stderr**, e stdout rimane vuoto in caso di errore, in modo che un chiamante che reindirizza stdout verso un file non vi trovi mai metà di una diagnostica.

## Perché parole e non numeri {#why-words-and-not-numbers}

`XE0417` richiederebbe di avere questa pagina aperta in un'altra finestra per avere un senso. `CONNECTION_FAILED` no. I codici vengono letti molto più spesso di quanto vengano cercati nella documentazione, e rinominare quelli leggibili in numeri romperebbe ogni matcher già scritto contro di essi in cambio di nulla.

I numeri di errore di sistema — `ENOENT`, `EACCES`, `ECONNREFUSED`, `ETIMEDOUT` — vengono passati inalterati anziché essere tradotti. Costituiscono già un vocabolario noto a ogni operatore e a ogni linguaggio.

## I codici {#the-codes}

| Codice | Significato |
|---|---|
| `USER_ERROR` | Al comando è stato chiesto di fare qualcosa che non può fare; il messaggio spiega l'intera situazione. |
| `VALIDATION_ERROR` | Un'opzione o un argomento non aveva la forma accettata dal comando. |
| `CONFIG_ERROR` | La configurazione del progetto è mancante, illeggibile o descrive qualcosa di impossibile. |
| `RESOURCE_NOT_FOUND` | Un target, un task o un file nominato non esiste. |
| `COMMAND_FAILED` | Il comando è stato eseguito sul target ed è terminato con codice diverso da zero. |
| `TIMEOUT_ERROR` | Il comando era ancora in esecuzione allo scadere del tempo disponibile. |
| `MAX_BUFFER_EXCEEDED` | Il comando ha prodotto più output di quanto consentito dal buffer; trasmettilo invece in streaming. |
| `OPERATION_FAILED` | Un'operazione eseguita dallo strumento stesso — una copia, un trasferimento — non è stata completata. |
| `CONNECTION_FAILED` | Non è stato possibile raggiungere il target oppure la connessione è stata rifiutata. |
| `ADAPTER_ERROR` | L'adapter per questo tipo di target non è riuscito a eseguire la richiesta. |
| `DOCKER_ERROR` | Docker ha rifiutato l'operazione oppure il demone non è raggiungibile. |
| `KUBERNETES_ERROR` | Il cluster ha rifiutato l'operazione oppure kubectl non è riuscito a raggiungerlo. |
| `NETWORK_ERROR` | Un'operazione di rete è fallita per un motivo che l'adapter non ha potuto classificare. |
| `CONTEXT_ERROR` | Il target indica un contesto del cluster o un kubeconfig inesistente. |
| `TASK_ERROR` | Un task configurato è fallito oppure è definito in un modo che non può essere eseguito. |
| `RECIPE_ERROR` | Una ricetta è fallita oppure è definita in un modo che non può essere eseguito. |
| `MODULE_ERROR` | Non è stato possibile caricare uno script o un modulo. |
| `FILESYSTEM_ERROR` | Un'operazione su file è fallita per un motivo privo di un codice più specifico. |
| `SECRET_NOT_FOUND` | Nessun segreto è archiviato con quel nome. |
| `GET_ERROR` | Il segreto esiste ma non è stato possibile leggerlo dallo store. |
| `SET_ERROR` | Non è stato possibile scrivere il segreto nello store. |
| `DELETE_ERROR` | Non è stato possibile rimuovere il segreto dallo store. |
| `LIST_ERROR` | Non è stato possibile enumerare lo store. |
| `DECRYPTION_FAILED` | Il record è stato trovato ma non è stato possibile decifrarlo; la passphrase o la macchina è diversa. |
| `STORAGE_ACCESS_ERROR` | Impossibile leggere o scrivere la directory dello store dei segreti. |
| `GIT_OPERATION_FAILED` | Il provider git dei segreti non è riuscito a completare un'operazione git. |
| `TEAM_MEMBER_NOT_FOUND` | Nessun membro del team è registrato con quel nome. |
| `UNKNOWN_ERROR` | L'errore non è stato riconosciuto; il messaggio e, con --verbose, lo stack sono tutto ciò che è disponibile. |
## Codici di uscita {#exit-codes}

Il codice identifica *cosa* è fallito; lo stato di uscita dice solo se qualcosa è fallito. Sono separati intenzionalmente — una shell può agire sull'uno e un programma sull'altro.

- `0`: successo.
- Un codice di uscita valido diverso da zero di un comando figlio viene preservato quando l'operazione espone quel fallimento, inclusa l'esecuzione su singolo target `on`/`in`.
- Gli errori Ops tipizzati vengono mappati a `2`–`9`; gli errori di sistema del filesystem a `10`–`13`.
- `130` / `143`: annullamento tramite `SIGINT` / `SIGTERM` dopo la pulizia.
- `1`: un errore altrimenti non classificato.

Vedi la [mappatura completa](cli-reference.md#exit-codes). Gli identificatori di errore e i codici di uscita del processo sono contratti separati; `KUBERNETES_ERROR`, ad esempio, non è di per sé uno stato numerico.

## Aggiungere un codice {#adding-a-code}

Un codice è una promessa, quindi l'elenco è bloccato: `error-codes.test.ts` fallisce se uno viene rimosso, se due codici descrivono la stessa idea o se il codice sorgente emette un codice non descritto dal catalogo. Un codice che un chiamante può vedere è un codice su cui può fare matching.
