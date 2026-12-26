---
title: "forward"
description: "Rediriger des ports depuis des cibles distantes vers la machine locale"
slug: "/fr/docs/commands/built-in/forward"
locale: "fr"
canonicalId: "commands/built-in/forward"
canonicalSha256: "89cb639e31cc7713"
---

# forward {#forward}

Redirige des ports entre le système local et des cibles distantes (hôtes SSH, conteneurs Docker, pods Kubernetes).

## Synopsis {#synopsis}

```bash
xec forward [options] <target> <port-mapping>
xec fwd [options] <target> <port-mapping>  # Alias
```

## Description {#description}

La commande `forward` établit des tunnels de redirection de ports entre votre machine locale et des cibles distantes. Elle prend en charge la redirection de ports SSH, le mappage de ports de conteneurs Docker et la redirection de ports de pods Kubernetes.

## Arguments {#arguments}

- `<target>` - Cible depuis laquelle effectuer la redirection (hôte SSH, conteneur Docker ou pod Kubernetes)
- `<port-mapping>` - Spécification du mappage de ports (voir le format de mappage de ports ci-dessous)

### Format de mappage de ports {#port-mapping-format}

Les mappages de ports peuvent être spécifiés sous la forme suivante :
- `PORT` - Rediriger le même numéro de port (local:PORT → distant:PORT)
- `LOCAL:REMOTE` - Rediriger un port local vers un port distant différent
- `0:REMOTE` - Sélectionner automatiquement un port local disponible
- `PORT1,PORT2` - Rediriger plusieurs ports (séparés par des virgules)
- `LOCAL1:REMOTE1,LOCAL2:REMOTE2` - Plusieurs mappages personnalisés

## Options {#options}

### Options courantes {#common-options}

- `-o, --output <format>` - Format de sortie : `text` (par défaut), `json`, `yaml`, `csv`
- `-c, --config <path>` - Chemin vers le fichier de configuration

### Options générales {#general-options}

- `-p, --profile <profile>` - Profil de configuration à utiliser
- `-i, --interactive` - Mode interactif pour configurer la redirection de ports
- `-b, --bind <address>` - Adresse de liaison locale (par défaut : `127.0.0.1`)
- `-r, --reverse` - Redirection de port inverse (du distant vers le local) - cibles SSH uniquement
- `--background` - Exécuter la redirection de ports en arrière-plan
- `-v, --verbose` - Activer la sortie détaillée
- `-q, --quiet` - Supprimer la sortie
- `--dry-run` - Prévisualiser la redirection de ports sans l'établir

## Exemples {#examples}

### Redirection de ports de base {#basic-port-forwarding}

Rediriger des ports de services courants :

```bash
# Forward PostgreSQL from SSH host
xec forward hosts.db 5432

# Forward MySQL from Docker container
xec forward containers.mysql 3306

# Forward Redis from Kubernetes pod
xec forward pods.redis 6379
```

### Mappage de ports personnalisé {#custom-port-mapping}

Mapper vers des ports locaux différents :

```bash
# Forward remote port 80 to local port 8080
xec forward pods.webapp 8080:80

# Forward remote PostgreSQL to local port 15432
xec forward hosts.database 15432:5432

# Forward multiple services
xec forward hosts.server 8080:80,8443:443
```

### Sélection automatique de port {#auto-port-selection}

Laisser Xec choisir des ports locaux disponibles :

```bash
# Auto-select local port for remote service
xec forward hosts.api 0:3000

# Auto-select for multiple ports
xec forward containers.app 0:8080,0:9090
```

### Différentes adresses de liaison {#different-bind-addresses}

Contrôler l'adresse de liaison locale :

```bash
# Bind to all interfaces (accessible from network)
xec forward --bind 0.0.0.0 hosts.web 8080:80

# Bind to specific interface
xec forward --bind 192.168.1.100 containers.api 3000

# Default: localhost only (127.0.0.1)
xec forward hosts.db 5432
```

### Mode arrière-plan {#background-mode}

Exécuter la redirection de ports en arrière-plan :

```bash
# Start forwarding in background
xec forward --background pods.service 8080

# Multiple background forwards
xec forward --background hosts.db 5432
xec forward --background hosts.cache 6379
```

### Mode interactif {#interactive-mode}

Utiliser des invites interactives pour la configuration :

```bash
# Interactive setup
xec forward -i

# Prompts for:
# - Target type (SSH/Docker/Kubernetes)
# - Specific target selection
# - Remote port
# - Local port configuration
# - Additional options
```

## Types de cibles {#target-types}

### Hôtes SSH {#ssh-hosts}

Rediriger des ports via des tunnels SSH :

```bash
# Basic SSH forwarding
xec forward hosts.prod 3000

# Multiple SSH forwards
xec forward hosts.gateway 80,443,3306

# Custom SSH host configuration
xec forward hosts.bastion 22222:22
```

### Conteneurs Docker {#docker-containers}

Rediriger des ports depuis des conteneurs Docker :

