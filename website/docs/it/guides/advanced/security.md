---
sidebar_position: 3
title: "Best practice per la sicurezza"
description: "Utilizzo delle credenziali, confini dei comandi e target remoti verificati in Xec"
slug: "/it/docs/guides/advanced/security"
locale: "it"
canonicalId: "guides/advanced/security"
canonicalSha256: "956bb70462a56e66"
---

# Best practice per la sicurezza {#security-best-practices}

## Problema {#problem}

L'automazione eredita i privilegi dell'account che la esegue. Vincola ogni comando
al target previsto, valida gli input applicativi e limita le credenziali alla sola
operazione che ne ha bisogno.

## Prerequisiti {#prerequisites}

- CLI di Xec e relativi pacchetti pubblici
- Un account con i permessi richiesti dall'operazione
- Identità host SSH verificate in modo indipendente per i target remoti
- Un provider di credenziali configurato per l'ambiente

## Soluzione {#solution}

### Diagnostica dei comandi {#command-diagnostics}

Xec maschera le forme di credenziali riconosciute negli errori dei comandi, nell'output acquisito e
negli eventi. Registra i segreti a runtime prima che possano comparire in un comando o nel relativo
output. Usa il gestore dei segreti esistente per recuperarne il valore.

```typescript
import { registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const password = await secrets.getRequired('service-password');
if (!registerSecret(password)) throw new Error('Secret is too short to register');
```

Il provider di ambiente predefinito legge `SECRET_SERVICE_PASSWORD` per questa chiave.
La redazione diagnostica copre il valore registrato. Limita separatamente l'accesso alla memoria del processo,
alle variabili d'ambiente e ai programmi esterni.

### Passaggio 1: Gestione sicura delle credenziali {#step-1-secure-credential-management}

`SecretManager` fornisce il contratto condiviso del provider. I tipi di provider implementati
sono `env`, `local` e `git`. Configurane uno esplicitamente e fai fallire una credenziale
mancante prima di avviare un'operazione. Il provider di ambiente archivia i
valori per il processo corrente. La sua origine può essere uno store di segreti CI oppure
l'ambiente di credenziali approvato dall'operatore.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');

await $.exec('docker', {
  args: ['login', 'registry.example.com', '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
  timeout: '30s',
});
```

Qui il token raggiunge Docker tramite standard input. Limita l'account del registry
ai soli repository e alle sole operazioni necessarie. L'archiviazione dei provider Local e Git ha
i propri requisiti di chiave e accesso. [Configurazione dei provider di segreti](../../ops/secrets.md)

### Passaggio 2: Validazione e sanificazione dell'input {#step-2-input-validation-and-sanitization}

Seleziona i comandi tra operazioni di proprietà dell'applicazione. Passa l'input come argomenti e
usa il terminatore delle opzioni dell'eseguibile ove supportato. `shell: false` preserva
il vettore degli argomenti locale.

```typescript
import { $ } from '@xec-sh/core';

const branch = process.argv[2];
if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch)) {
  throw new Error('Provide a branch name');
}
await $.exec('git', { args: ['check-ref-format', '--branch', branch], shell: false });
await $.exec('git', { args: ['show', '--stat', '--end-of-options', branch], shell: false });
```

Per i comandi shell, l'interpolazione con tag esegue l'escape dei valori per la shell target.
Lo script è proprietario della sintassi shell e del nome dell'eseguibile.

```typescript
import { $ } from '@xec-sh/core';

const fileName = process.argv[2];
if (!fileName) throw new Error('Provide a file name');
await $`ls -ld -- ${fileName}`;
```

Per l'accesso ai file limitato a una directory, risolvi il percorso reale e verifica
il contenimento. La lettura seguente richiede che la directory e le relative directory padre siano
di proprietà di un account attendibile, in modo che un altro attore non possa sostituire i percorsi dopo il
controllo.

```typescript
import { realpath, readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const root = await realpath('./reports');
const requested = process.argv[2];
if (!requested) throw new Error('Provide a report path');
const file = await realpath(resolve(root, requested));
const inside = relative(root, file);
if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith(`..${sep}`)) {
  throw new Error('Report must be inside the configured directory');
}
const content = await readFile(file, 'utf8');
console.log(content);
```

Timeout dei comandi e limiti di output delimitano l'uso delle risorse. Operano entro i
permessi del processo. Usa una sandbox del sistema operativo, una policy di container o un account
dedicato quando esegui programmi non attendibili.

### Passaggio 3: Connessioni SSH e remote sicure {#step-3-secure-ssh-and-remote-connections}

Usa un file `known_hosts` popolato a partire da un'identità verificata in modo indipendente. La modalità
strict di Xec rifiuta le chiavi sconosciute o modificate.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $, dispose } from '@xec-sh/core';

const server = $.ssh({
  host: 'deploy.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'deploy_ed25519'),
  knownHostsPath: join(homedir(), '.ssh', 'known_hosts'),
  hostKeyChecking: 'strict',
});

try {
  console.log(await server`id -un`.timeout('10s').text());
} finally {
  await dispose();
}
```

