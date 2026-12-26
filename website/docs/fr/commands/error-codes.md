---
title: "Codes d'erreur"
description: "Les codes permettant d'identifier une défaillance"
slug: "/fr/docs/commands/error-codes"
locale: "fr"
canonicalId: "commands/error-codes"
canonicalSha256: "f1389dd64216a4cb"
---

# Codes d'erreur {#error-codes}

Chaque défaillance comporte un `code`. C'est l'élément sur lequel un script ou un agent doit s'appuyer : le message est rédigé pour un humain et peut être reformulé ; le code est une garantie.

```bash
xec on hosts.web-1 "systemctl restart nginx" -o json
```

```json
{
  "error": true,
  "code": "CONNECTION_FAILED",
  "message": "…",
  "type": "EnhancedConnectionError"
}
```

Le document d'erreur est envoyé sur **stderr**, et stdout reste vide en cas d'échec, de sorte qu'un appelant qui redirige stdout vers un fichier n'y retrouve jamais la moitié d'un diagnostic.

## Pourquoi des mots plutôt que des nombres {#why-words-and-not-numbers}

`XE0417` exigerait d'avoir cette page ouverte dans une autre fenêtre pour signifier quoi que ce soit. `CONNECTION_FAILED`, non. Les codes sont lus bien plus souvent qu'ils ne sont recherchés dans une documentation, et renommer les codes lisibles en nombres casserait tous les filtres déjà écrits contre eux, sans rien apporter en échange.

Les numéros d'erreur système — `ENOENT`, `EACCES`, `ECONNREFUSED`, `ETIMEDOUT` — sont transmis tels quels plutôt que traduits. Ils constituent déjà un vocabulaire connu de tous les opérateurs et de tous les langages.

## Les codes {#the-codes}

| Code | Signification |
|---|---|
| `USER_ERROR` | Il a été demandé à la commande quelque chose qu'elle ne peut pas faire ; le message explique tout. |
| `VALIDATION_ERROR` | Une option ou un argument n'avait pas la forme acceptée par la commande. |
| `CONFIG_ERROR` | La configuration du projet est manquante, illisible ou décrit quelque chose d'impossible. |
| `RESOURCE_NOT_FOUND` | Une cible, tâche ou fichier nommé n'existe pas. |
| `COMMAND_FAILED` | La commande s'est exécutée sur la cible et a retourné un code de sortie non nul. |
| `TIMEOUT_ERROR` | La commande était encore en cours d'exécution lorsque son délai a expiré. |
| `MAX_BUFFER_EXCEEDED` | La commande a produit plus de sortie que le tampon ne le permet ; diffusez-la en flux à la place. |
| `OPERATION_FAILED` | Une opération effectuée par cet outil lui-même — une copie, un transfert — ne s'est pas terminée. |
| `CONNECTION_FAILED` | La cible n'a pas pu être jointe ou a refusé la connexion. |
| `ADAPTER_ERROR` | L'adaptateur pour ce type de cible n'a pas pu exécuter la requête. |
| `DOCKER_ERROR` | Docker a refusé l'opération, ou le démon est injoignable. |
| `KUBERNETES_ERROR` | Le cluster a refusé l'opération, ou kubectl n'a pas pu le joindre. |
| `NETWORK_ERROR` | Une opération réseau a échoué pour une raison que l'adaptateur n'a pas pu classifier. |
| `CONTEXT_ERROR` | La cible désigne un contexte de cluster ou un kubeconfig qui n'existe pas. |
| `TASK_ERROR` | Une tâche configurée a échoué ou est définie d'une manière qui ne peut pas être exécutée. |
| `RECIPE_ERROR` | Une recette a échoué ou est définie d'une manière qui ne peut pas être exécutée. |
| `MODULE_ERROR` | Un script ou un module n'a pas pu être chargé. |
| `FILESYSTEM_ERROR` | Une opération sur le système de fichiers a échoué pour une raison sans code plus précis. |
| `SECRET_NOT_FOUND` | Aucun secret n'est enregistré sous ce nom. |
| `GET_ERROR` | Le secret existe mais n'a pas pu être lu depuis le magasin. |
| `SET_ERROR` | Le secret n'a pas pu être écrit dans le magasin. |
| `DELETE_ERROR` | Le secret n'a pas pu être supprimé du magasin. |
| `LIST_ERROR` | Le magasin n'a pas pu être énuméré. |
| `DECRYPTION_FAILED` | L'enregistrement a été trouvé mais n'a pas pu être déchiffré ; la phrase secrète ou la machine diffère. |
| `STORAGE_ACCESS_ERROR` | Le répertoire du magasin de secrets ne peut pas être lu ou écrit. |
| `GIT_OPERATION_FAILED` | Le fournisseur de secrets git n'a pas pu mener à bien une opération git. |
| `TEAM_MEMBER_NOT_FOUND` | Aucun membre d'équipe n'est enregistré sous ce nom. |
| `UNKNOWN_ERROR` | La défaillance n'a pas été reconnue ; le message et, avec --verbose, la trace d'appels sont tout ce qui est disponible. |

## Codes de sortie {#exit-codes}

Le code identifie *ce qui* a échoué ; le statut de sortie indique uniquement si quelque chose a échoué. Ils sont volontairement distincts — un shell peut réagir à l'un et un programme à l'autre.

- `0` : succès.
- Un code de sortie non nul valide d'une commande enfant est préservé lorsque l'opération expose cette défaillance, y compris lors d'une exécution `on`/`in` sur une cible unique.
- Les erreurs Ops typées correspondent aux codes `2`–`9` ; les erreurs système du système de fichiers correspondent aux codes `10`–`13`.
- `130` / `143` : annulation par `SIGINT` / `SIGTERM` après nettoyage.
- `1` : une défaillance non classifiée autrement.

Consultez la [correspondance complète](cli-reference.md#exit-codes). Les identifiants d'erreur et les codes de sortie de processus sont des contrats distincts ; `KUBERNETES_ERROR`, par exemple, n'est pas lui-même un statut numérique.

## Ajouter un code {#adding-a-code}

Un code est un engagement, la liste est donc figée : `error-codes.test.ts` échoue si l'un d'eux est supprimé, si deux codes décrivent la même idée, ou si le code source émet un code que le catalogue ne décrit pas. Un code qu'un appelant peut voir est un code sur lequel il peut filtrer.
