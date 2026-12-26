---
title: "completion"
description: "Afficher un script d'autocomplétion pour le shell"
slug: "/fr/docs/commands/built-in/completion"
locale: "fr"
canonicalId: "commands/built-in/completion"
canonicalSha256: "3bd9c5f158d005d8"
---

# completion {#completion}

L'autocomplétion par tabulation, y compris pour les noms que seul votre projet connaît.

## Synopsis {#synopsis}

```bash
xec completion <bash|zsh|fish>
```

## Description {#description}

Une liste statique de sous-commandes constitue la moitié la plus simple de
l'autocomplétion et la moins utile : une douzaine de noms que tout le monde
apprend en une semaine. Ce dont un opérateur n'arrive réellement pas à se
souvenir, c'est l'hôte dans `xec on hosts.<tab>`, qui réside dans sa
configuration, évolue lorsqu'il la modifie et qu'aucun script généré ne peut
contenir.

Le script généré est donc léger : à chaque tabulation, il demande les
propositions à `xec completion --complete`. Cela coûte un processus par
complétion, ce qui est le compromis adopté par toutes les CLI modernes : une
liste figée au moment de l'installation devient obsolète dès que vous ajoutez
un hôte.

## Installation {#installation}

```bash
# bash
xec completion bash >> ~/.bashrc

# zsh — anywhere on $fpath
xec completion zsh > ~/.zfunc/_xec

# fish
xec completion fish > ~/.config/fish/completions/xec.fish
```

## Ce qu'elle complète {#what-it-completes}

| Après | Propositions |
|---|---|
| `xec ` | noms des commandes |
| `xec on `, `in`, `copy`, `logs`, `watch`, `forward` | cibles configurées et `local` |
| `xec run ` | tâches configurées |

```console
$ xec on <tab>
containers.api   hosts.db-master   hosts.web-1   local

$ xec run <tab>
deploy   migrate
```

En dehors d'un projet, ou avec une configuration qui ne s'analyse pas,
l'autocomplétion ne propose rien plutôt que de signaler une erreur : une
tabulation qui affiche une trace d'erreur dans la ligne de commande est pire
qu'une tabulation qui ne fait rien.

## Commandes associées {#related-commands}

- [config](config.md) - D'où proviennent les noms de cibles et de tâches complétés
