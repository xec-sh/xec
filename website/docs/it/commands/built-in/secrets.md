---
title: "secrets"
description: "Gestisci i segreti in modo sicuro dalla CLI"
slug: "/it/docs/commands/built-in/secrets"
locale: "it"
canonicalId: "commands/built-in/secrets"
canonicalSha256: "4e70e4c993dbedab"
---

# secrets {#secrets}

Gestisci in modo sicuro i segreti e i dati di configurazione sensibili.

## Sinossi {#synopsis}

```bash
xec secrets [subcommand] [args...] [options]
xec secret [subcommand] [args...] [options]  # Alias
xec s [subcommand] [args...] [options]       # Short alias
```

## Descrizione {#description}

Il comando `secrets` fornisce archiviazione e gestione sicure per dati sensibili come password, chiavi API, token e certificati. I segreti sono crittografati a riposo e possono essere referenziati nei file di configurazione e negli script.

## Sottocomandi {#subcommands}

### set {#set}

Imposta il valore di un segreto. Su terminale il valore viene richiesto con un
prompt mascherato; quando stdin viene passato tramite pipe, l'input in pipe
diventa il valore (meno un carattere di newline finale).

```bash
xec secrets set <key> [options]
```

**Opzioni:**
- `--value <value>` - Valore del segreto. Visibile nell'elenco dei processi mentre
  il comando è in esecuzione — preferisci il prompt o stdin.

**Esempi:**
```bash
# Interactive mode (recommended - secure prompt)
xec secrets set DATABASE_PASSWORD

# Piped stdin (recommended for scripts and CI)
printf '%s' "$DB_PASS" | xec secrets set DATABASE_PASSWORD
xec secrets set JWT_PRIVATE_KEY < private.key

# --value works, but the value is visible in `ps` and shell history
xec secrets set API_KEY --value "sk-1234567890abcdef"
```

### get {#get}

Recupera il valore di un segreto.

```bash
xec secrets get <key>
```

**Esempi:**
```bash
# Get secret value (outputs to stdout)
xec secrets get DATABASE_PASSWORD

# Use in scripts
DB_PASS=$(xec secrets get DATABASE_PASSWORD)

# Use in other commands
curl -H "Authorization: Bearer $(xec secrets get API_TOKEN)" https://api.example.com
```

### list {#list}

Elenca tutte le chiavi dei segreti (i valori non vengono mai mostrati).

```bash
xec secrets list
xec secrets ls  # Alias
```

`-o json` restituisce `{ "secrets": [...], "total": n }` e funziona sia
specificato sul sottocomando sia sul gruppo — `secrets list -o json` e
`secrets -o json list` rappresentano la stessa richiesta. (Ogni flag standard
mancava qui fino alla versione 0.10.2: questo comando usava un proprio parser e
rispondeva "unknown option" a `-o`.)

**Esempi:**
```bash
# List all secrets
xec secrets list

# Output:
# Found 3 secrets:
#   • DATABASE_PASSWORD
#   • API_KEY  
#   • JWT_PRIVATE_KEY
```

### delete {#delete}

Elimina un segreto.

```bash
xec secrets delete <key> [options]
xec secrets rm <key> [options]  # Alias
```

**Opzioni:**
- `-f, --force` - Salta il prompt di conferma

**Esempi:**
```bash
# Delete with confirmation
xec secrets delete OLD_API_KEY

# Force delete without confirmation
xec secrets delete OLD_API_KEY --force
```

### generate {#generate}

Genera un segreto casuale.

```bash
xec secrets generate <key> [options]
```

**Opzioni:**
- `-l, --length <length>` - Lunghezza del segreto (predefinita: 32)
- `-f, --force` - Sovrascrive un segreto esistente senza conferma

**Esempi:**
```bash
# Generate 32-character secret
xec secrets generate SESSION_SECRET

# Generate custom length
xec secrets generate API_SECRET -l 64

# Force overwrite existing
xec secrets generate TEMP_TOKEN -l 16 --force
```

### export {#export}

Esporta i segreti (ATTENZIONE: produce testo in chiaro).

```bash
xec secrets export [options]
```

**Opzioni:**
- `-f, --format <format>` - Formato di output: json, env (predefinito: json)
- `--force` - Salta l'avviso di conferma

