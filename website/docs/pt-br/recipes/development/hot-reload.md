---
title: "Fluxos de Desenvolvimento com Hot Reload"
description: "Implemente fluxos de trabalho de desenvolvimento ao vivo e com hot reload usando o Xec"
slug: "/pt-br/docs/recipes/development/hot-reload"
locale: "pt-br"
canonicalId: "recipes/development/hot-reload"
canonicalSha256: "5e1217d7ccc785ae"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/loader/src/watch/file-watcher.ts
---

# Fluxos de Desenvolvimento com Hot Reload {#hot-reload-development-workflows}

## Problema {#problem}

Configurar fluxos de trabalho de desenvolvimento eficientes com recompilação automática, substituição de módulos a quente (hot module replacement) e recarregamento sincronizado do navegador entre múltiplos serviços e ambientes.

## Solução {#solution}

O Xec fornece recursos integrados de observação de arquivos e execução de comandos, enquanto o servidor de desenvolvimento selecionado gerencia o HMR e as reinicializações do backend. Use o observador compartilhado do Xec para etapas de build adicionais em vez de introduzir um segundo observador ou protocolo de recarregamento.

## Exemplo rápido {#quick-example}

```typescript
// The package scripts own their framework's HMR/restart behavior.
// Xec awaits both programs and propagates failure and cancellation.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`
], { maxConcurrency: 2 });
```

## Receitas completas de Hot Reload {#complete-hot-reload-recipes}

### Configuração {#configuration}

```yaml
version: '1.0'
tasks:
  dev:
    description: Start the project development servers
    command: xec run scripts/dev-server.ts
  watch-assets:
    description: Rebuild additional assets through Xec's shared watcher
    command: xec watch local "src/assets/**/*" --command "npm run build:assets"
```

### Servidor de desenvolvimento full-stack {#full-stack-development-server}

```typescript
// scripts/dev-server.ts
import { $ } from '@xec-sh/core';

// Vite/React/your backend runtime own HMR and process replacement. Xec does not
// create another WebSocket protocol or rewrite the application's configuration.
// Define these scripts in package.json before starting this orchestrator.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`,
  $`xec watch local "src/assets/**/*" --command "npm run build:assets"`
], { maxConcurrency: 3 });
```

### Hot Reload no desenvolvimento mobile {#mobile-development-hot-reload}

```typescript
// Let the project's installed mobile toolchain own hot reload and device selection.
// Start the desired emulator separately; do not start every device implicitly.
const platform = args[0];
if (platform === 'react-native') {
  await $`npm run dev:mobile`;
} else if (platform === 'flutter') {
  await $`flutter run --hot`;
} else {
  throw new Error('Select react-native or flutter');
}
```

## Exemplos de uso {#usage-examples}

```bash
# Start full development environment
xec dev

# Watch specific files
xec watch local "src/**/*.ts" --command "npm run build"

# Run the full-stack script directly
xec run scripts/dev-server.ts

# Mobile development
xec run scripts/mobile-dev.ts react-native
```

## Boas práticas {#best-practices}

1. **Use a observação de arquivos com eficiência** com padrões de exclusão (ignore) adequados
2. **Aplique debounce em alterações rápidas** para evitar recompilações excessivas
3. **Implemente o encerramento gracioso** para todos os processos
4. **Use hot module replacement** sempre que possível
5. **Separe os processos de build e servidor**
6. **Monitore o uso de memória** durante sessões longas de desenvolvimento
7. **Faça cache das dependências** para recompilações mais rápidas

## Solução de problemas {#troubleshooting}

### Porta já em uso {#port-already-in-use}

Inspecione o processo ouvinte e a porta configurada do servidor. Encerre apenas o processo de desenvolvimento que pertence a você ou selecione outra porta por meio da configuração desse servidor.

```bash
lsof -i :3000
```

### Hot Reload não está funcionando {#hot-reload-not-working}

Verifique primeiro a saída do servidor de desenvolvimento. Confirme o caminho observado, os diretórios ignorados e se a ferramenta espera uma reinicialização completa ou suporta HMR. Use o observador do Xec para arquivos fora do grafo de observação desse framework; evite que duas ferramentas recompilem o mesmo diretório de saída.

## Tópicos relacionados {#related-topics}

- [Configuração de banco de dados](database-setup.md)
- [Simulação de API (Mocking)](api-mocking.md)
- [Geração de dados de teste](test-data.md)
- [Desenvolvimento com Docker](../deployment/docker-deploy.md)
