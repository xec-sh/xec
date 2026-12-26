---
title: "Panoramica della configurazione"
description: "Scegli cosa inserire nella configurazione, negli script e nei comandi nativi di progetto"
slug: "/it/docs/configuration/overview"
locale: "it"
canonicalId: "configuration/overview"
canonicalSha256: "2e91938c2dfdb1e8"
---

# Panoramica della configurazione {#configuration-overview}

Usa `.xec/config.yaml` per dare un nome ai target di esecuzione, comporre task
ripetibili e selezionare valori specifici per ambiente. Mantieni la logica
applicativa con diramazioni negli script TypeScript. Dai a un'operazione il
proprio comando nativo di progetto quando richiede opzioni validate, guida
generata automaticamente e un'interfaccia chiara per l'operatore.

La configurazione descrive i comandi da eseguire. Non riconcilia
continuamente l'infrastruttura, non individua una procedura di rollback né
dimostra che un deploy remoto sia stato completato. Un workflow di deploy deve
definire tali operazioni e verificarne gli esiti. Omnitron gestisce il ciclo di
vita delle applicazioni gestite da Omnitron.

## Inizia con un task eseguibile {#quick-start-example}

Crea `.xec/config.yaml` in un progetto con la [CLI fissata](../introduction/installation.md):

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example

tasks:
  runtime:
    description: Inspect the local Node runtime
    command: node --version
  hello:
    params:
      - name: message
        type: string
        default: Hello from Xec
    env:
      MESSAGE: ${params.message}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: hello
```

```bash
pnpm exec xec config validate
pnpm exec xec run check
pnpm exec xec run hello --message 'A message with spaces'
```

I primi due task sono operazioni indipendenti. `check` li compone in ordine;
un errore interrompe la sequenza a meno che il task non dichiari esplicitamente
un'altra policy. Il messaggio è un dato del processo, non un frammento di testo
di programma shell.

## Scegli il proprietario di ciascuna responsabilità {#key-concepts}

| Responsabilità | Configurazione o API |
| --- | --- |
| Dove viene eseguito un comando | `targets` e il campo `target` di un task |
| Comando ripetuto o step ordinati | `tasks` |
| Valori condivisi dai task | `vars` |
| Sovrascritture con nome per ambiente | `profiles` |
| Credenziali | Provider di segreti implementato e riferimenti ai segreti |
| Impostazioni predefinite per un comando CLI esistente | `commands.<canonical-name>` |
| Diramazioni, dati tipizzati, ripristino personalizzato | `.xec/scripts/*.ts` e API Core/Ops |
| Un'interfaccia operatore specifica del progetto | `.xec/commands/*.ts` o `.js` |

Uno script viene eseguito localmente; le sue chiamate `$` selezionano i motori
di esecuzione locali o remoti. Caricare uno script non equivale a caricare
l'intero runtime JavaScript su un target. Xec può invocare Turbo per usare un
grafo delle dipendenze di pacchetti e una cache di build esistenti; i task YAML
non sostituiscono il grafo dei pacchetti di Turbo.

## Gerarchia della configurazione {#configuration-hierarchy}

Il gestore unisce queste sorgenti, dalla priorità più bassa alla più alta:

1. Baseline integrata condivisa.
2. `~/.xec/config.yaml` globale, oppure `$XEC_HOME_DIR/config.yaml`.
3. Il file di progetto rilevato, oppure un file selezionato esplicitamente tramite un'opzione `--config` supportata.
4. Un file aggiuntivo indicato da `XEC_CONFIG`.
5. Sovrascritture d'ambiente `XEC_*` basate sul percorso.
6. Il profilo selezionato, inclusi i suoi valori ereditati.

Gli oggetti vengono uniti ricorsivamente; gli array vengono sostituiti. I
parametri dei task vengono forniti per una singola invocazione e hanno il
proprio namespace `${params.name}`. Non rappresentano un settimo livello di
configurazione.

Ogni trattino basso in una sovrascrittura d'ambiente separa un segmento di
percorso: `XEC_VARS_APP_NAME=service` imposta `vars.app.name`, non
`vars.app_name`. I valori provenienti da questa sorgente sono stringhe. Un
profilo ha precedenza rispetto a questo livello d'ambiente, quindi può sostituire
nuovamente il valore.

## Organizzare un progetto {#file-structure}

:::filetree{title="Automazione del progetto"}
- `.xec/`
  - `config.yaml` — Target, task e valori riutilizzabili
  - `profiles/`
    - `staging.yaml` — Un profilo separato opzionale
  - `scripts/`
    - `check.ts` — Orchestrazione tipizzata
  - `commands/`
    - `deploy.ts` — Registrazione e implementazione di comandi nativi
- `package.json` — Dipendenza Xec fissata e alias familiari dei task
- `pnpm-lock.yaml` — Risoluzione esatta delle dipendenze
:::

Esegui il commit della configurazione e del lockfile. Conserva le credenziali
nel provider di segreti o nell'ambiente del processo, non negli esempi, negli
argomenti dei task o nel controllo di versione.

## Validare prima dell'esecuzione {#configuration-validation}

```bash
pnpm exec xec config validate
pnpm exec xec config tasks validate
pnpm exec xec inspect tasks
```

La validazione rileva errori nella configurazione e nella definizione dei task.
Non si connette a ogni host dichiarato, non verifica i permessi remoti e non
esegue ogni script. Un controllo dello schema riuscito è una prova di
preparazione, non una ricevuta di deploy.

`${cmd:...}` esegue codice durante il caricamento della configurazione e
pertanto richiede fiducia nell'esatto file revisionato. Preferisci una
configurazione letterale più un task esplicito quando un'osservazione può essere
lenta, fallire o produrre un effetto.

:::note Ambito della versione
Queste guide descrivono Xec 0.13.0. Le impostazioni predefinite dei comandi usano
lo schema CLI registrato, `doctor` valida le modifiche proposte e lo scaffolding
genera task e profili supportati. Consulta la
[validazione della configurazione](./advanced/validation.md) per la limitazione
residua del loader e il controllo rigoroso esplicito.
:::

## Vedi anche {#see-also}

- [Riferimento del file di configurazione](./config-file.md)
- [Target](./targets/overview.md)
- [Task](./tasks/simple-tasks.md)
- [Profili](./profiles/overview.md)
- [Comandi nativi di progetto](../commands/custom/creating-commands.md)
