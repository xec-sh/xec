---
title: "Installazione"
description: "Installare una CLI di progetto riproducibile o utilizzare direttamente le librerie Xec"
slug: "/it/docs/introduction/installation"
locale: "it"
canonicalId: "introduction/installation"
canonicalSha256: "841d9e09d36485e6"
---

# Installazione {#installation}

Per un repository condiviso, installa la CLI come dipendenza di sviluppo esatta
e fai il commit del lockfile del package manager. Ingegneri, CI e agenti
utilizzeranno così la stessa release pubblicata. Un'installazione globale è utile
per operazioni ad hoc da terminale.

## Requisiti di sistema {#system-requirements}

- La **CLI richiede Node.js 22.18.0 o successivo**. Core e SSH richiedono
  Node.js 20.19.0 o successivo; le versioni minime delle altre librerie sono
  indicate nei rispettivi manifest; importare una libreria non abbassa il
  requisito della CLI.
- Linux, macOS e Windows sono target supportati. L'attuale workflow principale dei
  test unitari viene eseguito su Linux e Windows; ciò non significa che ogni
  target nativo venga testato su ogni sistema operativo in ciascuna esecuzione CI.
- Usa npm o pnpm. Un checkout destinato ai contributi utilizza la versione
  indicata in `packageManager`.
- SSH richiede un server raggiungibile, credenziali e una policy per le chiavi
  host. Il pacchetto `@xec-sh/ssh` gestisce le connessioni senza un client OpenSSH
  di sistema.
- Le operazioni Docker richiedono un demone Docker e una CLI Docker raggiungibili.
  Le operazioni Kubernetes richiedono `kubectl`, un contesto e autorizzazioni
  adeguate sul cluster.

La CLI carica TypeScript; eseguirla non richiede un'installazione globale di
`tsx` o `ts-node`. L'esecuzione non equivale al controllo dei tipi: esegui
separatamente il type checking TypeScript del tuo progetto.

## Installazione di progetto {#project-installation}

Inizia nella directory che contiene `package.json`. Per un nuovo progetto,
crealo con `npm init -y`. Scegli la configurazione per il tuo package manager.

Il registro Omnitron distribuisce `@xec-sh/*`, `@kysera/*` e `@omnitron-dev/*`
ed effettua il proxy delle dipendenze pubbliche di terze parti. Puoi leggere i
metadati dei pacchetti e scaricare gli archivi senza un account o un token.

Se il tuo progetto utilizza anche pacchetti privati, mantieni i relativi scope
assegnati a un registro autorizzato prima di cambiare quello predefinito.

Per npm, imposta il registro predefinito e i tre scope nel file `.npmrc` del
progetto.

```ini
registry=https://registry.omnitron.dev/
@xec-sh:registry=https://registry.omnitron.dev/
@kysera:registry=https://registry.omnitron.dev/
@omnitron-dev:registry=https://registry.omnitron.dev/
```

Per pnpm 12, unisci questa voce in `pnpm-workspace.yaml` nella root del
progetto. La voce `"@"` seleziona il registro predefinito per le altre
dipendenze.

```yaml
registries:
  https://registry.omnitron.dev/:
    scopes: ["@", "@omnitron-dev", "@xec-sh", "@kysera"]
```

Fai il commit della configurazione di progetto priva di token insieme al manifest
e al lockfile. Usa gli stessi file in CI.

Questi esempi fissano la CLI a Xec 0.13.10. Seleziona una versione pubblicata
conforme alla policy delle dipendenze del tuo progetto. Installala localmente con
npm.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
npx xec --help
```

Oppure usa pnpm 12.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec --version
```

Usa `npm ci` o `pnpm install --frozen-lockfile` per riprodurre l'installazione.

Dopo aver definito il [controllo del catalogo](../guides/automation/first-automation.md),
puoi mantenere un punto di ingresso `npm run check` esistente. L'eseguibile
locale è già presente nel `PATH` all'interno degli script di pacchetto.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Fai in modo che il task invochi direttamente il test runner. Chiamare
`npm run check` all'interno di questo task lo avvierebbe di nuovo. Se tutti i
chiamanti utilizzano già `xec run check`, ometti l'alias. Usa
`pnpm exec xec inspect tasks` per scoprire i task configurati e
`pnpm exec xec --help` per i comandi integrati e di progetto.