**Esempi:**
```bash
# Export as JSON (with warning prompt)
xec secrets export

# Export as environment variables
xec secrets export -f env

# Skip confirmation (dangerous!)
xec secrets export --force
```

### import {#import}

Importa i segreti da file o da stdin.

```bash
xec secrets import [options]
```

**Opzioni:**
- `-f, --file <file>` - File di input (usa stdin se non specificato)
- `--format <format>` - Formato di input: json, env (predefinito: json)

**Esempi:**
```bash
# Import from JSON file
xec secrets import -f secrets.json

# Import from environment format
xec secrets import -f .env --format env

# Import from stdin
cat secrets.json | xec secrets import

# Import environment variables from stdin
echo "SECRET_API_KEY=value123" | xec secrets import --format env
```

## Modalità interattiva {#interactive-mode}

Quando viene chiamato senza argomenti, il comando secrets entra in modalità interattiva:

```bash
xec secrets
```

La modalità interattiva offre un'interfaccia a menu per tutte le operazioni sui segreti con prompt di sicurezza e validazione avanzati. Richiede un terminale; in una pipe o in CI esce con un errore indicando i sottocomandi da usare al suo posto.

## Uso non interattivo {#non-interactive-use}

Quando stdout non è un terminale (una pipe, CI, `NO_COLOR`), l'output è composto
solo da righe semplici — senza spinner, riquadri o colori — così la sostituzione
di comando cattura valori puliti:

```bash
VAL=$(xec secrets get API_KEY)       # the value, nothing else
xec secrets list | xargs -n1 echo    # bare keys, one per line
TOKEN=$(xec secrets generate token)  # generated value alone on stdout
```

I messaggi di stato vengono inviati su stderr. Qualsiasi operazione che
richiederebbe un prompt — conferme di `delete` ed `export`, `generate` su una
chiave esistente — viene rifiutata senza `--force` invece di rimanere bloccata.

## Archiviazione dei segreti {#secret-storage}

### Crittografia {#encryption}

I segreti vengono crittografati con algoritmi conformi agli standard di settore:

- **Algoritmo**: AES-256-GCM
- **Derivazione della chiave**: scrypt, che è memory-hard e quindi resiste agli
  attacchi GPU a differenza di PBKDF2
- **Salt**: Univoco per segreto
- **IV**: Univoco per segreto

### Posizione di archiviazione {#storage-location}

I segreti appartengono al progetto da cui vengono utilizzati. L'archivio risiede
accanto alla configurazione:

:::filetree{title="<project>/.xec/secrets/"}
- `.gitignore` — Scritto al primo utilizzo; esclude l'intera directory
- `.index.json` — Quali chiavi esistono, non i loro valori
- `<sha256>.secret` — Un record crittografato per chiave, permessi 0600
:::
Il file `.gitignore` si trova all'interno dell'archivio deliberatamente. I segreti
risiedono nell'albero di lavoro, a un solo `git add -A` dall'essere pubblicati, e
una credenziale nella cronologia di un repository non viene rimossa eliminando
il file in seguito — quindi l'archivio esclude se stesso anziché affidarsi al fatto
che qualcuno ci abbia pensato prima del primo commit. Se modifichi quel file, le
tue modifiche vengono mantenute.

Un archivio sotto `~/.xec/secrets/` proveniente da una versione precedente non
viene letto né spostato. `xec secrets` lo segnala una volta sola, indicando il
comando per copiare ciò che desideri:

```bash
cp -R ~/.xec/secrets/. .xec/secrets/
```

### Supporto dei provider {#provider-support}

Sono implementati tre provider:

- **local** (predefinito): file crittografati, come descritto sopra
- **env**: legge dall'ambiente del processo; utile in CI, dove la piattaforma
  custodisce già i segreti
- **git**: record crittografati committati insieme al codice, per i team che li
  condividono in questo modo

`vault`, `1password`, `aws-secrets` e `dotenv` sono nomi riconosciuti ma non
implementati. Configurarne uno genera un errore anziché un fallback silenzioso
a `local` — un fallback ti farebbe credere che i tuoi valori risiedano in un
posto in cui in realtà non si trovano.

## Uso dei segreti {#using-secrets}

### Da riga di comando {#on-the-command-line}

