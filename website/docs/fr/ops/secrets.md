---
sidebar_position: 9
sidebar_label: "Secrets"
title: "Gestion des secrets"
description: "Stockage chiffré des secrets et API SecretManager"
slug: "/fr/docs/ops/secrets"
locale: "fr"
canonicalId: "ops/secrets"
canonicalSha256: "f8bbb6b5d9a98f8c"
---

# Gestion des secrets {#secret-management}

Stockage chiffré des secrets avec plusieurs fournisseurs en arrière-plan.

## Utilisation {#usage}

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/path/to/secrets' },
});

// Store a secret
await secrets.set('db_password', 'my-secret-value');

// Retrieve a secret
const password = await secrets.get('db_password');

// Delete a secret
await secrets.delete('db_password');
```

## Fournisseurs {#providers}

| Fournisseur | Description |
|-------------|-------------|
| `local` | Stockage sur fichier chiffré (AES-256-GCM) |
| `env` | Variables d'environnement |
| `dotenv` | Fichier .env |
| `vault` | HashiCorp Vault |
| `aws-secrets` | AWS Secrets Manager |
| `1password` | 1Password |

## Configuration {#configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const config = new ConfigurationManager({
  secretProvider: {
    type: 'local',
    config: { dir: '/var/secrets/myapp' },
  },
  secretsDir: '/var/secrets/myapp',
});
```

## Dans les fichiers de configuration {#in-config-files}

Référencez des secrets dans la configuration YAML :

```yaml
targets:
  production:
    type: ssh
    host: prod.example.com
    password: "${secret:ssh_password}"
```

La syntaxe `${secret:name}` est résolue par `VariableInterpolator` lors du chargement de la configuration.

## Chiffrement {#encryption}

Le fournisseur `local` chiffre avec **AES-256-GCM**, en dérivant la clé avec **scrypt** à partir d'un sel aléatoire propre à chaque secret. Les fichiers sont écrits en accès réservé au propriétaire (`0600`) dans un répertoire réservé au propriétaire (`0700`).

### De quoi la clé est constituée et ce que cela protège {#what-the-key-is-made-of-and-what-that-protects}

Par défaut, le matériau de la clé est un identifiant de machine — l'UUID matériel sous macOS, `/etc/machine-id` sous Linux. Cela suffit à rendre le fichier stocké inutilisable ailleurs : dans une sauvegarde, un dossier synchronisé, un dépôt dans lequel il n'aurait jamais dû entrer ou sur un disque volé.

Ce n'est **pas** une défense contre quelqu'un qui peut déjà lire le fichier sur cette machine. L'identifiant n'est pas un secret — `/etc/machine-id` est lisible par tout le monde — donc toute personne disposant à la fois du texte chiffré *et* d'un accès local possède les deux moitiés. Ce sont les permissions du fichier qui l'arrêtent, et le chiffrement constitue la seconde couche derrière celles-ci.

Ajoutez une phrase secrète lorsque vous avez besoin que la clé dépende de quelque chose que la machine ne détient pas :

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/var/secrets/myapp', passphrase: process.env.XEC_SECRETS_PASSPHRASE },
});
```

La phrase secrète est combinée avec l'identifiant de la machine, si bien que les deux sont nécessaires pour déchiffrer. `changePassphrase()` rechiffre chaque secret ; elle les écrit tous ou aucun, de sorte qu'une mauvaise phrase secrète en cours de route ne peut pas laisser le coffre divisé entre deux clés.

Pour les secrets qui doivent survivre à la perte de la machine ou être partagés par plusieurs personnes, utilisez un fournisseur conçu pour cela — `vault`, `aws-secrets` ou `1password`.
