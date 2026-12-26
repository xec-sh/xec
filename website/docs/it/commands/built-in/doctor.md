---
title: "doctor"
description: "Verifica l'ambiente in cui viene eseguito xec"
slug: "/it/docs/commands/built-in/doctor"
locale: "it"
canonicalId: "commands/built-in/doctor"
canonicalSha256: "07f9e1d93c9c7ca7"
---

# doctor {#doctor}

Fornisce un resoconto sulla macchina e sul progetto in cui xec sta per essere eseguito.

## Sintassi {#synopsis}

```bash
xec doctor [options]
```

## Descrizione {#description}

Tutto ciò che questo comando segnala ha già causato altrove un errore difficile da interpretare: un demone Docker non avviato, una versione di Node troppo vecchia per il type stripping su cui fanno affidamento i task `.ts`, una directory priva di un progetto, un archivio di segreti che il repository circostante sta per includere in un commit. Ciascuno di questi problemi genera un errore al momento dell'uso, formulato nei termini dell'operazione che vi si imbatte per prima: un timeout, un errore di spawn o un errore di parsing molto distante dalla causa reale.

Chiederlo direttamente è più rapido che risalire a ritroso da uno stack trace. Per un agente, che non può ispezionare la macchina, è l'unico modo per sapere cosa è disponibile prima di scegliere come procedere.

## Opzioni {#options}

- `--deep` - Contatta anche il demone Docker e legge il contesto Kubernetes corrente. È escluso per impostazione predefinita perché entrambi possono bloccarsi in presenza di una configurazione errata, mentre individuare un eseguibile e richiederne la versione non può farlo.
- `-o, --output <format>` - `text` (predefinito), `json`, `yaml`, `csv`

## Esempi {#examples}

```bash
# Report on this machine and project
xec doctor

# The same report as data
xec doctor -o json

# Use as a precondition
xec doctor && ./deploy.sh
```

## Output {#output}

```console
$ xec doctor
✓ Node: 22.18.0 on darwin/arm64
✓ Output: interactive
✓ docker: Docker version 27.4.0, build bde2b89
! kubectl: not found
  Install it if you need it — needed for kubernetes targets.
✓ ssh: OpenSSH_9.8p1, LibreSSL 3.3.6
✓ git: git version 2.49.0
✓ Project: /srv/app/.xec/config.yaml (48 lines)
✓ Secrets: /srv/app/.xec/secrets, excluded from git
```

Ogni verifica ha un **identificatore stabile** — `runtime.node`, `tool.docker`, `project`, `secrets` — su cui uno script dovrebbe effettuare il matching. I nomi sono pensati per la lettura umana e possono essere riformulati.

```json
{
  "ok": true,
  "failed": 0,
  "warnings": 1,
  "checks": [
    { "id": "runtime.node", "name": "Node", "status": "ok", "detail": "22.18.0 on darwin/arm64" },
    { "id": "tool.kubectl", "name": "kubectl", "status": "warn", "detail": "not found",
      "fix": "Install it if you need it — needed for kubernetes targets." }
  ]
}
```

Il resoconto è la risposta del comando, quindi viene inviato su stdout; il riepilogo finale va su stderr insieme al resto dei messaggi di contesto.

Nulla in questo output cita o stampa un segreto. Una diagnostica che devi oscurare prima di poterla incollare in una segnalazione non è una diagnostica utile.

## Codici di uscita {#exit-codes}

- `0` - Nessuna verifica fallita. Gli avvisi (warning) non causano un fallimento: descrivono qualcosa di assente che non è sempre necessario, così la mancanza di `kubectl` non blocca `xec doctor && ./deploy.sh` su una macchina priva di cluster.
- `1` - Almeno una verifica è fallita.

## Comandi correlati {#related-commands}

- [new](new.md) - Crea il progetto che `doctor` segnala come mancante
- [secrets](secrets.md) - L'archivio che `doctor` verifica sia escluso da git
