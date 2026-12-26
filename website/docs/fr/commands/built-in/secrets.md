---
title: "secrets"
description: "Gérer les secrets en toute sécurité depuis la CLI"
slug: "/fr/docs/commands/built-in/secrets"
locale: "fr"
canonicalId: "commands/built-in/secrets"
canonicalSha256: "4e70e4c993dbedab"
---

# secrets {#secrets}

Gérez en toute sécurité vos secrets et données de configuration sensibles.

## Synopsis {#synopsis}

```bash
xec secrets [subcommand] [args...] [options]
xec secret [subcommand] [args...] [options]  # Alias
xec s [subcommand] [args...] [options]       # Short alias
```

## Description {#description}

La commande `secrets` fournit un stockage sécurisé et une gestion des données sensibles telles que les mots de passe, clés API, jetons et certificats. Les secrets sont chiffrés au repos et peuvent être référencés dans les fichiers de configuration et les scripts.

## Sous-commandes {#subcommands}

### set {#set}

Définir la valeur d'un secret. Dans un terminal, la valeur est demandée via une invite masquée ; lorsque l'entrée standard (`stdin`) est redirigée via un tube, l'entrée reçue devient la valeur (moins un éventuel saut de ligne final).

```bash
xec secrets set <key> [options]
```

**Options :**
- `--value <value>` - Valeur du secret. Visible dans la liste des processus pendant l'exécution de la commande — privilégiez l'invite interactive ou `stdin`.

**Exemples :**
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

Récupérer la valeur d'un secret.

```bash
xec secrets get <key>
```

**Exemples :**
```bash
# Get secret value (outputs to stdout)
xec secrets get DATABASE_PASSWORD

# Use in scripts
DB_PASS=$(xec secrets get DATABASE_PASSWORD)

# Use in other commands
curl -H "Authorization: Bearer $(xec secrets get API_TOKEN)" https://api.example.com
```

### list {#list}

Lister toutes les clés de secrets (les valeurs ne sont jamais affichées).

```bash
xec secrets list
xec secrets ls  # Alias
```

