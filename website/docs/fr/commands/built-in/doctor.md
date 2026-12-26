---
title: "doctor"
description: "Vérifier l'environnement dans lequel xec s'exécute"
slug: "/fr/docs/commands/built-in/doctor"
locale: "fr"
canonicalId: "commands/built-in/doctor"
canonicalSha256: "07f9e1d93c9c7ca7"
---

# doctor {#doctor}

Établir un diagnostic de la machine et du projet dans lesquels xec s'apprête à s'exécuter.

## Synopsis {#synopsis}

```bash
xec doctor [options]
```

## Description {#description}

Tout ce que signale cette commande a déjà provoqué une erreur déroutante
ailleurs : un démon Docker qui ne tourne pas, un Node trop ancien pour le
retrait de types sur lequel reposent les tâches `.ts`, un répertoire sans
projet, ou un magasin de secrets que le dépôt environnant est sur le point
de commiter. Chacune de ces situations produit une erreur au moment de
l'utilisation, formulée dans les termes de l'opération qui l'a rencontrée en
premier — un délai expiré, un échec de lancement, une erreur d'analyse bien
éloignée de la cause réelle.

Poser directement la question coûte moins cher que de remonter une trace
d'appel. Pour un agent, qui ne peut pas inspecter la machine visuellement,
c'est le seul moyen de savoir ce qui est disponible avant de choisir comment
procéder.

## Options {#options}

- `--deep` - Contacter également le démon Docker et lire le contexte
  Kubernetes courant. Omis par défaut car ces deux opérations peuvent se
  bloquer sur une configuration défectueuse, alors que trouver un binaire et
  lui demander sa version ne le peut pas.
- `-o, --output <format>` - `text` (par défaut), `json`, `yaml`, `csv`

## Exemples {#examples}

```bash
# Report on this machine and project
xec doctor

# The same report as data
xec doctor -o json

# Use as a precondition
xec doctor && ./deploy.sh
```

## Sortie {#output}

```console
$ xec doctor
✓ Node: 22.18.0 on darwin/arm64
✓ Output: interactive
✓ docker: Docker version 27.4.0, build bde2b89
! kubectl: not found
  Install it if you need it — needed for kubernetes targets.
✓ ssh: OpenSSH_9.8p1, LibreSSL 3.3.6
✓ git: git version 2.49.0
✓ Project: /srv/app/.xec/config.yaml (48 lines)
✓ Secrets: /srv/app/.xec/secrets, excluded from git
```

Chaque vérification porte un **identifiant stable** — `runtime.node`,
`tool.docker`, `project`, `secrets` — sur lequel un script doit s'appuyer.
Les libellés sont destinés aux humains et peuvent être reformulés.

```json
{
  "ok": true,
  "failed": 0,
  "warnings": 1,
  "checks": [
    { "id": "runtime.node", "name": "Node", "status": "ok", "detail": "22.18.0 on darwin/arm64" },
    { "id": "tool.kubectl", "name": "kubectl", "status": "warn", "detail": "not found",
      "fix": "Install it if you need it — needed for kubernetes targets." }
  ]
}
```

Le rapport constitue la réponse, il est donc envoyé sur stdout ; le décompte
final est envoyé sur stderr avec le reste de la narration.

Rien ici ne nomme ni n'affiche de secret. Un diagnostic qu'il faut expurger
avant de le coller dans un ticket n'est pas un diagnostic.

## Codes de sortie {#exit-codes}

- `0` - Aucune vérification n'a échoué. Les avertissements ne font pas échouer
  la commande : ils signalent quelque chose d'absent qui n'est pas toujours
  nécessaire, si bien qu'un `kubectl` manquant ne bloque pas
  `xec doctor && ./deploy.sh` sur une machine sans clusters.
- `1` - Au moins une vérification a échoué.

## Commandes associées {#related-commands}

- [new](new.md) - Créer le projet que `doctor` signale comme manquant
- [secrets](secrets.md) - Le magasin dont `doctor` vérifie l'exclusion de Git
