---
title: "Variabili d'ambiente"
description: "Input di configurazione, ambienti dei processi figli e segreti senza autorità implicita"
slug: "/it/docs/configuration/variables/environment"
locale: "it"
canonicalId: "configuration/variables/environment"
canonicalSha256: "5017ea94d93283dd"
---

# Variabili d'ambiente {#environment-variables}

Usa le variabili d'ambiente per valori forniti da una workstation, da un runner CI o
da un gestore di servizi. Mantieni le definizioni delle operazioni, la selezione dei target
e la validazione nella configurazione del progetto sottoposta a revisione. Un valore non equivale
al permesso di eseguire un comando.

Tre ambienti sono distinti: il processo che esegue Xec, la configurazione
risolta da Xec e il processo figlio o target remoto. L'impostazione di una variabile di
configurazione non la esporta automaticamente a un processo figlio né a un host remoto.

:::note Ambito della versione
Il trattamento letterale degli input a runtime, l'interpolazione sicura dei task,
le anteprime prive di comandi e `envMode: 'replace'` descrivono l'implementazione 0.13.0.
Non dare per scontate queste garanzie in Xec 0.12.0 pubblicato. Tieni i valori non attendibili
fuori dalla configurazione eseguibile in quella versione; aggiorna prima di fare affidamento
su questi confini. Gli esempi che leggono solo valori d'ambiente ordinari non necessitano
della modalità di sostituzione.
:::

## Tipi di variabili d'ambiente {#environment-variable-types}

### Impostazioni di Xec {#1-xec-system-variables}

| Variabile | Scopo |
| --- | --- |
| `XEC_CONFIG` | File di configurazione aggiuntivo, unito sopra la configurazione del progetto |
| `XEC_PROFILE` | Profilo selezionato quando il chiamante non ne ha scelto uno esplicitamente |
| `XEC_HOME_DIR` | Directory di configurazione globale; il valore predefinito è `~/.xec` |
| `XEC_COMMANDS_PATH` | Directory aggiuntive per i comandi di progetto |
| `XEC_DEBUG` | Abilita l'output diagnostico; rimuovila per il funzionamento normale |
| `NO_COLOR` | Richiede un output da terminale senza colori |

I percorsi dei comandi usano il delimitatore di liste di percorsi della piattaforma in sviluppo: `:` su POSIX,
`;` su Windows. Xec 0.12.0 suddivide questa impostazione su `:`, il che è inadatto per un
percorso con lettera di unità su Windows. Le directory dei comandi contengono codice eseguibile;
aggiungi solo directory attendibili. `XEC_NO_INTERACTIVE` è utilizzato dallo scaffolding; **non** è
una garanzia universale che ogni comando eviti i prompt. Usa le opzioni non interattive esplicite
di ciascun comando e il comportamento documentato per la CI.

### Variabili di configurazione {#2-configuration-variables}

Usa `XEC_VARS_` per i dati di configurazione. Ogni underscore diventa un separatore di percorso
e i valori rimangono stringhe:

```bash
XEC_VARS_DATABASE_HOST=db.example.com pnpm exec xec config get vars.database.host
```

Questo sovrascrive `vars.database.host`, non `vars.database_host`. Per una chiave contenente
un underscore, dichiara la chiave in YAML e fai riferimento a una variabile d'ambiente ordinaria
con `${env.NAME}`. Non usare nomi `XEC_` arbitrari per le impostazioni dell'applicazione.
Il loader mappa i nomi con prefisso su percorsi di configurazione; i percorsi non supportati
possono fallire la validazione. La versione in sviluppo rifiuta i tentativi di definire `tasks` o `profiles`
tramite sovrascritture d'ambiente.

### Segreti {#3-secret-variables}

