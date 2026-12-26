---
title: "SSH-Targets"
description: "SSH-Host-Targets für die Remote-Ausführung konfigurieren"
slug: "/de/docs/configuration/targets/ssh-targets"
locale: "de"
canonicalId: "configuration/targets/ssh-targets"
canonicalSha256: "8dbacf6f5a8c0e7a"
---

# SSH-Targets {#ssh-targets}

SSH-Targets führen Befehle auf Remote-Hosts aus. Deklarieren Sie sie unter `targets.hosts` in `.xec/config.yaml` und referenzieren Sie sie als `hosts.<name>`.

## Grundkonfiguration {#basic-configuration}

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

## Referenz {#reference}

Felder, die die CLI an die SSH-Verbindung weiterleitet:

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

Weitere Schlüssel unter einem Host-Eintrag werden vom Parser akzeptiert, ändern die Verbindung jedoch nicht. Connection Pooling, Sudo, SFTP-Nebenläufigkeit und Keep-Alive sind prozessweite Adapter-Konfigurationen in `@xec-sh/core` und keine pro-Target-YAML-Einstellungen — siehe [Verbindungskonfiguration](../../targets/ssh/connection-config.md) und [Sudo & Sicherheit](../../targets/ssh/sudo-security.md).

## Authentifizierung {#authentication}

### Privater Schlüssel {#private-key}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      passphrase: ${secrets.key_passphrase}  # only if the key is encrypted
```

`privateKey` ist ein einzelner Dateipfad. Es gibt keine SSH-Agent-Integration: Ein Target benötigt entweder einen Schlüssel oder ein Passwort.

### Passwort {#password}

```yaml
targets:
  hosts:
    legacy:
      host: old-server.example.com
      user: admin
      password: ${secrets.legacy_password}  # never hardcode
```

## Host-Key-Prüfung {#host-key-checking}

`hostKeyChecking` ist standardmäßig auf `accept-new` gesetzt: Der Schlüssel des Hosts wird bei der ersten Verbindung gespeichert, und eine spätere Abweichung wird abgelehnt.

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

Verwenden Sie `off` nur für kurzlebige Hosts wie Test-Container.

## Umgebungsvariablen {#environment-variables}

`env` wird auf jeden Befehl angewendet, der auf dem Target ausgeführt wird:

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

## Hosts organisieren {#organizing-hosts}

Zusammengehörige Hosts sind separate Einträge; eine Namenskonvention hält sie gezielt adressierbar:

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

Tasks können einen Schritt über mehrere Hosts hinweg ausführen — siehe [Mehrstufige Tasks](../tasks/multi-step-tasks.md).

## Beispiele {#examples}

### Produktiv-Webserver {#production-web-server}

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

### Entwicklungsserver {#development-server}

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

## Fehlerbehebung {#troubleshooting}

```bash
# Test the connection
xec on hosts.production-web "echo ok"

# Verbose output
xec --verbose on hosts.production-web "echo ok"

# Show the resolved target configuration
xec config get targets.hosts.production-web
```

Häufige Fehlerursachen:

- **Permission denied** — falscher `user`, falscher Schlüsselpfad oder unzulässige Schlüsselberechtigungen. Schlüsseldateien müssen mit `chmod 600` geschützt sein.
- **Host key verification failed** — der Schlüssel des Hosts hat sich seit der Speicherung geändert. Entfernen Sie den veralteten Eintrag aus `known_hosts` oder verweisen Sie `knownHostsPath` auf die richtige Datei.
- **Connection refused** — falscher `port`, oder `sshd` läuft nicht auf dem Target.

## Sicherheitspraktiken {#security-practices}

- Bevorzugen Sie Schlüssel-Authentifizierung gegenüber Passwörtern.
- Bewahren Sie Passwörter und Passphrases in [Secrets](../../commands/built-in/secrets.md) (`${secrets.name}`) auf, niemals im YAML.
- Verwenden Sie `hostKeyChecking: strict` für Produktiv-Targets.
- Nehmen Sie nur notwendige Variablen in `env` auf; Secrets gehören dort nicht hinein.

## Nächste Schritte {#next-steps}

- [Docker-Targets](./docker-targets.md) - Container-Konfiguration
- [Kubernetes-Targets](./kubernetes-targets.md) - Pod-Konfiguration

## Siehe auch {#see-also}

- [SSH-Ausführung](../../targets/ssh/overview.md) - Der SSH-Adapter selbst: Sudo, SFTP, Tunnel
- [Befehl on](../../commands/built-in/on.md) - Befehle auf SSH-Hosts ausführen
- [Befehl copy](../../commands/built-in/copy.md) - Dateien über SSH kopieren
- [Befehl forward](../../commands/built-in/forward.md) - SSH-Tunneling