Un cambio della chiave host richiede la verifica tramite il canale di gestione attendibile del
server. `ssh-keyscan` può raccogliere una chiave candidata, ma accettarne l'output
senza verifica indipendente significherebbe fidarsi del percorso di rete sotto test.
Usa una chiave di deployment dedicata e limita i privilegi dell'account remoto.

### Passaggio 4: Operazioni sicure sui file {#step-4-secure-file-operations}

Crea le credenziali temporanee dentro una directory privata, usa la creazione esclusiva
e attendi la pulizia. Questo esempio scrive una credenziale sintetica solo nella propria
nuova directory.

```typescript
import { chmod, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'xec-private-'));
try {
  await chmod(directory, 0o700);
  const file = await open(join(directory, 'credential.txt'), 'wx', 0o600);
  try {
    await file.writeFile('synthetic-example-credential', 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
} finally {
  await rm(directory, { recursive: true });
}
```

I permessi mostrati si applicano ai filesystem POSIX. Configura ACL equivalenti su
Windows. L'eliminazione di un file ne rilascia la voce nella directory. La cifratura a riposo e le
policy sul ciclo di vita delle chiavi offrono protezione per le copie conservate da snapshot,
backup e dispositivi di archiviazione.

### Passaggio 5: Audit logging e monitoraggio {#step-5-audit-logging-and-monitoring}

Sottoscriviti agli eventi del motore e registra un piccolo schema esplicito. Il core maschera
gli eventi dei comandi. Il contesto aggiunto dall'applicazione dovrebbe contenere identificatori ed
esiti anziché credenziali o interi ambienti.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '10s' });
engine.on('command:start', event => {
  console.log(JSON.stringify({
    event: 'command:start',
    at: event.timestamp,
    adapter: event.adapter,
    command: event.command,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    event: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});
engine.on('command:error', event => {
  console.error(JSON.stringify({ event: 'command:error', at: event.timestamp, error: event.error }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

Inoltra questi record al servizio di logging dell'ambiente e configurane
conservazione, controlli di accesso e monitoraggio della consegna.

## Best practice {#best-practices}

- Fissa il target remoto, l'identità host e l'artefatto di deployment.
- Mantieni i valori segreti nel provider condiviso e nel flusso di redazione.
- Assegna all'automazione credenziali dedicate con l'ambito necessario.
- Usa lo standard input per le credenziali quando il programma target lo supporta.
- Valida i percorsi e i nomi delle operazioni prima che un comando possa modificare lo stato.
- Attendi la terminazione del processo e verifica lo stato risultante dell'applicazione.

## Errori comuni {#common-pitfalls}

Una blocklist di comandi lascia comunque disponibili sintassi ed eseguibili alternativi.
Definisci l'operazione consentita e validane gli argomenti. Per codice arbitrario,
applica l'isolamento al confine del sistema operativo o del container.

Un timeout del trasporto può lasciare sconosciuto l'esito di una mutazione remota. Ispeziona lo
stato durevole dell'applicazione prima di decidere se ritentare. [Gestione degli errori](./error-handling.md)

## Risoluzione dei problemi {#troubleshooting}

### Problema: Errori Permission Denied {#issue-permission-denied-errors}

Ispeziona l'account previsto e i permessi dei file prima di modificarli.

```bash
id
ls -ld ~/.ssh
ls -l ~/.ssh/deploy_ed25519
```

Per una chiave di deployment POSIX di proprietà, i permessi consueti sono `0700` su `.ssh`
e `0600` sulla chiave privata. Regola solo i file interessati.

### Problema: Autenticazione con chiave SSH non riuscita {#issue-ssh-key-authentication-failing}

Verifica il percorso della chiave, il nome utente remoto e la voce host verificata. Usa lo stesso
account e la stessa chiave nella policy di accesso del server.

```bash
ssh-keygen -F deploy.example.com -f ~/.ssh/known_hosts
ssh -o StrictHostKeyChecking=yes -i ~/.ssh/deploy_ed25519 deploy@deploy.example.com id -un
```

### Problema: Segreto non trovato {#issue-secret-not-found}

Verifica la presenza senza stampare il valore.

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
console.log(await secrets.has('registry-token') ? 'Credential configured' : 'Credential missing');
```

Questo provider usa `SECRET_REGISTRY_TOKEN`. Ispeziona la configurazione del provider quando
la credenziale è stata archiviata con un altro prefisso o provider.

### Problema: Log di audit troppo grande {#issue-audit-log-growing-too-large}

Configura rotazione e conservazione nel raccoglitore dei log. Verifica la consegna prima di
ritirare i record locali e conserva i record necessari per il ripristino del deployment.

## Guide correlate {#related-guides}

- [Provider di segreti](../../ops/secrets.md)
- [Gestione degli errori](./error-handling.md)
- [Gestione dei server](../infrastructure/server-management.md)
