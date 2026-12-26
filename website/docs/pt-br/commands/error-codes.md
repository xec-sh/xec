---
title: "Códigos de erro"
description: "Os códigos pelos quais uma falha pode ser identificada"
slug: "/pt-br/docs/commands/error-codes"
locale: "pt-br"
canonicalId: "commands/error-codes"
canonicalSha256: "f1389dd64216a4cb"
---

# Códigos de erro {#error-codes}

Toda falha carrega um `code`. Essa é a parte que um script ou agente deve
verificar: a mensagem é escrita para uma pessoa e pode ser reformulada; o
código é uma garantia contratual.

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

O documento de erro vai para **stderr**, e stdout permanece vazio em caso de falha,
para que quem redireciona stdout para um arquivo nunca encontre metade de um diagnóstico
nele.

## Por que palavras e não números {#why-words-and-not-numbers}

`XE0417` exigiria manter esta página aberta em outra janela para significar alguma coisa.
`CONNECTION_FAILED` não precisa disso. Códigos são lidos com muito mais frequência do que
consultados, e renomear os códigos legíveis para números quebraria todos os
verificadores já escritos contra eles sem nenhum benefício em troca.

Números de erro do sistema — `ENOENT`, `EACCES`, `ECONNREFUSED`, `ETIMEDOUT` —
são repassados sem alteração em vez de traduzidos. Eles já formam um
vocabulário que todo operador e toda linguagem conhece.

## Os códigos {#the-codes}

| Código | Significado |
|---|---|
| `USER_ERROR` | Foi solicitado ao comando algo que ele não pode fazer; a mensagem explica tudo. |
| `VALIDATION_ERROR` | Uma opção ou argumento não tinha o formato aceito pelo comando. |
| `CONFIG_ERROR` | A configuração do projeto está ausente, ilegível ou descreve algo impossível. |
| `RESOURCE_NOT_FOUND` | Um alvo, tarefa ou arquivo nomeado não existe. |
| `COMMAND_FAILED` | O comando foi executado no alvo e encerrou com código diferente de zero. |
| `TIMEOUT_ERROR` | O comando ainda estava em execução quando o tempo limite expirou. |
| `MAX_BUFFER_EXCEEDED` | O comando produziu mais saída do que o buffer permite; use streaming em vez disso. |
| `OPERATION_FAILED` | Uma operação executada pela própria ferramenta — uma cópia, uma transferência — não foi concluída. |
| `CONNECTION_FAILED` | Não foi possível alcançar o alvo, ou ele recusou a conexão. |
| `ADAPTER_ERROR` | O adaptador para esse tipo de alvo não conseguiu atender à solicitação. |
| `DOCKER_ERROR` | O Docker recusou a operação, ou o daemon não está acessível. |
| `KUBERNETES_ERROR` | O cluster recusou a operação, ou o kubectl não conseguiu alcançá-lo. |
| `NETWORK_ERROR` | Uma operação de rede falhou por um motivo que o adaptador não conseguiu classificar. |
| `CONTEXT_ERROR` | O alvo aponta para um contexto de cluster ou kubeconfig que não existe. |
| `TASK_ERROR` | Uma tarefa configurada falhou ou está definida de forma que não pode ser executada. |
| `RECIPE_ERROR` | Uma receita falhou ou está definida de forma que não pode ser executada. |
| `MODULE_ERROR` | Não foi possível carregar um script ou módulo. |
| `FILESYSTEM_ERROR` | Uma operação de arquivo falhou por um motivo sem código mais específico. |
| `SECRET_NOT_FOUND` | Nenhum segredo está armazenado com esse nome. |
| `GET_ERROR` | O segredo existe, mas não pôde ser lido do armazenamento. |
| `SET_ERROR` | O segredo não pôde ser gravado no armazenamento. |
| `DELETE_ERROR` | O segredo não pôde ser removido do armazenamento. |
| `LIST_ERROR` | O armazenamento não pôde ser enumerado. |
| `DECRYPTION_FAILED` | O registro foi encontrado, mas não pôde ser descriptografado; a senha mestra ou a máquina difere. |
| `STORAGE_ACCESS_ERROR` | O diretório de armazenamento de segredos não pode ser lido ou gravado. |
| `GIT_OPERATION_FAILED` | O provedor de segredos Git não conseguiu concluir uma operação Git. |
| `TEAM_MEMBER_NOT_FOUND` | Nenhum membro da equipe está registrado com esse nome. |
| `UNKNOWN_ERROR` | A falha não foi reconhecida; a mensagem e, com --verbose, o rastreamento de pilha são tudo o que há. |
## Códigos de saída {#exit-codes}

O código identifica *o que* falhou; o status de saída indica apenas se
algo falhou. Eles são separados de propósito — um shell pode agir com base em um e
um programa com base no outro.

- `0`: sucesso.
- O status de saída diferente de zero válido de um comando filho é preservado quando a operação
  expõe essa falha, incluindo execução `on`/`in` em alvo único.
- Erros tipados do Ops são mapeados para `2`–`9`; erros de sistema de arquivos são mapeados para `10`–`13`.
- `130` / `143`: cancelamento por `SIGINT` / `SIGTERM` após a limpeza.
- `1`: uma falha não classificada de outra forma.

Consulte o [mapeamento completo](cli-reference.md#exit-codes). Identificadores de erro e
códigos de saída de processo são contratos separados; `KUBERNETES_ERROR`, por exemplo,
não é em si um status numérico.

## Adicionando um código {#adding-a-code}

Um código é uma garantia contratual, portanto a lista é fixada: `error-codes.test.ts` falha se
um código for removido, se dois códigos descreverem a mesma ideia ou se o código-fonte
emitir um código que o catálogo não descreve. Um código que o chamador consegue ver é
um código no qual ele pode confiar para fazer correspondência.
