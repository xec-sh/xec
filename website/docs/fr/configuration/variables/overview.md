---
title: "Aperçu des variables"
description: "Comprendre le système de variables dans la configuration Xec"
slug: "/fr/docs/configuration/variables/overview"
locale: "fr"
canonicalId: "configuration/variables/overview"
canonicalSha256: "235c22a4a23ea287"
---

# Aperçu des variables {#variables-overview}

Les variables fournissent des valeurs de configuration dynamiques qui peuvent être réutilisées dans toute votre configuration Xec. Elles permettent de créer des configurations flexibles et conformes au principe DRY (Don't Repeat Yourself) qui s'adaptent aux différents environnements et contextes.

## Types de variables {#variable-types}

### Variables simples {#simple-variables}

```yaml
vars:
  # Strings
  appName: myapp
  environment: production
  
  # Numbers
  port: 8080
  replicas: 3
  timeout: 30000
  
  # Booleans
  debug: false
  enableCache: true
```

### Variables complexes {#complex-variables}

```yaml
vars:
  # Objects
  database:
    host: db.example.com
    port: 5432
    name: production_db
    credentials:
      username: dbuser
      password: ${secrets.db_password}
  
  # Arrays
  servers:
    - web1.example.com
    - web2.example.com
    - web3.example.com
  
  # Mixed structures
  config:
    features:
      - name: feature-a
        enabled: true
      - name: feature-b
        enabled: false
    settings:
      maxConnections: 100
      timeout: 30s
```

## Interpolation des variables {#variable-interpolation}

### Interpolation de base {#basic-interpolation}

```yaml
vars:
  name: myapp
  version: "1.2.3"
  tag: "${name}:${version}"  # Result: myapp:1.2.3

tasks:
  deploy:
    command: docker run ${tag}
```

### Variables imbriquées {#nested-variables}

```yaml
vars:
  env: production
  region: us-east-1
  endpoint: "https://api.${region}.example.com/${env}"
  
  database:
    host: db.example.com
    port: 5432
    url: "postgres://${database.host}:${database.port}/mydb"
```

### Accès aux tableaux {#array-access}

Les éléments d'un tableau sont adressés à l'aide de la notation par point et indice (la syntaxe entre crochets comme `${servers[0]}` n'est pas prise en charge) :

```yaml
vars:
  servers:
    - primary.example.com
    - secondary.example.com
  
  primaryServer: ${servers.0}
  backupServer: ${servers.1}
```

## Sources de variables {#variable-sources}

### 1. Variables de configuration {#1-configuration-variables}

Définies dans la section `vars` :

```yaml
vars:
  appName: myapp
  version: "2.0.0"
```

### 2. Variables d'environnement {#2-environment-variables}

Accès à l'environnement système :

```yaml
vars:
  home: ${env.HOME}
  user: ${env.USER}
  customPath: ${env.CUSTOM_PATH}
  
  # With defaults (everything after ':' is the default)
  apiUrl: ${env.API_URL:http://localhost:3000}
  logLevel: ${env.LOG_LEVEL:info}
```

### 3. Secrets {#3-secrets}

Accès aux valeurs sécurisées :

```yaml
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}
```

### 4. Paramètres de tâche {#4-task-parameters}

Accès aux paramètres de tâche :

```yaml
tasks:
  deploy:
    params:
      - name: version
        required: true
    command: |
      docker pull myapp:${params.version}
      docker run myapp:${params.version}
```

### 5. Substitution de commande {#5-command-substitution}

`${cmd:command}` exécute une commande shell **au moment du chargement de la configuration** et substitue sa sortie standard (`stdout`) débarrassée des espaces superflus :

```yaml
vars:
  git_sha: ${cmd:git rev-parse --short HEAD}
  build_date: ${cmd:date +%Y-%m-%d}
  current_user: ${cmd:whoami}
```

Gardez ces commandes rapides — elles s'exécutent à chaque chargement de configuration. Si la commande échoue, le chargement échoue avec une erreur descriptive. La sortie résolue n'est jamais réécrite sur le disque lors de l'enregistrement de la configuration.

:::danger Une configuration qui utilise cela est du code exécutable

La commande s'exécute sous votre identité, avec vos identifiants, chaque fois qu'une commande `xec`
lit le fichier. Une configuration arrive par `git clone` comme tout le reste ;
sans garde-fou, le simple fait d'entrer dans un répertoire et d'exécuter `xec` exécuterait
les commandes de son auteur.

Xec refuse donc de charger une configuration contenant `${cmd:...}` tant que
vous ne l'avez pas approuvée, et vous montre ce qu'elle exécuterait :

```console
$ xec config get vars.sha
Error: /srv/app/.xec/config.yaml runs commands when it is loaded, and has
not been approved.

    git rev-parse --short HEAD

These run as you, with your credentials, every time any xec command reads
this configuration. Review them, then approve with:

    xec config trust
```

L'approbation est enregistrée par rapport au **contenu** du fichier, de sorte que sa modification
redemande confirmation — une configuration approuvée ne peut pas être transformée discrètement en une
autre. `xec config trust --revoke` la retire ; `--list` affiche
tout ce qui est approuvé.

Dans un pipeline exécutant une configuration dont vous êtes propriétaire, `XEC_TRUST_CONFIG=1` approuve
pour cette exécution sans rien enregistrer. Ne le définissez que lorsque la
configuration est bien la vôtre.

Les configurations qui n'utilisent pas de substitution de commande ne sont jamais bloquées et ne
demandent jamais de confirmation.
:::

## Portée des variables {#variable-scope}

### Portée globale {#global-scope}

Disponibles partout :

```yaml
vars:
  globalVar: "available-everywhere"

tasks:
  use-global:
    command: echo ${globalVar}

profiles:
  prod:
    vars:
      url: "https://${globalVar}.example.com"
```

### Portée de profil {#profile-scope}

Remplacent les variables globales :

```yaml
vars:
  environment: development

profiles:
  production:
    vars:
      environment: production  # Overrides global

tasks:
  show-env:
    command: echo ${environment}  # Uses profile value
```

### Portée de tâche {#task-scope}

Les tâches n'ont pas leur propre section `vars:` — utilisez des paramètres de tâche avec des valeurs par défaut pour les valeurs locales à la tâche :

```yaml
tasks:
  scoped:
    params:
      - name: taskVar
        default: "only-in-this-task"
    command: echo ${params.taskVar}
```

### Portée d'étape {#step-scope}

La sortie d'une étape peut être enregistrée comme variable pour les étapes suivantes. La valeur enregistrée est la **sortie nettoyée de l'étape sous forme de chaîne** :

```yaml
tasks:
  multi-step:
    steps:
      - command: echo "test"
        register: output
      
      - command: echo "Result: ${output}"
        # output only available after registration
```

## Valeurs par défaut {#default-values}

Les valeurs par défaut utilisent un simple deux-points — tout ce qui suit le premier `:` constitue la valeur par défaut. Le style Bash `:-` n'est **pas** pris en charge (avec `${env.PORT:-8080}`, la valeur par défaut serait littéralement `-8080`) :

```yaml
vars:
  port: ${env.PORT:8080}
  
  # Nested defaults
  database:
    host: ${env.DB_HOST:localhost}
    port: ${env.DB_PORT:5432}
    name: ${env.DB_NAME:development}
```

Une référence sans valeur par défaut fait échouer le chargement de la configuration lorsqu'elle ne peut pas être résolue :

```yaml
vars:
  required: ${env.REQUIRED_VAR}       # Fails if not set
  optional: ${env.OPTIONAL_VAR:default}  # Has default
```

## Ce que l'interpolation peut et ne peut pas faire {#what-interpolation-can-and-cannot-do}

L'interpolation est une **recherche de chemin**, pas un langage d'expression. Il n'y a ni appels de méthode, ni arithmétique, ni opérateurs ternaires à l'intérieur de `${...}` :

```yaml
vars:
  name: "My App"
  servers: [web1, web2, web3]

  first: ${servers.0}              # ✅ path lookup
  greeting: "Hello ${name}"        # ✅ string composition
  # lower: ${name.toLowerCase()}   # ❌ not supported
  # port: ${base + offset}         # ❌ not supported
  # replicas: ${env == 'prod' ? 5 : 1}  # ❌ not supported
```

Pour les valeurs calculées, exécutez une commande shell au moment du chargement avec `${cmd:...}` :

```yaml
vars:
  name: "My App"
  slug: ${cmd:echo "My App" | tr ' ' '-' | tr '[:upper:]' '[:lower:]'}
  host_count: ${cmd:wc -l < hosts.txt}
```

La logique conditionnelle appartient aux clauses `when:` des tâches (qui prennent en charge `==`, `!=`, `<`, `<=`, `>`, `>=`, `&&`, `||`, `!` et les parenthèses) ou aux étapes de script.

## Ordre de résolution des variables {#variable-resolution-order}

Les sources de configuration sont fusionnées dans cet ordre — les sources ultérieures remplacent les précédentes :

1. **Valeurs par défaut intégrées** - Priorité la plus basse
2. **Configuration globale** - `~/.xec/config.yaml`
3. **Configuration du projet** - `.xec/config.yaml` (ou `xec.yaml`)
4. **Fichier `XEC_CONFIG`** - Fichier supplémentaire référencé par la variable d'environnement
5. **Variables d'environnement `XEC_*`** - par ex. `XEC_VARS_PORT=9000` définit `vars.port`
6. **Profil actif** - Sélectionné via `XEC_PROFILE` ; priorité la plus élevée

Les paramètres de tâche (`${params.name}`) sont fournis à chaque invocation et résolus dans leur propre espace de noms, en dehors de cette fusion.

## Échappement des variables {#escaping-variables}

Seules les séquences `${...}` sont interpolées. Pour afficher littéralement `${...}`, échappez-le avec une barre oblique inverse :

```yaml
vars:
  literal: "costs \${amount} dollars"   # stays ${amount}
  price: "Price: $100"                  # no ${...}, left untouched
  command: echo $HOME                   # shell variable, untouched by Xec
```

## Bonnes pratiques {#best-practices}

### 1. Utiliser des noms descriptifs {#1-use-descriptive-names}

```yaml
# Good
vars:
  apiEndpoint: https://api.example.com
  maxRetries: 3

# Bad
vars:
  url: https://api.example.com
  n: 3
```

### 2. Regrouper les variables associées {#2-group-related-variables}

```yaml
vars:
  database:
    host: db.example.com
    port: 5432
    name: myapp
  
  cache:
    host: cache.example.com
    port: 6379
```

### 3. Fournir des valeurs par défaut {#3-provide-defaults}

```yaml
vars:
  # Always provide sensible defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
```

### 4. Documenter les variables {#4-document-variables}

```yaml
vars:
  # Maximum number of retry attempts for API calls
  maxRetries: 3
  
  # API endpoint URL (must include protocol)
  apiUrl: https://api.example.com
```

### 5. Valider tôt {#5-validate-early}

Les références sans valeur par défaut font échouer le chargement de la configuration lorsqu'elles ne sont pas résolubles, afin que les valeurs requises soient signalées immédiatement :

```yaml
vars:
  apiKey: ${secrets.api_key}       # load fails if the secret is missing
  dbHost: ${env.DB_HOST}           # load fails if DB_HOST is not set
```

```bash
# Check the configuration before running tasks
xec config validate
```

## Problèmes courants {#common-issues}

### Références circulaires {#circular-references}

```yaml
# This causes infinite loop
vars:
  a: ${b}
  b: ${a}  # Error: circular reference
```

### Variables non définies {#undefined-variables}

```yaml
vars:
  # This fails if MISSING is not defined
  value: ${env.MISSING}
  
  # Use default to prevent failure
  value: ${env.MISSING:default}
```

### Incompatibilités de types {#type-mismatches}

Une variable qui contient l'ensemble de la valeur conserve son type YAML (nombre, booléen, objet) ; une variable intégrée dans une chaîne plus longue est convertie en chaîne de caractères :

```yaml
vars:
  port: 8080         # Number — stays a number in ${port}
  portString: "8080" # String

tasks:
  connect:
    command: connect --port ${port}
```

## Débogage des variables {#debugging-variables}

### Afficher les valeurs résolues {#show-resolved-values}

```bash
# Show all variables
xec config list --path vars

# Show specific variable
xec config get vars.database.host

# Debug configuration loading
XEC_DEBUG=true xec run task
```

## Étapes suivantes {#next-steps}

- [Variables d'environnement](./environment.md) - Utiliser les variables d'environnement

## Voir aussi {#see-also}

- [Fichier de configuration](../config-file.md) - Définition des variables
- [Profils](../profiles/overview.md) - Variables spécifiques aux profils
- [Bonnes pratiques](../advanced/best-practices.md) - Modèles d'utilisation des variables
