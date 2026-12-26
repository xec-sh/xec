---
title: "Gerenciamento de Certificados SSL"
description: "Automatize a renovação e a implantação de certificados SSL entre ambientes"
slug: "/pt-br/docs/recipes/maintenance/certificate-renewal"
locale: "pt-br"
canonicalId: "recipes/maintenance/certificate-renewal"
canonicalSha256: "5c52e81ed1131a02"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Gerenciamento de Certificados SSL {#ssl-certificate-management}

## Problema {#problem}

Gerenciar certificados SSL/TLS em vários servidores e ambientes exige acompanhar datas de expiração, coordenar renovações, implantar certificados atualizados e recarregar serviços sem tempo de inatividade.

## Solução {#solution}

O Xec automatiza todo o ciclo de vida dos certificados usando o Let's Encrypt para renovações automáticas, com suporte a certificados wildcard, configurações multi-domínio e diversos servidores web.

## Exemplo Rápido {#quick-example}

```typescript
// Certbot owns renewal and locking; the hook runs only after a successful renewal.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
```

## Sistema Completo de Gerenciamento de Certificados {#complete-certificate-management-system}

### 1. Configuração Automatizada do Let's Encrypt {#1-automated-lets-encrypt-setup}

```typescript
const domain = process.env.CERT_DOMAIN;
const email = process.env.ACME_EMAIL;
const webroot = process.env.ACME_WEBROOT;
if (!domain || !/^[a-zA-Z0-9.-]+$/.test(domain) || !email || !webroot) {
  throw new Error('CERT_DOMAIN, ACME_EMAIL and ACME_WEBROOT are required');
}
// Provision the HTTP challenge route and review the ACME terms before running.
// Xec does not rewrite nginx configuration or accept credentials implicitly.
await $`certbot certonly --webroot --webroot-path ${webroot} --domain ${domain} --email ${email} --agree-tos --non-interactive`.timeout(600_000);
await $`nginx -t`;
await $`systemctl reload nginx`;
```

### 2. Fluxo Automatizado de Renovação {#2-automated-renewal-workflow}

```typescript
// scripts/renew-certificates.ts — invoke from the host's existing scheduler.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
// A failure propagates to the scheduler. Do not catch it and report success.
// There is no second in-process cron daemon or competing renewal policy.
```

### 3. Gerenciamento de Certificados Multi-Domínio {#3-multi-domain-certificate-management}

```typescript
import { X509Certificate } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const domains = ['example.com', 'api.example.com'];
const now = Date.now();
for (const domain of domains) {
  const cert = new X509Certificate(await readFile(`/etc/letsencrypt/live/${domain}/fullchain.pem`));
  const expires = Date.parse(cert.validTo);
  if (!Number.isFinite(expires)) throw new Error(`Invalid expiry for ${domain}`);
  console.log({ domain, expires: cert.validTo, daysRemaining: Math.floor((expires - now) / 86_400_000) });
  if (expires - now < 30 * 86_400_000) process.exitCode = 1;
}
```

### 4. Painel de Monitoramento de Certificados {#4-certificate-monitoring-dashboard}

```typescript
// Produce a bounded observation for an existing dashboard/monitoring collector.
// Hosting a web UI and controlling access belong to that application.
import { X509Certificate } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const certificate = new X509Certificate(await readFile('/etc/letsencrypt/live/example.com/fullchain.pem'));
const report = { domain: 'example.com', validTo: certificate.validTo, observedAt: new Date().toISOString() };
console.log(JSON.stringify(report));
if (Date.parse(certificate.validTo) <= Date.now()) process.exitCode = 1;
```

### 5. Arquivo de Configuração {#5-configuration-file}

O Certbot mantém a configuração de renovação de certificados em seu diretório configurado. Mantenha as credenciais de desafio no arquivo de credenciais protegido do provedor e use o agendador instalado do Certbot. O exemplo de configuração do Xec lê estes valores não secretos fornecidos explicitamente:

```bash
export CERT_DOMAIN=example.com
export ACME_EMAIL=admin@example.com
export ACME_WEBROOT=/var/www/acme
xec run scripts/setup-certificate.ts
```

Provisione a rota do desafio HTTP antes da configuração. Um certificado wildcard exige um plugin de desafio DNS configurado separadamente; alterar um campo YAML não o instala nem o autoriza.

### 6. Configuração de Tarefas do Xec {#6-xec-task-configuration}

```yaml
version: '1.0'
tasks:
  ssl:renew:
    description: Renew certificates through Certbot's existing policy
    command: xec run scripts/renew-certificates.ts
  ssl:check:
    description: Emit certificate expiry observations
    command: xec run scripts/check-certificates.ts
```

## Boas Práticas {#best-practices}

### 1. Segurança {#1-security}
- **Proteção de chaves privadas**: Mantenha as chaves privadas com permissões 600
- **Transferência segura**: Use SSH/SCP para distribuição de certificados
- **Validação DNS**: Use para certificados wildcard
- **Cabeçalhos HSTS**: Habilite HTTP Strict Transport Security

### 2. Automação {#2-automation}
- **Verificações regulares**: Agende verificações diárias de certificados
- **Renovação antecipada**: Renove 30 dias antes da expiração
- **Implantação automatizada**: Sincronize certificados entre servidores
- **Recarregamento de serviços**: Recarregue os serviços de forma graciosa após a renovação

### 3. Monitoramento {#3-monitoring}
- **Acompanhamento de expiração**: Monitore os dias restantes até a expiração
- **Alertas multicanal**: E-mail + Slack + PagerDuty
- **Visibilidade em painel**: Painel central de monitoramento
- **Registro de auditoria**: Registre todas as operações de certificado

## Padrões Comuns {#common-patterns}

### Hooks Pré/Pós Renovação {#prepost-renewal-hooks}
```bash
# Prefer a webroot/DNS challenge that does not stop the serving process.
# Run a reviewed deploy hook only after successful renewal.
certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### Atualizações de Certificado em Balanceador de Carga {#load-balancer-certificate-updates}
```typescript
// The application's reviewed certificate deployment script owns atomic file
// replacement, permissions and recovery. Xec verifies before reload.
await $`npm run deploy:haproxy-certificates`;
await $`haproxy -c -f /etc/haproxy/haproxy.cfg`;
await $`systemctl reload haproxy`;
```

## Solução de Problemas {#troubleshooting}

### Problemas Comuns {#common-issues}

1. **Falhas na renovação**: Verifique as regras de firewall para as portas 80/443
2. **Erros de validação DNS**: Verifique a propagação de DNS
3. **Permissão negada**: Certifique-se de que o certbot seja executado como root
4. **Limites de taxa**: O Let's Encrypt possui limites de taxa; use o ambiente de staging para testes

## Tópicos Relacionados {#related-topics}

- [Verificações de Integridade](./health-checks.md) - Monitore endpoints SSL
- [Backup e Restauração](./backup-restore.md) - Faça backup dos certificados
- [GitHub Actions](../integration/github-actions.md) - Implantação de certificados via CI/CD
- [Implantação com Docker](../deployment/docker-deploy.md) - SSL em contêineres