Il provider di segreti `env` legge `SECRET_` per impostazione predefinita. Ad esempio,
`${secrets.api-key}` legge `SECRET_API_KEY`: la chiave viene convertita in maiuscolo e i punti o i trattini
diventano underscore. Fornisci il valore tramite l'ambiente del processo Xec,
non tramite un file committato o un argomento da riga di comando. Vedi [gestione dei segreti](#secret-management).

### Variabili dell'applicazione {#4-user-environment-variables}

Nomi come `APP_API_URL`, `NODE_ENV` e `PATH` appartengono all'applicazione o
all'host. Xec li legge tramite `${env.NAME}` nella configurazione o `process.env.NAME`
in uno script locale. Usa un prefisso dell'applicazione anziché il prefisso riservato `XEC_`.
Preserva le variabili dell'host come `HOME` e `PATH` a meno che l'operazione non richieda
esplicitamente un valore diverso.

## Utilizzo delle variabili d'ambiente {#using-environment-variables}

### Valori di configurazione {#in-configuration-files}

```yaml
version: '1.0'
vars:
  apiUrl: ${env.APP_API_URL:http://localhost:3000}
  mode: ${env.NODE_ENV:development}
```

Un valore non impostato privo di valore predefinito genera un errore. Una stringa vuota è un valore fornito;
non attiva il valore predefinito. L'interpolatore in sviluppo accetta sia
`${env.NAME:default}` che `${env.NAME:-default}` con la stessa semantica **solo se non impostato**;
questo non equivale all'operatore `:-` (vuoto o non impostato) della shell.

I valori d'ambiente, i parametri dei task, i risultati dei segreti e l'output dei comandi restano
letterali in sviluppo, anche quando il loro testo contiene `${cmd:...}`. I template di configurazione
sottoposti a revisione possono fare riferimento ad altre variabili; i dati a runtime non possono
diventare ricorsivamente testo di template eseguibile. Questo non rende un file di configurazione
una sandbox: le espressioni `${cmd:...}` scritte dall'autore sono codice eseguibile e richiedono
[attendibilità della configurazione](../../commands/built-in/config.md).

### Task di comando {#in-tasks}

```yaml
version: '1.0'
tasks:
  show-mode:
    command: node -e 'console.log(process.env.NODE_ENV)'
    env:
      NODE_ENV: ${env.APP_MODE:development}
```

Esegui `pnpm exec xec run show-mode`. Il campo `env` del task fornisce valori ai processi figli;
non sostituisce l'ambiente locale ereditato. Per un task multi-step,
i valori dello step sovrascrivono quelli del task, e le opzioni di esecuzione esplicite sovrascrivono entrambi.
I valori predefiniti del target vengono applicati prima dei valori del task/esecuzione. Un target remoto riceve
i suoi valori dichiarati; non dare per scontato che l'intero ambiente locale venga inoltrato.

Per gli argomenti dei comandi interpolati, lascia che Xec gestisca l'escaping. In sviluppo,
`${params.name}` è trattato come dato, anche all'interno di normali parole quotate POSIX/PowerShell.
I riferimenti dopo escape di shell, nei commenti o in programmi shell annidati ambigui vengono rifiutati;
gli array di argomenti non possono apparire tra virgolette. Preferisci l'interpolazione non quotata
e `argv` esplicito quando possibile. Non costruire testo di comandi shell a partire da stringhe non attendibili.

### Script {#in-scripts}

Il campo `script` di un task è un percorso di file, non un corpo JavaScript inline. Questo script verifica
la presenza senza stampare le credenziali:

```ts
// verify-environment.ts
const required = ['APP_API_URL', 'SECRET_API_KEY'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}
console.log('Required environment variables are present');
```

Esegui `pnpm exec xec run ./verify-environment.ts`. Gli script vengono eseguiti localmente nel processo Xec.
I valori predefiniti dell'ambiente del task/target si applicano al loro motore di comando `$target`;
non riscrivono `process.env`, non spostano lo script su una macchina remota né
isolano le sue importazioni. Usa un task di comando per avere un processo figlio di proprietà separata.

## Precedenza delle variabili d'ambiente {#environment-variable-precedence}

Le sorgenti di configurazione vengono unite dalla priorità più bassa alla più alta:

1. Valori predefiniti integrati.
2. Configurazione globale in `XEC_HOME_DIR` (normalmente `~/.xec`).
3. Configurazione del progetto.
4. Il file selezionato da `XEC_CONFIG`.
5. Sovrascritture d'ambiente con prefisso come `XEC_VARS_PORT`.
6. Le sovrascritture di variabili e target del profilo attivo.

I valori del profilo possono quindi sovrascrivere `XEC_VARS_PORT`. Questa è la precedenza di
configurazione, separata dall'unione dell'ambiente dei processi figli. Per un valore non segreto,
ispeziona il risultato con `pnpm exec xec config get vars.port`; non esportare nei log CI
la configurazione risolta contenente credenziali.

## Impostazione delle variabili d'ambiente {#setting-environment-variables}

### Invocazione o shell corrente {#shell-export}

Sulle shell POSIX, anteponi alla singola invocazione:

```bash
APP_MODE=development pnpm exec xec run show-mode
```

In PowerShell, imposta l'ambiente del processo prima di invocare lo stesso comando:

```powershell
$env:APP_MODE = 'development'
pnpm exec xec run show-mode
```

Questi esempi presuppongono il task `show-mode` visto sopra. Non creano un'impostazione
persistente sull'host né distribuiscono un'applicazione.

### File `.env` {#env-files}

Xec non carica automaticamente i file `.env` e `dotenv` non è un provider di segreti
implementato. Usa l'iniezione d'ambiente del tuo gestore CI/servizi oppure un loader
di file d'ambiente esplicito e attendibile prima di avviare Xec. Il comando `source` della shell
esegue un file come codice; non è un parser dotenv sicuro. Evita `export $(cat .env |
xargs)`, che perde il quoting e può esporre valori. Tieni i file `.env` reali fuori dal
controllo di versione; un `.env.example` dovrebbe contenere solo nomi e valori predefiniti innocui.

### Job CI {#cicd-systems}

Fornisci i segreti utilizzando l'ambiente protetto del sistema CI, limitato allo step
che ne ha bisogno. Installa le dipendenze bloccate del progetto prima di `pnpm exec xec run
<task>`. Verifica quali revisioni dei workflow e quali contributi non attendibili possono accedere
a quei valori. Xec non configura i permessi CI, non effettua il provisioning dei segreti né rende sicuro
un deployment ripetuto semplicemente perché è definito come task.

### GitHub Actions {#github-actions}

Imposta gli input non segreti nella mappa `env` del job/step e inietta le credenziali dallo
store dei segreti del repository o dell'ambiente. Limita gli ambienti di deployment e i
permessi indipendentemente da Xec. Sono necessari un checkout, l'installazione delle dipendenze e uno
step `run` esplicito; un blocco `env` da solo non costituisce un workflow.

### GitLab CI {#gitlab-ci}

Usa variabili CI protette limitate all'ambiente e al job previsti. Il mascheramento
dei log non impedisce a un job di leggere il proprio ambiente; verifica il codice del job e
l'affidabilità del runner prima di fornire credenziali.

### Jenkins {#jenkins}

Associa le credenziali all'interno dello stage della pipeline pertinente. Invoca lì lo stesso comando
di progetto Xec bloccato; non inserire valori di credenziali nelle stringhe dei comandi shell né
persisterli nella configurazione di progetto generata.

## Selezione del profilo tramite ambiente {#profile-selection-via-environment}

### Predefinito di sessione {#default-profile}

`XEC_PROFILE` seleziona un profilo dichiarato per i comandi che caricano la configurazione del progetto.
Non influisce su uno script indipendente semplicemente perché è impostata.
Usa un ambiente esplicito o un job CI sottoposto a revisione invece di dedurre un profilo di produzione
dal nome utente, dal nome del branch o dalla presenza di `CI`.

### Singola invocazione {#override-profile}

```bash
XEC_PROFILE=staging pnpm exec xec run show-mode
```

Questo presuppone l'esistenza di un profilo `staging`. Un profilo esplicito passato da un chiamante
API ha la precedenza su `XEC_PROFILE`. Vedi [profili](../profiles/overview.md)
per le dichiarazioni e l'ereditarietà.

### Selezione esplicita nell'automazione {#dynamic-profile-selection}

Un job CI può scegliere un profilo sottoposto a revisione dal proprio input d'ambiente dichiarato.
Valida quella scelta prima di invocare Xec e rifiuta valori sconosciuti; non usare la
produzione come fallback per un branch o un utente non riconosciuto.

## Gestione dei segreti {#secret-management}

### Provider d'ambiente {#environment-based-secrets}

```yaml
version: '1.0'
secrets:
  provider: env
  config:
    prefix: SECRET_
vars:
  apiKey: ${secrets.api-key}
```

Fornisci `SECRET_API_KEY` prima di caricare questa configurazione. Un valore vuoto dal provider
viene trattato come mancante; non usare un segreto vuoto come sentinella. I provider
implementati sono `local`, `env` e `git`; Vault, AWS Secrets Manager, 1Password e
dotenv non sono implementati. La ricerca dei segreti dispone anche di un fallback d'ambiente `SECRET_`;
un prefisso di provider personalizzato non costituisce un confine di isolamento.

Le scritture del provider su `env` modificano solo il processo corrente. Non persistono
tra le invocazioni né aggiornano uno store di segreti CI. Non inserire segreti in `vars` a meno che
un consumer non necessiti di quel valore risolto, e non stampare mai l'intero risultato.

## Debug delle variabili d'ambiente {#debugging-environment-variables}

### Tracciare un input non segreto {#trace-variable-resolution}

Segui l'input nominato attraverso l'ambiente dell'host, il riferimento di configurazione e
l'assegnazione `env` del processo figlio. Ispeziona la presenza a ogni confine anziché
stampare tutti i valori dell'ambiente o della configurazione. L'[elenco di precedenza](#environment-variable-precedence)
spiega quale profilo dichiarato può sovrascriverlo.

### Testare una sovrascrittura {#test-variable-override}

```bash
XEC_VARS_PORT=3000 pnpm exec xec config get vars.port
```

Usa un valore innocuo e il profilo previsto dal progetto. Questo verifica la risoluzione,
non se l'applicazione accetta quella porta né se un processo remoto l'ha ricevuta.

## Pattern comuni {#common-patterns}

### Sviluppo {#development-environment}

Mantieni gli indirizzi API locali e le modalità in un profilo di sviluppo o in valori predefiniti non segreti.
Richiedi le credenziali in modo esplicito. Evita un `DEBUG=*` generico negli esempi che potrebbero
essere copiati in ambienti condivisi.

### Produzione {#production-environment}

Lascia che sia il gestore di servizi o l'ambiente CI protetto a fornire i segreti a runtime.
Seleziona esplicitamente il target di deployment e il profilo. Non salvare una configurazione
risolta contenente credenziali come artefatto di rilascio riutilizzabile.

### Docker {#docker-environment}

Dichiara l'ambiente del container tramite il target Docker o la sua configurazione di
deployment proprietaria. Non incorporare segreti nelle istruzioni `ENV` del Dockerfile o nei layer dell'immagine.
Il `process.env` locale non è l'ambiente del container.

### Kubernetes {#kubernetes-environment}

Usa i riferimenti a Environment/Secret sottoposti a revisione del workload e i controlli di accesso Kubernetes.
Passare valori a un comando `kubectl exec` non aggiorna un Deployment
né effettua la rotazione dei suoi pod. Xec non fornisce implicitamente tali effetti sul ciclo di vita.

## Migliori pratiche di sicurezza {#security-best-practices}

### Tenere le credenziali fuori dal codice sorgente {#1-never-commit-secrets}

Tieni credenziali, file d'ambiente reali e configurazioni risolte fuori da Git.
Ignorare un file dopo averlo committato non ne rimuove la cronologia; effettua la rotazione delle
credenziali esposte tramite il rispettivo proprietario. Usa i [provider di segreti](#secret-management) per
fornire dati senza incorporarli nel testo dei comandi.

### Scegliere il proprietario del segreto {#2-use-secret-management}

Usa il provider proprietario della credenziale, con accesso limitato all'operazione.
Una variabile d'ambiente è un mezzo di trasporto per un valore, non uno storage crittografato né un
servizio persistente di gestione dei segreti.

### Validare prima degli effetti {#3-validate-required-variables}

Verifica i nomi richiesti, i formati dei valori e il target selezionato prima di avviare una
mutazione. Una dipendenza di task o un controllo esplicito in uno script può gestire questa validazione;
non esiste un contratto task `hooks.before`. Un dry-run è un'anteprima, non un permesso
per saltare la validazione né la prova che un deployment avrà successo.

### Limitare l'output {#4-sanitize-output}

Segnala i nomi delle variabili mancanti, non i loro valori. La redazione diagnostica è una
rete di sicurezza, non la garanzia che ogni segreto specifico dell'applicazione venga riconosciuto.
`stdout`/`stderr` grezzi dell'API sono intenzionalmente disponibili al chiamante; sanitizza ciò che
pubblichi nei log o nei report.

### Limitare gli input del processo figlio {#5-use-minimal-exposure}

Una mappa `env` normalmente si **unisce** alle variabili locali ereditate. Non è una
allowlist. Il Core in sviluppo supporta `envMode: 'replace'` locale esplicito, inoltrato anche
dalle operazioni Pipeline e di rilascio. Questa modalità passa solo la mappa fornita,
includendo un `PATH` esplicito quando richiesto; una mappa omessa significa un ambiente vuoto.
Gli adapter remoti rifiutano la modalità di sostituzione prima dell'esecuzione. Vedi
[ambienti Pipeline](../../ops/pipeline.md) e [input di rilascio](../../ops/release.md).

La modalità di sostituzione limita gli input del processo; non isola in sandbox l'accesso al filesystem, alla rete
o al kernel. Il campo `env` dei task YAML non la abilita. Scegli l'API di esecuzione appropriata
e l'identità di processo/container con privilegio minimo per l'operazione.

## Risoluzione dei problemi {#troubleshooting}

### Valori mancanti {#variable-not-found}

Verifica la presenza senza esporre il valore:

```bash
pnpm exec xec -e 'console.log("APP_API_URL present:", process.env.APP_API_URL !== undefined)'
```

Se il caricamento della configurazione fallisce, verifica che la variabile sia esportata nel processo
Xec e che maiuscole/minuscole corrispondano. Un valore in un file shell padre o su un servizio remoto non è
automaticamente disponibile localmente. Ispeziona solo chiavi di configurazione note e non segrete.

### Precedenza inattesa {#variable-not-overriding}

Controlla il profilo attivo e l'ordine delle sorgenti di configurazione riportato sopra. `XEC_VARS_APP_NAME`
indica `vars.app.name`, non `vars.app_name`. Le sovrascritture d'ambiente sono stringhe;
valida/converti gli input applicativi numerici o booleani al confine di proprietà.
Rimuovi `XEC_DEBUG` dopo la diagnosi ed esamina qualsiasi log di debug prima di condividerlo.

### Caratteri speciali {#special-characters}

Quota i valori secondo le regole della shell host prima dell'avvio di Xec. Ad esempio, gli apici
singoli POSIX preservano letteralmente `$`, backtick e spazi:

```bash
APP_LABEL='release $candidate with spaces' pnpm exec xec -e 'console.log(process.env.APP_LABEL)'
```

L'interpolazione di Xec e il parsing della shell sono fasi distinte. Evita un secondo parsing shell
dei dati a runtime; usa argomenti di template o `argv` esplicito tramite Core.

## Note specifiche per piattaforma {#platform-specific-notes}

### Linux e macOS {#linuxmacos}

Gli export influenzano la shell corrente e i suoi discendenti. Un gestore di servizi può usare
un ambiente diverso da una shell interattiva. Non dare per scontato che modificare un file di
avvio della shell aggiorni un servizio già in esecuzione.

### Windows {#windows}

`$env:NAME` di PowerShell e `set NAME=value` di CMD influenzano l'albero dei processi corrente.
Le impostazioni persistenti utente/macchina influenzano i processi futuri, non un'istanza Xec
in esecuzione. Usa `;` per le liste di directory dei comandi con la CLI in sviluppo.

### WSL {#wsl}

I processi Windows e WSL hanno convenzioni di ambiente e di percorso distinte. Inoltra
solo i valori nominali necessari; non condividere un intero ambiente contenente segreti
né mescolare percorsi di comandi Windows con quelli Linux.

## Configurazione manutenibile {#best-practices}

### Documentare i nomi richiesti {#1-document-required-variables}

Per ciascun input, documenta il proprietario, il formato atteso, se è obbligatorio e
se può comparire nei log. Un elenco in un README è documentazione, non validazione
eseguibile; il task o l'applicazione deve eseguire il controllo.

### Fornire esempi innocui {#2-provide-example-configuration}

Un `.env.example` può elencare valori predefiniti locali non segreti e segnaposto vuoti per
le credenziali richieste. Spiega come il runtime scelto lo carica; Xec non carica
implicitamente i file semplicemente perché hanno quel nome.

### Mantenere i namespace chiari {#4-use-consistent-naming}

Riserva `XEC_` per le impostazioni e le sovrascritture di Xec. Usa un prefisso applicativo stabile per
i valori ordinari e il prefisso configurato del provider di segreti per le credenziali.

### Raggruppare la configurazione intenzionalmente {#5-group-related-variables}

Usa oggetti `vars` annidati per le impostazioni correlate e validale insieme. Ricorda
che `XEC_VARS_DATABASE_HOST` indirizza un percorso annidato; gli underscore sono separatori,
non caratteri letterali in quella sintassi di sovrascrittura.

## Vedi anche {#see-also}

- [Variabili](./overview.md): riferimenti e interpolazione.
- [Profili](../profiles/overview.md): configurazione specifica per ambiente sottoposta a revisione.
- [Comandi di configurazione](../../commands/built-in/config.md): ispezione e attendibilità.
- [Task](../tasks/overview.md): operazioni eseguibili e dipendenze.
