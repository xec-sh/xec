---
title: "doctor"
description: "Verifique o ambiente em que o xec é executado"
slug: "/pt-br/docs/commands/built-in/doctor"
locale: "pt-br"
canonicalId: "commands/built-in/doctor"
canonicalSha256: "07f9e1d93c9c7ca7"
---

# doctor {#doctor}

Gera um relatório sobre a máquina e o projeto nos quais o xec está prestes a ser executado.

## Sinopse {#synopsis}

```bash
xec doctor [options]
```

## Descrição {#description}

Tudo o que este comando relata já causou alguma falha confusa em outro momento: um daemon do Docker que não está em execução, um Node antigo demais para a remoção de tipos (type stripping) da qual as tarefas `.ts` dependem, um diretório sem nenhum projeto ou um cofre de segredos que o repositório ao redor está prestes a commitar. Cada uma dessas situações gera um erro no momento do uso, formulado nos termos da operação que por acaso esbarrou nele primeiro — um timeout, uma falha de spawn, um erro de parse bem distante da causa real.

Perguntar diretamente é mais barato do que investigar de trás para frente a partir de um stack trace. Para um agente, que não consegue olhar diretamente para a máquina, essa é a única maneira de descobrir o que está disponível antes de escolher como fazer algo.

## Opções {#options}

- `--deep` - Também consulta o daemon do Docker e lê o contexto atual do Kubernetes. Omitido por padrão porque ambos podem travar em uma configuração ruim, ao passo que encontrar um binário e perguntar sua versão não trava.
- `-o, --output <format>` - `text` (padrão), `json`, `yaml`, `csv`

## Exemplos {#examples}

```bash
# Report on this machine and project
xec doctor

# The same report as data
xec doctor -o json

# Use as a precondition
xec doctor && ./deploy.sh
```

## Saída {#output}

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

Cada verificação carrega um **ID estável** — `runtime.node`, `tool.docker`, `project`, `secrets` — que é no que um script deve fazer a correspondência. Os nomes são voltados para leitura humana e podem ser reformulados.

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

O relatório é a resposta, portanto vai para `stdout`; o resumo final vai para `stderr` junto com o restante da narração.

Nada aqui nomeia ou imprime um segredo. Um diagnóstico que você precisa editar para ocultar dados antes de colar em uma issue não é um diagnóstico.

## Códigos de Saída {#exit-codes}

- `0` - Nenhuma verificação falhou. Avisos (warnings) não causam falha: eles descrevem algo ausente que nem sempre é necessário, de modo que um `kubectl` ausente não bloqueia `xec doctor && ./deploy.sh` em uma máquina sem clusters.
- `1` - Pelo menos uma verificação falhou.

## Comandos Relacionados {#related-commands}

- [new](new.md) - Cria o projeto que o `doctor` relata como ausente
- [secrets](secrets.md) - O cofre que o `doctor` verifica se está excluído do git
