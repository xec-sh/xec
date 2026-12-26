---
title: "Gestión de certificados SSL"
description: "Automatice la renovación y el despliegue de certificados SSL entre entornos"
slug: "/es/docs/recipes/maintenance/certificate-renewal"
locale: "es"
canonicalId: "recipes/maintenance/certificate-renewal"
canonicalSha256: "5c52e81ed1131a02"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Gestión de certificados SSL {#ssl-certificate-management}

## Problema {#problem}

Gestionar certificados SSL/TLS entre múltiples servidores y entornos requiere hacer seguimiento de las fechas de vencimiento, coordinar renovaciones, desplegar los certificados actualizados y recargar los servicios sin tiempo de inactividad.

## Solución {#solution}

Xec automatiza todo el ciclo de vida de los certificados utilizando Let's Encrypt para renovaciones automatizadas, con soporte para certificados comodín, configuraciones multidominio y distintos servidores web.

## Ejemplo rápido {#quick-example}

```typescript
// Certbot owns renewal and locking; the hook runs only after a successful renewal.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
```

## Sistema completo de gestión de certificados {#complete-certificate-management-system}

### 1. Configuración automatizada de Let's Encrypt {#1-automated-lets-encrypt-setup}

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

### 2. Flujo de trabajo de renovación automatizada {#2-automated-renewal-workflow}

```typescript
// scripts/renew-certificates.ts — invoke from the host's existing scheduler.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
// A failure propagates to the scheduler. Do not catch it and report success.
// There is no second in-process cron daemon or competing renewal policy.
```

### 3. Gestión de certificados multidominio {#3-multi-domain-certificate-management}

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

### 4. Panel de monitorización de certificados {#4-certificate-monitoring-dashboard}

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

### 5. Archivo de configuración {#5-configuration-file}

Certbot gestiona la configuración de renovación de certificados bajo su directorio configurado. Mantenga las credenciales de desafío en el archivo de credenciales protegido del proveedor y utilice el programador de Certbot instalado. El ejemplo de configuración de Xec lee estos valores no secretos suministrados explícitamente:

```bash
export CERT_DOMAIN=example.com
export ACME_EMAIL=admin@example.com
export ACME_WEBROOT=/var/www/acme
xec run scripts/setup-certificate.ts
```

Aprovisione la ruta de desafío HTTP antes de la configuración. Un certificado comodín requiere un plugin de desafío DNS configurado por separado; cambiar un campo YAML no lo instala ni lo autoriza.

### 6. Configuración de tareas de Xec {#6-xec-task-configuration}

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

## Mejores prácticas {#best-practices}

### 1. Seguridad {#1-security}
- **Protección de claves privadas**: Mantenga las claves privadas con permisos 600
- **Transferencia segura**: Use SSH/SCP para distribuir certificados
- **Validación DNS**: Úsela para certificados comodín
- **Cabeceras HSTS**: Active HTTP Strict Transport Security

### 2. Automatización {#2-automation}
- **Comprobaciones periódicas**: Programe comprobaciones diarias de certificados
- **Renovación anticipada**: Renueve 30 días antes del vencimiento
- **Despliegue automatizado**: Sincronice los certificados entre servidores
- **Recarga de servicios**: Recargue los servicios sin interrupciones tras la renovación

### 3. Monitorización {#3-monitoring}
- **Seguimiento de vencimiento**: Monitorice los días restantes hasta el vencimiento
- **Alertas multicanal**: Correo electrónico + Slack + PagerDuty
- **Visibilidad en panel**: Panel centralizado de monitorización
- **Registro de auditoría**: Registre todas las operaciones sobre certificados

## Patrones comunes {#common-patterns}

### Hooks previos y posteriores a la renovación {#prepost-renewal-hooks}
```bash
# Prefer a webroot/DNS challenge that does not stop the serving process.
# Run a reviewed deploy hook only after successful renewal.
certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### Actualizaciones de certificados en balanceadores de carga {#load-balancer-certificate-updates}
```typescript
// The application's reviewed certificate deployment script owns atomic file
// replacement, permissions and recovery. Xec verifies before reload.
await $`npm run deploy:haproxy-certificates`;
await $`haproxy -c -f /etc/haproxy/haproxy.cfg`;
await $`systemctl reload haproxy`;
```

## Resolución de problemas {#troubleshooting}

### Problemas comunes {#common-issues}

1. **Fallos de renovación**: Compruebe las reglas del cortafuegos para los puertos 80/443
2. **Errores de validación DNS**: Verifique la propagación DNS
3. **Permiso denegado**: Asegúrese de que certbot se ejecute como root
4. **Límites de tasa**: Let's Encrypt aplica límites de tasa; use staging para pruebas

## Temas relacionados {#related-topics}

- [Comprobaciones de estado](./health-checks.md) - Monitorizar extremos SSL
- [Copia de seguridad y restauración](./backup-restore.md) - Hacer copias de seguridad de certificados
- [GitHub Actions](../integration/github-actions.md) - Despliegue de certificados mediante CI/CD
- [Despliegue con Docker](../deployment/docker-deploy.md) - SSL en contenedores