`-o json` produit `{ "secrets": [...], "total": n }`, et fonctionne aussi bien sur la sous-commande que sur le groupe — `secrets list -o json` et `secrets -o json list` sont équivalents. (Tous les drapeaux standard manquaient ici jusqu'à la version 0.10.2 : cette commande utilisait son propre analyseur syntaxique et répondait « unknown option » à `-o`.)

**Exemples :**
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

Supprimer un secret.

```bash
xec secrets delete <key> [options]
xec secrets rm <key> [options]  # Alias
```

**Options :**
- `-f, --force` - Ignorer l'invite de confirmation

**Exemples :**
```bash
# Delete with confirmation
xec secrets delete OLD_API_KEY

# Force delete without confirmation
xec secrets delete OLD_API_KEY --force
```

### generate {#generate}

Générer un secret aléatoire.

```bash
xec secrets generate <key> [options]
```

**Options :**
- `-l, --length <length>` - Longueur du secret (par défaut : 32)
- `-f, --force` - Écraser un secret existant sans confirmation

**Exemples :**
```bash
# Generate 32-character secret
xec secrets generate SESSION_SECRET

# Generate custom length
xec secrets generate API_SECRET -l 64

# Force overwrite existing
xec secrets generate TEMP_TOKEN -l 16 --force
```

### export {#export}

Exporter les secrets (AVERTISSEMENT : produit du texte en clair).

```bash
xec secrets export [options]
```

**Options :**
- `-f, --format <format>` - Format de sortie : json, env (par défaut : json)
- `--force` - Ignorer l'avertissement de confirmation

**Exemples :**
```bash
# Export as JSON (with warning prompt)
xec secrets export

# Export as environment variables
xec secrets export -f env

# Skip confirmation (dangerous!)
xec secrets export --force
```

### import {#import}

Importer des secrets depuis un fichier ou `stdin`.

```bash
xec secrets import [options]
```

**Options :**
- `-f, --file <file>` - Fichier d'entrée (utilise `stdin` s'il n'est pas fourni)
- `--format <format>` - Format d'entrée : json, env (par défaut : json)

**Exemples :**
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

## Mode interactif {#interactive-mode}

Lorsqu'elle est appelée sans argument, la commande `secrets` passe en mode interactif :

```bash
xec secrets
```

Le mode interactif fournit une interface à menus pour toutes les opérations sur les secrets, avec des invites de sécurité renforcées et une validation. Il nécessite un terminal ; dans un tube ou en CI, il échoue avec une erreur indiquant les sous-commandes à utiliser à la place.

## Utilisation non interactive {#non-interactive-use}

Lorsque `stdout` n'est pas un terminal (un tube, la CI, `NO_COLOR`), la sortie est constituée uniquement de lignes simples — sans indicateurs de chargement, cadres ni couleurs — afin que la substitution de commande capture des valeurs propres :

```bash
VAL=$(xec secrets get API_KEY)       # the value, nothing else
xec secrets list | xargs -n1 echo    # bare keys, one per line
TOKEN=$(xec secrets generate token)  # generated value alone on stdout
```

Les messages d'état sont envoyés sur `stderr`. Tout ce qui demanderait une confirmation — les confirmations de `delete` et `export`, ou `generate` sur une clé existante — refuse de s'exécuter sans `--force` au lieu de rester bloqué.

## Stockage des secrets {#secret-storage}

### Chiffrement {#encryption}

Les secrets sont chiffrés à l'aide d'un chiffrement standard de l'industrie :

- **Algorithme** : AES-256-GCM
- **Dérivation de clé** : scrypt, qui est coûteux en mémoire et résiste ainsi aux attaques par GPU auxquelles PBKDF2 ne résiste pas
- **Sel** : Unique par secret
- **IV** : Unique par secret

### Emplacement du stockage {#storage-location}

Les secrets appartiennent au projet depuis lequel ils sont utilisés. Le magasin se trouve à côté de la configuration :

:::filetree{title="<projet>/.xec/secrets/"}
- `.gitignore` — Écrit lors de la première utilisation ; exclut l'ensemble du répertoire
- `.index.json` — Indique quelles clés existent, pas leurs valeurs
- `<sha256>.secret` — Un enregistrement chiffré par clé, en mode 0600
:::
Le fichier `.gitignore` se trouve délibérément à l'intérieur du magasin. Les secrets résident dans l'arbre de travail, à un `git add -A` d'être publiés, et un identifiant présent dans l'historique d'un dépôt n'est pas supprimé en effaçant simplement le fichier par la suite — le magasin s'exclut donc lui-même plutôt que de compter sur le fait que quelqu'un y ait pensé avant le premier commit. Si vous modifiez ce fichier, vos modifications sont conservées.

Un magasin situé sous `~/.xec/secrets/` provenant d'une version antérieure n'est ni lu ni déplacé. `xec secrets` l'indique une fois, avec la commande pour copier ce que vous souhaitez conserver :

```bash
cp -R ~/.xec/secrets/. .xec/secrets/
```

### Prise en charge des fournisseurs {#provider-support}

Trois fournisseurs sont implémentés :

- **local** (par défaut) : fichiers chiffrés, comme indiqué ci-dessus
- **env** : lit depuis l'environnement du processus ; utile en CI, où la plateforme détient déjà les secrets
- **git** : enregistrements chiffrés versionnés avec le code, pour les équipes qui les partagent de cette manière

`vault`, `1password`, `aws-secrets` et `dotenv` sont des noms reconnus mais non implémentés. En configurer un provoque une erreur plutôt qu'un repli silencieux vers `local` — un repli vous laisserait croire que vos valeurs résident à un endroit où elles ne sont pas.

## Utilisation des secrets {#using-secrets}

### En ligne de commande {#on-the-command-line}

`secret://name` dans `--env` lit la valeur ici et la transmet via l'environnement du processus distant :

```bash
xec secrets set pgpw
xec on hosts.db "psql -c '\\dt'" -e PGPASSWORD=secret://pgpw
xec in containers.app "./migrate.sh" -e PGPASSWORD=secret://pgpw
```

Écrite littéralement — `-e PGPASSWORD=hunter2` — la valeur figure dans l'historique de votre shell, dans tout journal qui reproduit l'invocation et dans `ps` côté distant. Une référence ne fait jamais partie d'une ligne de commande : SSH, Docker et kubectl transmettent chacun l'environnement hors bande.

La valeur est également enregistrée auprès du dispositif de masquage avant d'être transmise, de sorte qu'elle est masquée dans les échos de commande, la sortie diffusée en continu, les événements et les messages d'erreur, même si la commande l'affiche :

```console
$ xec in app 'echo "connecting with $PGPASSWORD"' -e PGPASSWORD=secret://pgpw
connecting with [REDACTED]
```

Une référence à une clé introuvable échoue avant que quoi que ce soit ne s'exécute où que ce soit, en nommant la clé.

## Utilisation des secrets dans la configuration {#using-secrets-in-configuration}

### Interpolation de variables {#variable-interpolation}

Référencez des secrets dans les fichiers de configuration :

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

### Paramètres de tâche {#task-parameters}

Utilisez des secrets dans les définitions de tâches :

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

### Accès depuis les scripts {#script-access}

Accédez aux secrets dans les scripts :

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

## Validation des secrets {#secret-validation}

### Format des clés {#key-format}

Les clés de secrets doivent respecter des règles précises :

- Commencer par une lettre (A-Z, a-z)
- Ne contenir que des lettres, chiffres, tirets, points et tirets bas (`_`)
- Exemples : `API_KEY`, `database.password`, `jwt-secret`

### Contraintes sur les valeurs {#value-constraints}

- Longueur minimale : 1 caractère
- Longueur maximale : 64 Ko
- Prise en charge des données binaires (encodées en base64)
- Encodage texte UTF-8

## Formats d'export {#export-formats}

### Format JSON {#json-format}

```json
{
  "DATABASE_PASSWORD": "secret123",
  "API_KEY": "sk-1234567890abcdef",
  "JWT_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\n..."
}
```

### Format environnement {#environment-format}

```bash
export SECRET_DATABASE_PASSWORD="secret123"
export SECRET_API_KEY="sk-1234567890abcdef"
export SECRET_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
..."
```

Remarque : le format environnement préfixe les clés avec `SECRET_` et les convertit en majuscules avec des tirets bas.

## Formats d'import {#import-formats}

### Import JSON {#json-import}

```bash
# Create secrets.json
{
  "database-password": "secret123",
  "api.key": "sk-1234567890abcdef"
}

# Import
xec secrets import -f secrets.json
```

### Import environnement {#environment-import}

```bash
# Create .env file
SECRET_DATABASE_PASSWORD=secret123
SECRET_API_KEY=sk-1234567890abcdef

# Import (strips SECRET_ prefix)
xec secrets import -f .env --format env
```

## Bonnes pratiques de sécurité {#security-best-practices}

### Création des secrets {#secret-creation}

1. **Utilisez le mode interactif** pour la saisie des secrets (évite l'historique du shell)
2. **Générez des secrets aléatoires** dès que possible
3. **Utilisez des noms explicites** qui indiquent l'usage
4. **Effectuez une rotation régulière des secrets**

```bash
# Good: Interactive input
xec secrets set DATABASE_PASSWORD

# Good: Piped stdin in scripts
printf '%s' "$GENERATED" | xec secrets set DATABASE_PASSWORD

# Bad: Visible in shell history and the process list
xec secrets set DATABASE_PASSWORD --value "secret123"
```

### Utilisation des secrets {#secret-usage}

1. **Ne journalisez jamais les valeurs des secrets**
2. **Utilisez des variables d'environnement** dans les processus
3. **Limitez la portée des secrets** aux composants nécessaires
4. **Auditez l'accès aux secrets**

### Sécurité du stockage {#storage-security}

1. **Sauvegardes régulières** du magasin de secrets chiffré
2. **Stockage sécurisé des sauvegardes**
3. **Rotation des clés** pour les secrets à longue durée de vie
4. **Surveillance des accès**

## Sauvegarde et restauration {#backup-and-recovery}

### Sauvegarde manuelle {#manual-backup}

```bash
# Backup encrypted secrets
cp -r ~/.xec/secrets/ ~/backups/xec-secrets-$(date +%Y%m%d)

# Export for migration (WARNING: plain text)
xec secrets export > secrets-backup.json
```

### Restauration {#recovery}

```bash
# Restore from backup
cp -r ~/backups/xec-secrets-20231201/ ~/.xec/secrets/

# Import from export
xec secrets import -f secrets-backup.json
```

## Migration entre systèmes {#migration-between-systems}

### Export depuis la source {#export-from-source}

```bash
# On source system
xec secrets export -f json > secrets.json
```

### Import vers la cible {#import-to-target}

```bash
# On target system
xec secrets import -f secrets.json

# Or via stdin
cat secrets.json | xec secrets import
```

## Dépannage {#troubleshooting}

### Problèmes courants {#common-issues}

**Erreurs « Permission denied » :**
```bash
# Fix permissions
chmod 700 ~/.xec/secrets/
chmod 600 ~/.xec/secrets/*
```

**Erreurs « Secret not found » :**
```bash
# List available secrets
xec secrets list

# Check secret name spelling
xec secrets list | grep -i "partial_name"
```

**Erreurs « Decryption failed » :**
- Indique un magasin de secrets corrompu ou une mauvaise clé de chiffrement
- Restaurez depuis une sauvegarde si disponible
- Recréez les secrets si nécessaire

### Mode débogage {#debug-mode}

```bash
# Enable debug logging
export XEC_DEBUG=secrets
xec secrets list
```

## Considérations de performance {#performance-considerations}

- **Mise en cache** : les secrets ne sont pas mis en cache par défaut pour des raisons de sécurité
- **Opérations par lot** : import/export pour plusieurs secrets
- **Stockage réseau** : évitez les systèmes de fichiers réseau pour le stockage des secrets
- **Dérivation de clé** : le premier accès peut être plus lent en raison de PBKDF2

## Commandes associées {#related-commands}

- [config](config.md) - Gérer la configuration avec des références de secrets
- [run](run.md) - Exécuter des scripts avec accès aux secrets
- [inspect](inspect.md) - Inspecter la configuration (les secrets sont masqués)

## Configuration {#configuration}

Le comportement des secrets peut être configuré dans `.xec/config.yaml` :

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

## Codes de sortie {#exit-codes}

- `0` - Succès
- `1` - Erreur générale
- `2` - Arguments invalides
- `3` - Secret introuvable
- `4` - Erreur de chiffrement/déchiffrement
- `5` - Erreur de permission