```bash
# Forward from running container
xec forward containers.webapp 8080

# Forward multiple container ports
xec forward containers.stack 3000,3001,3002

# Uses Docker networking internally
xec forward containers.db 27017
```

### Pods Kubernetes {#kubernetes-pods}

Rediriger des ports depuis des pods Kubernetes :

```bash
# Forward from pod
xec forward pods.frontend 3000

# Forward with namespace (from config)
xec forward pods.backend 8080

# Multiple pod ports
xec forward pods.monitoring 9090,9093,3000
```

## Utilisation avancée {#advanced-usage}

### Redirection de ports multiples {#multiple-port-forwarding}

Rediriger plusieurs ports simultanément :

```bash
# Forward web and API ports
xec forward hosts.server 80,443,3000,8080

# Different local/remote mappings
xec forward containers.stack 8080:80,8443:443,13306:3306

# Mix auto and fixed ports
xec forward pods.services 0:9090,8080:8080,0:3000
```

### Chaînes de tunnels {#tunnel-chains}

Créer des scénarios de redirection complexes :

```bash
# Forward through jump host (configured in SSH)
xec forward hosts.internal-db 5432

# Access container through SSH tunnel
xec forward hosts.docker-host 8080:80

# Kubernetes through bastion
xec forward hosts.k8s-bastion 6443:6443
```

### Découverte de services {#service-discovery}

Utiliser avec des modèles de découverte de services :

```bash
# Forward all database ports
xec forward hosts.db 5432,6379,27017

# Forward monitoring stack
xec forward pods.monitoring 3000,9090,9093,8086

# Forward development services
xec forward containers.dev 3000,3001,4200,8080
```

## Configuration {#configuration}

Définir les options de redirection par défaut dans `.xec/config.yaml` :

```yaml
targets:
  hosts:
    database:
      type: ssh
      host: db.internal
      username: deploy
      # SSH config for tunneling
      localForward:
        - 5432:localhost:5432
        - 6379:localhost:6379

commands:
  forward:
    bind: "127.0.0.1"
    background: false
```

## Sécurité réseau {#network-security}

### Sécurité de l'adresse de liaison {#bind-address-security}

- `127.0.0.1` (par défaut) - Accès local uniquement
- `0.0.0.0` - Accessible sur le réseau (à utiliser avec prudence)
- IP spécifique - Lier à une interface réseau spécifique

### Considérations relatives au pare-feu {#firewall-considerations}

```bash
# Local-only (safe default)
xec forward hosts.db 5432

# Network accessible (requires firewall rules)
xec forward --bind 0.0.0.0 hosts.api 8080

# Check local port usage
netstat -an | grep LISTEN
```

## Dépannage {#troubleshooting}

### Problèmes courants {#common-issues}

**Port déjà utilisé :**
```bash
# Use different local port
xec forward hosts.service 18080:8080

# Or auto-select
xec forward hosts.service 0:8080
```

**Permission refusée (ports < 1024) :**
```bash
# Use higher local port
xec forward hosts.web 8080:80

# Or use sudo (not recommended)
sudo xec forward hosts.web 80
```

**Connexion refusée :**
- Vérifiez que le service cible est en cours d'exécution
- Vérifiez les règles du pare-feu
- Confirmez la configuration de la cible

### Débogage {#debugging}

```bash
# Verbose output for debugging
xec forward -v hosts.service 3000

# Dry run to test configuration
xec forward --dry-run pods.app 8080:80

# Check active forwards
ps aux | grep "xec forward"
netstat -an | grep LISTEN
```

## Nettoyage {#cleanup}

Les redirections de ports sont automatiquement nettoyées lorsque :
- Le processus est terminé (Ctrl+C)
- La session de terminal se termine
- Le système s'arrête

Pour les redirections en arrière-plan :
```bash
# Find forward processes
ps aux | grep "xec forward"

# Kill specific forward
kill <pid>

# Kill all forwards
pkill -f "xec forward"
```

## Considérations relatives aux performances {#performance-considerations}

- La redirection SSH ajoute une surcharge liée au chiffrement
- La redirection Docker utilise `socat` pour plus d'efficacité
- La redirection Kubernetes utilise `kubectl` natif
- Plusieurs ports partagent le même tunnel lorsque c'est possible

## Limitations {#limitations}

- La redirection inverse (`-r`) est disponible uniquement pour les cibles SSH
- La redirection UDP n'est pas prise en charge
- La redirection dynamique de ports (SOCKS) n'est pas disponible
- Maximum de 65535 ports par cible

## Commandes associées {#related-commands}

- [on](on.md) - Exécuter des commandes sur des hôtes SSH
- [in](in.md) - Exécuter des commandes dans des conteneurs/pods
- [copy](copy.md) - Transférer des fichiers vers/depuis des cibles

## Codes de sortie {#exit-codes}

- `0` - Succès, redirection établie
- `1` - Erreur générale
- `2` - Arguments invalides
- `3` - Cible introuvable
- `4` - Échec de liaison du port
- `5` - Erreur réseau