`secret://name` in `--env` legge il valore localmente e lo recapita attraverso
l'ambiente del processo remoto:

```bash
xec secrets set pgpw
xec on hosts.db "psql -c '\\dt'" -e PGPASSWORD=secret://pgpw
xec in containers.app "./migrate.sh" -e PGPASSWORD=secret://pgpw
```

Scritto letteralmente — `-e PGPASSWORD=hunter2` — il valore finisce nella
cronologia della shell, in qualsiasi log che riporti l'invocazione e in `ps` sul
lato remoto. Un riferimento non entra mai a far parte della riga di comando:
SSH, docker e kubectl trasmettono ciascuno l'ambiente fuori banda.

Il valore viene inoltre registrato nel masker prima di essere trasmesso, così da
essere oscurato negli eco dei comandi, nell'output in streaming, negli eventi e
nei messaggi di errore anche se il comando lo stampa:

```console
$ xec in app 'echo "connecting with $PGPASSWORD"' -e PGPASSWORD=secret://pgpw
connecting with [REDACTED]
```

Un riferimento a una chiave non presente fallisce prima che venga eseguito
qualsiasi comando ovunque, indicando il nome della chiave.

## Uso dei segreti nella configurazione {#using-secrets-in-configuration}

### Interpolazione delle variabili {#variable-interpolation}

Referenzia i segreti nei file di configurazione:

```yaml
# .xec/config.yaml
vars:
  DATABASE_URL: "postgresql://user:${secret:DATABASE_PASSWORD}@localhost/myapp"
  API_ENDPOINT: "https://api.example.com"
  
targets:
  hosts:
    production:
      host: prod.example.com
      username: deployer
      privateKey: ~/.ssh/id_rsa
      passphrase: "${secret:SSH_PASSPHRASE}"
```

### Parametri dei task {#task-parameters}

Usa i segreti nelle definizioni dei task:

```yaml
tasks:
  deploy:
    description: Deploy to production
    steps:
      - name: Deploy
        command: |
          docker run --rm \
            -e DATABASE_PASSWORD="${secret:DATABASE_PASSWORD}" \
            -e API_KEY="${secret:API_KEY}" \
            myapp:latest
```

### Accesso negli script {#script-access}

Accedi ai segreti negli script:

```javascript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const dbPassword = await secrets.get('DATABASE_PASSWORD');
const apiKey = await secrets.get('API_KEY');

// Connection string with secret
const connectionString = `postgresql://user:${encodeURIComponent(dbPassword ?? "")}@localhost/myapp`;

// HTTP request with secret
const response = await fetch('https://api.example.com/data', {
  headers: {
    'Authorization': `Bearer ${apiKey}`
  }
});
```

## Validazione dei segreti {#secret-validation}

### Formato delle chiavi {#key-format}

Le chiavi dei segreti devono seguire regole specifiche:

- Iniziare con una lettera (A-Z, a-z)
- Contenere solo lettere, numeri, trattini, punti e underscore
- Esempi: `API_KEY`, `database.password`, `jwt-secret`

### Vincoli sui valori {#value-constraints}

- Lunghezza minima: 1 carattere
- Lunghezza massima: 64KB
- Supporto per dati binari (codificati in base64)
- Codifica di testo UTF-8

## Formati di esportazione {#export-formats}

### Formato JSON {#json-format}

```json
{
  "DATABASE_PASSWORD": "secret123",
  "API_KEY": "sk-1234567890abcdef",
  "JWT_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\n..."
}
```

### Formato Environment {#environment-format}

```bash
export SECRET_DATABASE_PASSWORD="secret123"
export SECRET_API_KEY="sk-1234567890abcdef"
export SECRET_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
..."
```

Nota: il formato Environment antepone `SECRET_` alle chiavi e le converte in maiuscolo sostituendo con underscore.

## Formati di importazione {#import-formats}

### Importazione JSON {#json-import}

```bash
# Create secrets.json
{
  "database-password": "secret123",
  "api.key": "sk-1234567890abcdef"
}

# Import
xec secrets import -f secrets.json
```

### Importazione Environment {#environment-import}

```bash
# Create .env file
SECRET_DATABASE_PASSWORD=secret123
SECRET_API_KEY=sk-1234567890abcdef

