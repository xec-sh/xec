---
sidebar_position: 6
title: "Manipulação Segura de Senha Sudo"
description: "Como o adaptador SSH entrega senhas do sudo e as propriedades reais de segurança de cada método"
slug: "/pt-br/docs/targets/ssh/sudo-security"
locale: "pt-br"
canonicalId: "targets/ssh/sudo-security"
canonicalSha256: "d11210b407d06d3a"
---

# Manipulação Segura de Senha Sudo {#secure-sudo-password-handling}

## Visão Geral {#overview}

Definir `sudo` em um comando SSH envolve *todo* o comando em `sudo` (ou `sudo -u <user>`) — não escreva `sudo` na string do comando por conta própria e não passe o comando como um argumento separado para `$.ssh()`: o destino é o único argumento que `$.ssh()` recebe, e o comando vem do template marcado.

```typescript
await $.ssh({
  host: 'server.example.com',
  username: 'user',
  sudo: {
    enabled: true,
    password: process.env['SUDO_PASSWORD'],
    passwordMethod: 'secure',
  },
})`apt-get update`;
```

`sudo` só pode ser definido na chamada inicial `$.ssh({...})` (a forma de objeto) — não há um método encadeável `.sudo(...)` para adicioná-lo depois como funcionam `.env()` ou `.timeout()`, e a abreviação em string (`$.ssh('user@host')`) não tem onde colocá-lo.

## Métodos de Senha {#password-methods}

`sudo.passwordMethod` seleciona como a senha chega ao `sudo` no host remoto. Comportamento real, verificado em `packages/core/src/adapters/ssh/index.ts`:

### `'secure'` (recomendado) {#secure-recommended}

Grava um script askpass de uso único em `/tmp/.xec-askpass-<random>` no host **remoto** via heredoc, aplica `chmod 700` nele, executa o comando por meio de `SUDO_ASKPASS=<path> sudo -A`, depois remove o script e preserva o código de saída real do comando — tudo em uma única viagem de rede. A senha nunca aparece na saída de `ps`/lista de processos no host remoto.

```typescript
await $.ssh({ host: 'server.example.com', username: 'deploy', sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' } })`systemctl restart nginx`;
```

### `'stdin'` (padrão quando uma senha é definida) {#stdin-default-when-a-password-is-set}

Envia a senha por pipe para `sudo -S` com `printf`: `printf '%s\n' <password> | sudo -S sh -c '<command>'`. O adaptador registra um `console.warn` recomendando `'secure'` em vez disso. A senha é incorporada no comando shell remoto. Prefira `secure` para entrega de senha.

### `'echo'` {#echo}

Na implementação atual, executa exatamente o mesmo caminho `printf ... | sudo -S` que `'stdin'` — não há diferença de comportamento entre eles. Existe apenas como valor aceito para compatibilidade retroativa; prefira `'stdin'` ou, melhor ainda, `'secure'`.

### `'askpass'` {#askpass}

Usa o mesmo script askpass privado e aleatório e o mesmo caminho de limpeza que `'secure'`.

### Sem `password` definida {#no-password-set}

Se `sudo.enabled` for `true`, mas nenhuma `password` for fornecida, o comando é executado como `sudo sh -c '<command>'` simples, sem entrega de senha alguma. Isso só funciona se a conta tiver permissões de sudo `NOPASSWD` no destino, pois não há terminal interativo em um canal exec SSH para que o `sudo` solicite a senha.

## Executando como um Usuário Específico {#running-as-a-specific-user}

```typescript
await $.ssh({
  host: 'db.example.com', username: 'deploy',
  sudo: { enabled: true, user: 'postgres', password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' },
})`psql --version`;
```

produz `sudo -u postgres sh -c '<command>'`. O nome de usuário é validado contra `[A-Za-z0-9._][A-Za-z0-9._-]*` (máximo de 32 caracteres) antes de chegar à linha de comando remota — um valor como `root; rm -rf /` é rejeitado diretamente em vez de ser colocado entre aspas e falhar silenciosamente.

