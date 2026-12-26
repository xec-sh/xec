---
title: "Cibles SSH"
description: "Configuration des cibles d'hôtes SSH pour l'exécution à distance"
slug: "/fr/docs/configuration/targets/ssh-targets"
locale: "fr"
canonicalId: "configuration/targets/ssh-targets"
canonicalSha256: "8dbacf6f5a8c0e7a"
---

# Cibles SSH {#ssh-targets}

Les cibles SSH exécutent des commandes sur des hôtes distants. Déclarez-les sous `targets.hosts` dans `.xec/config.yaml` ; référencez-les en tant que `hosts.<name>`.

## Configuration de base {#basic-configuration}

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

## Référence {#reference}

Champs que la CLI transmet à la connexion SSH :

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

Les autres clés d'une entrée d'hôte sont acceptées par l'analyseur mais ne modifient pas la connexion. La mutualisation des connexions, `sudo`, la concurrence SFTP et le keep-alive relèvent de la configuration de l'adaptateur à l'échelle du processus dans `@xec-sh/core`, et non du YAML par cible — consultez [Configuration des connexions](../../targets/ssh/connection-config.md) et [Sudo et sécurité](../../targets/ssh/sudo-security.md).

## Authentification {#authentication}

### Clé privée {#private-key}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      passphrase: ${secrets.key_passphrase}  # only if the key is encrypted
```

`privateKey` est un chemin unique. Il n'y a pas d'intégration avec un agent SSH : une cible nécessite soit une clé, soit un mot de passe.

### Mot de passe {#password}

```yaml
targets:
  hosts:
    legacy:
      host: old-server.example.com
      user: admin
      password: ${secrets.legacy_password}  # never hardcode
```

## Vérification de la clé d'hôte {#host-key-checking}

`hostKeyChecking` vaut `accept-new` par défaut : la clé de l'hôte est enregistrée lors de la première connexion et toute discordance ultérieure est refusée.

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

N'utilisez `off` que pour des hôtes jetables tels que des conteneurs de test.

## Variables d'environnement {#environment-variables}

`env` est appliqué à chaque commande exécutée sur la cible :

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

## Organisation des hôtes {#organizing-hosts}

Les hôtes apparentés sont des entrées distinctes ; une convention de nommage permet de les adresser facilement :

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

Les tâches peuvent exécuter une même étape sur plusieurs hôtes — consultez [Tâches multi-étapes](../tasks/multi-step-tasks.md).

## Exemples {#examples}

### Serveur web de production {#production-web-server}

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

### Serveur de développement {#development-server}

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

## Dépannage {#troubleshooting}

```bash
# Test the connection
xec on hosts.production-web "echo ok"

# Verbose output
xec --verbose on hosts.production-web "echo ok"

# Show the resolved target configuration
xec config get targets.hosts.production-web
```

Échecs courants :

- **Permission denied** — `user` incorrect, chemin de clé incorrect ou permissions de clé invalides. Les clés doivent être en `chmod 600`.
- **Host key verification failed** — la clé de l'hôte a changé depuis son enregistrement. Supprimez l'entrée obsolète de `known_hosts` ou faites pointer `knownHostsPath` vers le bon fichier.
- **Connection refused** — `port` incorrect ou `sshd` non démarré sur la cible.

## Bonnes pratiques de sécurité {#security-practices}

- Privilégiez l'authentification par clé plutôt que par mot de passe.
- Conservez les mots de passe et phrases secrètes dans les [secrets](../../commands/built-in/secrets.md) (`${secrets.name}`), jamais dans le fichier YAML.
- Utilisez `hostKeyChecking: strict` pour les cibles de production.
- Ne placez dans `env` que les variables nécessaires ; les secrets n'y ont pas leur place.

## Étapes suivantes {#next-steps}

- [Cibles Docker](./docker-targets.md) - Configuration des conteneurs
- [Cibles Kubernetes](./kubernetes-targets.md) - Configuration des pods

## Voir aussi {#see-also}

- [Exécution SSH](../../targets/ssh/overview.md) - L'adaptateur SSH lui-même : sudo, SFTP, tunnels
- [Commande on](../../commands/built-in/on.md) - Exécuter des commandes sur des hôtes SSH
- [Commande copy](../../commands/built-in/copy.md) - Copier des fichiers via SSH
- [Commande forward](../../commands/built-in/forward.md) - Tunnels SSH
