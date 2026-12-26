---
title: "Target SSH"
description: "Configurazione dei target host SSH per l'esecuzione remota"
slug: "/it/docs/configuration/targets/ssh-targets"
locale: "it"
canonicalId: "configuration/targets/ssh-targets"
canonicalSha256: "8dbacf6f5a8c0e7a"
---

# Target SSH {#ssh-targets}

I target SSH eseguono comandi su host remoti. Dichiarali sotto `targets.hosts` in `.xec/config.yaml`; fai riferimento a essi come `hosts.<name>`.

## Configurazione di base {#basic-configuration}

```yaml
targets:
  hosts:
    web-server:
      host: web.example.com
      user: deploy
      privateKey: ~/.ssh/id_rsa
```

```bash
xec on hosts.web-server "uptime"
```

## Riferimento {#reference}

Campi che la CLI inoltra alla connessione SSH:

```yaml
targets:
  hosts:
    server:
      # Required
      host: server.example.com       # Hostname or IP address

      # Authentication (key or password)
      user: deploy                   # SSH username
      privateKey: ~/.ssh/id_rsa      # Path to private key
      password: ${secrets.password}  # Password (store as a secret)
      passphrase: ${secrets.phrase}  # Key passphrase

      # Connection
      port: 22                       # SSH port (default: 22)
      hostKeyChecking: accept-new    # accept-new | strict | off
      knownHostsPath: ~/.ssh/known_hosts

      # Environment for every command on this target
      env:
        NODE_ENV: production
```

Altre chiavi sotto una voce host sono accettate dal parser ma non modificano la connessione. Il pooling delle connessioni, sudo, la concorrenza SFTP e il keep-alive sono configurazioni dell'adapter valide a livello di intero processo in `@xec-sh/core`, non nel file YAML per singolo target — vedi [Configurazione della connessione](../../targets/ssh/connection-config.md) e [Sudo e sicurezza](../../targets/ssh/sudo-security.md).

## Autenticazione {#authentication}

### Chiave privata {#private-key}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      passphrase: ${secrets.key_passphrase}  # only if the key is encrypted
```

`privateKey` è un singolo percorso. Non c'è integrazione con l'agente SSH: un target necessita di una chiave o di una password.

### Password {#password}

```yaml
targets:
  hosts:
    legacy:
      host: old-server.example.com
      user: admin
      password: ${secrets.legacy_password}  # never hardcode
```

## Verifica della chiave host {#host-key-checking}

`hostKeyChecking` ha come valore predefinito `accept-new`: la chiave dell'host viene registrata alla prima connessione e un eventuale disallineamento successivo viene rifiutato.

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      hostKeyChecking: strict        # refuse hosts not already in known_hosts

    test-fixture:
      host: localhost
      port: 2222
      user: test
      hostKeyChecking: off           # disposable hosts whose keys change on rebuild
      knownHostsPath: ./test/known_hosts
```

Usa `off` solo per host usa e getta come i container di test.

## Variabili d'ambiente {#environment-variables}

`env` viene applicato a ogni comando eseguito sul target:

```yaml
targets:
  hosts:
    app-server:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
        API_URL: https://api.example.com
```

## Organizzazione degli host {#organizing-hosts}

Gli host correlati sono voci separate; una convenzione di denominazione li mantiene facilmente indirizzabili:

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy
    db-primary:
      host: db1.example.com
      user: dba
```

I task possono eseguire un singolo passaggio su più host — vedi [Task multi-step](../tasks/multi-step-tasks.md).

## Esempi {#examples}

### Server web di produzione {#production-web-server}

```yaml
targets:
  hosts:
    production-web:
      host: prod-web.example.com
      user: deploy
      privateKey: ~/.ssh/prod_deploy_key
      hostKeyChecking: strict
      env:
        NODE_ENV: production
        PORT: "3000"
```

### Server di sviluppo {#development-server}

```yaml
targets:
  hosts:
    dev-server:
      host: dev.example.com
      user: developer
      privateKey: ~/.ssh/id_rsa
      env:
        NODE_ENV: development
        DEBUG: "*"
```

## Risoluzione dei problemi {#troubleshooting}

```bash
# Test the connection
xec on hosts.production-web "echo ok"

# Verbose output
xec --verbose on hosts.production-web "echo ok"

# Show the resolved target configuration
xec config get targets.hosts.production-web
```

Errori comuni:

- **Permission denied** — `user` errato, percorso della chiave errato o permessi della chiave non corretti. Le chiavi devono avere `chmod 600`.
- **Host key verification failed** — la chiave dell'host è cambiata da quando è stata registrata. Rimuovi la voce obsoleta da `known_hosts`, oppure punta `knownHostsPath` al file corretto.
- **Connection refused** — `port` errata oppure `sshd` non in esecuzione sul target.

## Pratiche di sicurezza {#security-practices}

- Preferisci l'autenticazione tramite chiave rispetto alle password.
- Conserva password e passphrase nei [segreti](../../commands/built-in/secrets.md) (`${secrets.name}`), mai nel file YAML.
- Usa `hostKeyChecking: strict` per i target di produzione.
- Inserisci in `env` solo le variabili necessarie; i segreti non appartengono a questa sezione.

## Prossimi passi {#next-steps}

- [Target Docker](./docker-targets.md) - Configurazione dei container
- [Target Kubernetes](./kubernetes-targets.md) - Configurazione dei pod

## Vedi anche {#see-also}

- [Esecuzione SSH](../../targets/ssh/overview.md) - L'adapter SSH vero e proprio: sudo, SFTP, tunnel
- [Comando on](../../commands/built-in/on.md) - Esecuzione di comandi su host SSH
- [Comando copy](../../commands/built-in/copy.md) - Copia di file tramite SSH
- [Comando forward](../../commands/built-in/forward.md) - Tunneling SSH