## Definindo um Padrão para Todo Comando {#setting-a-default-for-every-command}

Para evitar repetir `sudo` em cada chamada, configure-o uma vez no adaptador em vez de por comando:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      sudo: { enabled: false, method: 'secure-askpass' }, // per-command sudo.enabled still overrides this
    },
  },
});
```

Nesse nível de configuração do adaptador, o campo é `method` (não `passwordMethod`), e ele aceita adicionalmente `'secure-askpass'` como alias para `'secure'` — ambos seguem o mesmo caminho de código descrito acima. O tipo por comando `sudo.passwordMethod` expõe apenas `'secure'`.

## `SecurePasswordHandler` {#securepasswordhandler}

`SecurePasswordHandler` (`packages/core/src/adapters/ssh/secure-password.ts`) é um armazenador de credenciais em memória de propósito geral: ele criptografa em AES-256-GCM os valores que você fornece, pode gravar um script askpass *local* e zera seus buffers em `dispose()`. Ele **não** é o que constrói o script askpass remoto para o método sudo SSH `'secure'` descrito acima — esse método constrói seu script diretamente no host remoto via heredoc de shell. `sudo.secureHandler` aceita uma instância de `SecurePasswordHandler` para compatibilidade futura, mas fornecer uma atualmente não tem efeito no comportamento do sudo SSH.

Sua API real e funcional:

```typescript
import { SecurePasswordHandler } from '@xec-sh/core';

const handler = new SecurePasswordHandler();
handler.storePassword('id', 'secret');
const value = handler.retrievePassword('id'); // 'secret'
await handler.cleanup(); // wipes memory and any local temp files it created
```

Também disponíveis: `SecurePasswordHandler.maskPassword(command, password)` estático para limpar uma senha de uma string antes de registrá-la em log, e os helpers estáticos `generatePassword(length?)` / `validatePassword(password)`. Não existem `getPassword(service)`, `promptPassword()` nem integração com keychain — ele não lê nem solicita entrada de uma sessão interativa.

## Considerações de Segurança {#security-considerations}

1. Exposição na lista de processos: `'stdin'`/`'echo'` expõem brevemente a senha para qualquer processo capaz de ler a tabela de processos remota durante o pipe; `'secure'` não.
2. Histórico do shell: nenhum desses métodos grava a senha no arquivo de histórico do shell remoto, pois ela é enviada por pipe ou lida de um script em vez de ser passada como argumento de comando.
3. Limpeza: `'secure'` remove seu script temporário incondicionalmente, inclusive quando o comando envolvido falha.
4. Prefira chaves SSH junto com entradas `NOPASSWD` no sudoers em cenários totalmente automatizados em vez de passar uma senha de sudo.

## Solução de Problemas {#troubleshooting}

- **"sudo: no askpass program specified"** — verifique se a conta remota consegue criar e executar seu script askpass temporário privado.
- **O comando parece ter sucesso, mas não faz nada** — verifique se o comando em si já não começa com `sudo`; envolver um comando já prefixado com `sudo` executa `sudo sh -c 'sudo …'`, o que normalmente ainda funciona, mas não é o pretendido e duplica o caminho de solicitação de senha.
- **Funciona interativamente via `ssh`, mas falha pelo Xec** — comandos sudo aqui são executados em um canal exec não interativo; qualquer coisa que dependa de um TTY (um prompt interativo de senha, políticas do `sudo` que exijam um) precisa de `passwordMethod: 'secure'` ou de uma entrada `NOPASSWD`, não de uma senha simples.

## Veja Também {#see-also}

- [Visão Geral do SSH](./overview.md) - o campo `sudo` em contexto
- [Autenticação](./authentication.md) - credenciais em nível de conexão (uma questão distinta da senha do sudo)
- [Configuração de Conexão](./connection-config.md) - configuração em todo o adaptador via `configure()`