# Import (strips SECRET_ prefix)
xec secrets import -f .env --format env
```

## Best practice di sicurezza {#security-best-practices}

### Creazione dei segreti {#secret-creation}

1. **Usa la modalità interattiva** per inserire i segreti (evita la cronologia della shell)
2. **Genera segreti casuali** quando possibile
3. **Usa nomi significativi** che ne indichino lo scopo
4. **Ruota i segreti regolarmente**

```bash
# Good: Interactive input
xec secrets set DATABASE_PASSWORD

# Good: Piped stdin in scripts
printf '%s' "$GENERATED" | xec secrets set DATABASE_PASSWORD

# Bad: Visible in shell history and the process list
xec secrets set DATABASE_PASSWORD --value "secret123"
```

### Utilizzo dei segreti {#secret-usage}

1. **Non registrare mai nei log i valori dei segreti**
2. **Usa variabili d'ambiente** nei processi
3. **Limita l'ambito dei segreti** ai soli componenti necessari
4. **Verifica gli accessi ai segreti**

### Sicurezza dell'archiviazione {#storage-security}

1. **Backup regolari** dell'archivio dei segreti crittografato
2. **Archiviazione sicura dei backup**
3. **Rotazione delle chiavi** per segreti di lunga durata
4. **Monitoraggio degli accessi**

## Backup e ripristino {#backup-and-recovery}

### Backup manuale {#manual-backup}

```bash
# Backup encrypted secrets
cp -r ~/.xec/secrets/ ~/backups/xec-secrets-$(date +%Y%m%d)

# Export for migration (WARNING: plain text)
xec secrets export > secrets-backup.json
```

### Ripristino {#recovery}

```bash
# Restore from backup
cp -r ~/backups/xec-secrets-20231201/ ~/.xec/secrets/

# Import from export
xec secrets import -f secrets-backup.json
```

## Migrazione tra sistemi {#migration-between-systems}

### Esportazione dalla sorgente {#export-from-source}

```bash
# On source system
xec secrets export -f json > secrets.json
```

### Importazione nella destinazione {#import-to-target}

```bash
# On target system
xec secrets import -f secrets.json

# Or via stdin
cat secrets.json | xec secrets import
```

## Risoluzione dei problemi {#troubleshooting}

### Problemi comuni {#common-issues}

**Errori "Permission denied":**
```bash
# Fix permissions
chmod 700 ~/.xec/secrets/
chmod 600 ~/.xec/secrets/*
```

**Errori "Secret not found":**
```bash
# List available secrets
xec secrets list

# Check secret name spelling
xec secrets list | grep -i "partial_name"
```

**Errori "Decryption failed":**
- Indica un archivio dei segreti corrotto o una chiave di crittografia errata
- Ripristina da un backup se disponibile
- Ricrea i segreti se necessario

### Modalità di debug {#debug-mode}

```bash
# Enable debug logging
export XEC_DEBUG=secrets
xec secrets list
```

## Considerazioni sulle prestazioni {#performance-considerations}

- **Caching**: i segreti non vengono memorizzati nella cache per impostazione predefinita per motivi di sicurezza
- **Operazioni batch**: importazione/esportazione per più segreti
- **Archiviazione di rete**: evita i filesystem di rete per l'archiviazione dei segreti
- **Derivazione della chiave**: il primo accesso potrebbe essere più lento a causa di PBKDF2

## Comandi correlati {#related-commands}

- [config](config.md) - Gestisci la configurazione con riferimenti ai segreti
- [run](run.md) - Esegui script con accesso ai segreti
- [inspect](inspect.md) - Ispeziona la configurazione (i segreti vengono mascherati)

## Configurazione {#configuration}

Il comportamento dei segreti può essere configurato in `.xec/config.yaml`:

```yaml
secrets:
  provider: file  # file, keyring, vault
  
  # File provider settings
  file:
    directory: ~/.xec/secrets
    
  # Keyring provider settings
  keyring:
    service: xec
    
  # Vault provider settings
  vault:
    address: https://vault.example.com
    path: secret/xec
```

## Codici di uscita {#exit-codes}

- `0` - Operazione riuscita
- `1` - Errore generico
- `2` - Argomenti non validi
- `3` - Segreto non trovato
- `4` - Errore di crittografia/decrittografia
- `5` - Errore di permessi