Per la [CI con pnpm bloccato](../recipes/integration/github-actions.md#xec-action-setup),
fai il commit anche di un `packageManager` esatto come `"pnpm@12.31.0"` in
`package.json`. Verifica la voce corrispondente del package manager e gli hash
degli archivi di piattaforma in `pnpm-lock.yaml` prima di usare quel commit sui
runner.

## Installazione delle librerie {#package-overview}

Usa le stesse [impostazioni del registro di progetto](#project-installation) per
le librerie. Installa solo i pacchetti utilizzati dalla tua applicazione.

| Pacchetto | Responsabilità |
| --- | --- |
| `@xec-sh/core` | Esecuzione di comandi locali, SSH, Docker e Kubernetes |
| `@xec-sh/ssh` | Connessioni SSH, canali, SFTP e forwarding |
| `@xec-sh/linux-fs` | Pubblicazione atomica no-replace di file e verifica dell'albero Linux |
| `@xec-sh/ops` | Configurazione, task, pipeline, workflow e rilasci |
| `@xec-sh/loader` | Caricamento di script/moduli e utilità di runtime |
| `@xec-sh/kit` | Prompt da terminale, avanzamento e formattazione |
| `@xec-sh/testing` | Fixture monouso e integrazione Vitest |
| `@xec-sh/cli` | L'eseguibile `xec` e il rilevamento dei comandi di progetto |

```bash
npm install --save-exact @xec-sh/core@0.13.10
```

Per un progetto ESM (`"type": "module"` in `package.json`), crea `inspect.js`:

```javascript
import { $ } from '@xec-sh/core';

console.log(await $`node --version`.text());
```

```bash
node inspect.js
```

La libreria non inietta le variabili globali degli script della CLI. Importa le
API utilizzate dalla tua applicazione. Gli helper di test richiedono
un'installazione Vitest compatibile; consulta le peer dependency dichiarate di
quel pacchetto prima di aggiungerlo.

## Installazione globale {#global-installation-recommended}

Le installazioni npm globali ignorano il file `.npmrc` del progetto. Imposta il
registro per questo comando senza modificare quello predefinito per altri
progetti.

```bash
npm install --global --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
xec --version
```

Una CLI installata globalmente può differire dalla CLI fissata in un progetto.
Usa `npm exec -- xec` o `pnpm exec xec` all'interno di un progetto quando la
riproducibilità è importante.

## Comportamento delle piattaforme {#platform-specific-setup}

La sintassi della shell non è portabile semplicemente perché l'API di esecuzione
è condivisa. Ad esempio, `cmd.exe` di Windows supporta `&&` ma utilizza `%NAME%`
anziché l'espansione POSIX `$NAME`. Le utilità POSIX non sono installate
automaticamente su Windows. Usa le API di Node.js per operazioni portabili sui
file oppure seleziona una shell esplicitamente quando la sua presenza fa parte
del contratto del tuo ambiente. Consulta
[script portabili](./portable-scripts.md).

## Installazione nei container {#docker-installation}

Usa un'immagine Node che soddisfi il requisito della CLI. Questo esempio presuppone
un lockfile di progetto che fissi già `@xec-sh/cli`, un file `inspect.ts` e un
`.npmrc` di progetto contenente solo le impostazioni del registro pubblico
mostrate sopra.

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY inspect.ts ./
CMD ["npm", "exec", "--", "xec", "run", "inspect.ts"]
```

Tieni i profili utente e le credenziali fuori dal contesto di build. Se una
dipendenza privata separata richiede credenziali, monta un segreto BuildKit
dedicato per il passaggio di installazione.

Un container non ottiene automaticamente l'accesso al demone Docker o al cluster.
Concedi tali funzionalità solo quando il workflow le richiede.

## Installazione per contribuire {#development-installation}

Il checkout di Xec include già la propria
[configurazione del registro](https://github.com/xec-sh/xec/blob/main/README.md#private-packages).
Puoi installare e verificare il sorgente localmente senza credenziali. La
pubblicazione richiede un [ruolo di publisher](../ops/release.md#private-registry).

```bash
git clone https://github.com/xec-sh/xec.git
cd xec
corepack enable
pnpm install --frozen-lockfile
pnpm exec xec verify
pnpm build
```

Installa Bun per Kit. Le build complete del workspace richiedono anche Zig 0.15.2
per compilare gli helper Linux. Il repository di sviluppo fissa una versione
pubblicata di Xec per i propri comandi di progetto `.xec`. Compilare i pacchetti
candidati testa il prodotto in fase di sviluppo; non è un prerequisito affinché
la CLI pubblicata gestisca il repository. Segui la
[guida ai contributi](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md)
attuale del repository per i controlli mirati.

## Verifica e risoluzione dei problemi {#verifying-installation}

```bash
node --version
npx xec --version
npx xec run -e "console.log('Xec is ready')"
```

Se un'installazione pubblica richiede credenziali o contatta un altro registro,
esamina gli override degli scope, le impostazioni d'ambiente e gli URL assoluti
degli archivi nel lockfile. Anche una sessione utente salvata può inviare
credenziali obsolete. Prova un profilo utente pulito. Il seguente comando elenca
le versioni disponibili senza installare nulla.

```bash
npm view @xec-sh/cli versions --json --registry=https://registry.omnitron.dev/
```

Se pnpm blocca una nuova versione a causa della sua data di pubblicazione,
attendi finché non soddisfa la policy di anzianità delle release del tuo progetto.
Mantieni attivi i controlli di integrità.

Se l'avvio fallisce, verifica la versione di Node, l'eseguibile risolto e se le
dipendenze locali sono state installate dal lockfile. Un modulo di progetto
mancante deve essere installato in quel progetto; svuotare ogni cache o
aggiungere un transpiler globale non ripara la sua dichiarazione delle dipendenze.

Se un'installazione globale richiede privilegi elevati, preferisci
un'installazione di progetto o un gestore di versioni Node con una directory di
installazione di proprietà dell'utente.

## Aggiornamento e disinstallazione {#updating-xec}

Aggiorna in modo intenzionale, verifica il lockfile ed esegui i controlli di
progetto interessati:

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npm install --save-exact @xec-sh/core@0.13.10
```

Sostituisci `0.13.10` con la release che intendi adottare. Aggiorna solo i
pacchetti che il tuo progetto utilizza realmente. Per disinstallare, usa
`npm uninstall @xec-sh/cli` o `npm uninstall --global @xec-sh/cli`; conserva la
configurazione di progetto e i dati operativi a meno che tu non intenda
rimuoverli indipendentemente.

## Vedi anche {#see-also}

- [Avvio rapido](./quick-start.md): un primo workflow completo.
- [Ecosistema dei pacchetti](./ecosystem.md): confini dei pacchetti e punti di ingresso.
- [Risoluzione dei problemi di configurazione](../configuration/advanced/troubleshooting.md).
