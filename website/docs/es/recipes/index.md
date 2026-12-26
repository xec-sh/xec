---
title: "Recetario de Xec"
description: "Recetas prácticas y ejemplos reales para casos de uso comunes de Xec"
slug: "/es/docs/recipes"
locale: "es"
canonicalId: "recipes/index"
canonicalSha256: "e3304012b7dd5207"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/pipeline/index.ts
---

# Recetario de Xec {#xec-recipes-cookbook}

Bienvenido al Recetario de Xec: una colección de recetas adaptables para tareas comunes de automatización utilizando el sistema universal de ejecución de comandos de Xec.

## 📚 Categorías de recetas {#-recipe-categories}

### 🚀 [Despliegue](deployment/node-app-deploy.md) {#-deployment}
Estrategias de despliegue y comprobaciones explícitas de aceptación

- **[Despliegue de aplicaciones Node.js](deployment/node-app-deploy.md)** - Despliega aplicaciones Node.js con una transición revisada
- **[Despliegue de sitios estáticos](deployment/static-site-deploy.md)** - Despliega en CDNs, S3, Nginx y más
- **[Despliegue de contenedores Docker](deployment/docker-deploy.md)** - Orquestación y gestión de contenedores
- **[Despliegue en Kubernetes](deployment/k8s-deploy.md)** - Despliega en clústeres de Kubernetes con Helm

### 🔧 [Mantenimiento](maintenance/backup-restore.md) {#-maintenance}
Mantenimiento del sistema y excelencia operativa

- **[Agregación de registros](maintenance/log-aggregation.md)** - Inspecciona fuentes y verifica la entrega centralizada
- **[Copias de seguridad y restauración](maintenance/backup-restore.md)** - Estrategias integrales de copias de seguridad
- **[Comprobaciones de estado](maintenance/health-checks.md)** - Monitoreo de servicios y alertas
- **[Renovación de certificados](maintenance/certificate-renewal.md)** - Gestión de certificados SSL/TLS

### 💻 [Desarrollo](development/database-setup.md) {#-development}
Flujos de trabajo de desarrollo y configuración de entornos

- **[Configuración de bases de datos](development/database-setup.md)** - Configuración de bases de datos locales
- **[Simulación de APIs](development/api-mocking.md)** - Servidores simulados (mock) para desarrollo
- **[Generación de datos de prueba](development/test-data.md)** - Genera fixtures de prueba deterministas
- **[Flujos de trabajo con recarga en caliente](development/hot-reload.md)** - Desarrollo en vivo con recarga en caliente

### 🔌 [Integración](integration/github-actions.md) {#-integration}
Integraciones con servicios y herramientas de terceros

- **[GitHub Actions](integration/github-actions.md)** - CI/CD con GitHub Actions
- **[GitLab CI](integration/gitlab-ci.md)** - Canalizaciones de CI/CD en GitLab
- **[Jenkins](integration/jenkins.md)** - Automatización con Jenkins
- **[Servicios de AWS](integration/aws-integration.md)** - Integración con servicios de AWS

## 🎯 Cómo usar este recetario {#-how-to-use-this-cookbook}

### Estructura de las recetas {#recipe-structure}

Cada receta sigue una estructura coherente:

1. **Problema** - El desafío que se aborda
2. **Solución** - Cómo lo resuelve Xec
3. **Ejemplo rápido** - Ejemplo mínimo funcional
4. **Receta completa** - Implementación completa con todos los detalles
5. **Ejemplos de uso** - Patrones de uso habituales
6. **Mejores prácticas** - Enfoques recomendados
7. **Solución de problemas** - Problemas comunes y soluciones
8. **Temas relacionados** - Enlaces a recetas relacionadas

### Verificación de código {#code-verification}

Los ejemplos en JavaScript y TypeScript se comprueban frente a los tipos públicos de Xec. Los comandos que utilizan servicios remotos, bases de datos o proveedores en la nube también requieren las herramientas nombradas, credenciales y scripts propios de la aplicación. La comprobación de tipos no establece una garantía de despliegue o restauración en producción: ejecuta las comprobaciones de aceptación de cada receta en el entorno previsto.

### Primeros pasos {#getting-started}

1. **Elige una receta** que se ajuste a tu caso de uso
2. **Copia la configuración** a tu `.xec/config.yaml`
3. **Adapta los scripts** a tus necesidades específicas
4. **Ejecuta los comandos** como se muestra en los ejemplos de uso

## 🔍 Cómo encontrar la receta adecuada {#-finding-the-right-recipe}

### Por caso de uso {#by-use-case}

**Despliegue de aplicaciones:**
- Aplicaciones web → [Despliegue en Node.js](deployment/node-app-deploy.md)
- Sitios web estáticos → [Despliegue de sitios estáticos](deployment/static-site-deploy.md)
- Aplicaciones en contenedores → [Despliegue en Docker](deployment/docker-deploy.md)
- Microservicios → [Despliegue en Kubernetes](deployment/k8s-deploy.md)

**Gestión de infraestructura:**
- Gestión de registros → [Agregación de registros](maintenance/log-aggregation.md)
- Protección de datos → [Copias de seguridad y restauración](maintenance/backup-restore.md)
- Monitoreo → [Comprobaciones de estado](maintenance/health-checks.md)
- Certificados SSL → [Renovación de certificados](maintenance/certificate-renewal.md)

**Flujos de trabajo de desarrollo:**
- Desarrollo local → [Recarga en caliente](development/hot-reload.md)
- Configuración de bases de datos → [Configuración de bases de datos](development/database-setup.md)
- Desarrollo de APIs → [Simulación de APIs](development/api-mocking.md)
- Pruebas → [Generación de datos de prueba](development/test-data.md)

**Automatización de CI/CD:**
- GitHub → [GitHub Actions](integration/github-actions.md)
- GitLab → [GitLab CI](integration/gitlab-ci.md)
- Jenkins → [Integración con Jenkins](integration/jenkins.md)
- AWS → [Integración con AWS](integration/aws-integration.md)

### Por tecnología {#by-technology}

**Tecnologías de contenedores:**
- Docker → [Despliegue en Docker](deployment/docker-deploy.md)
- Kubernetes → [Despliegue en Kubernetes](deployment/k8s-deploy.md)
- Docker Compose → Consulta las recetas de despliegue en Docker

**Plataformas en la nube:**
- AWS → [Integración con AWS](integration/aws-integration.md), [Despliegue de sitios estáticos](deployment/static-site-deploy.md)
- Google Cloud → Consulta las recetas de Kubernetes y Docker
- Azure → Adaptable desde los patrones de AWS

**Bases de datos:**
- PostgreSQL → [Copias de seguridad y restauración](maintenance/backup-restore.md)
- MySQL → [Configuración de bases de datos](development/database-setup.md)
- MongoDB → [Configuración de bases de datos](development/database-setup.md)
- Redis → [Configuración de bases de datos](development/database-setup.md)

## 💡 Patrones comunes {#-common-patterns}

### Ejecución paralela {#parallel-execution}
```typescript
const hosts = ['web-1.example.com', 'web-2.example.com'];
const results = await $.parallel.map(hosts,
  host => $.ssh({ host, username: 'observer' })`hostname`,
  { maxConcurrency: 2 });
for (const result of results.results) {
  if (result instanceof Error) throw result;
  console.log(result.stdout.trim());
}
```

### Manejo de errores {#error-handling}
```typescript
const result = await $`node --version`.nothrow();
if (!result.ok) throw new Error(`Runtime probe failed: ${result.cause}`);
console.log(result.stdout.trim());
```

### Seguimiento del progreso {#progress-tracking}
```typescript
import { Pipeline } from '@xec-sh/ops';
const result = await Pipeline.create('validate')
  .step('runtime', { run: 'node --version' })
  .step('package-manager', { run: 'npm --version', dependsOn: ['runtime'] })
  .run({}, { onEvent: event => { console.log(event); } });
if (result.status !== 'success') throw new Error(`Validation ${result.status}`);
```

### Reutilización de conexiones {#connection-reuse}
```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'observer' });
await server`hostname`;
await server`uptime`;
```

## 📝 Contribuir con recetas {#-contributing-recipes}

¡Damos la bienvenida a las contribuciones! Para añadir una nueva receta:

1. **Sigue la estructura** - Usa recetas existentes como plantillas
2. **Prueba tu código** - Asegúrate de que todos los ejemplos funcionen
3. **Documenta a fondo** - Incluye todos los detalles necesarios
4. **Referencia implementaciones** - Enlaza a los archivos fuente reales de Xec
5. **Envía un PR** - Incluye una descripción del caso de uso

## 🔗 Enlaces rápidos {#-quick-links}

- [Documentación de Xec Core](../core/execution-engine/overview.md)
- [Referencia de comandos](../commands/overview.md)
- [Guía de configuración](../configuration/overview.md)
- [Conceptos fundamentales](../introduction/core-concepts.md)

## 📊 Estadísticas de recetas {#-recipe-statistics}

El recetario agrupa las recetas en despliegue, mantenimiento, desarrollo e integración. Los ejemplos utilizan las APIs compartidas de ejecución, configuración y ciclo de vida de Xec; los esquemas específicos de aplicación y las políticas de servicio permanecen como entradas explícitas.

## 🚦 Madurez de las recetas {#-recipe-maturity}

Elige criterios de aceptación para el destino real: una salida exitosa del proceso, un contenedor saludable, un endpoint HTTP accesible y datos de aplicación validados son garantías independientes. Adapta y prueba la receta seleccionada antes de habilitar cambios automatizados en producción. Conserva una ruta de recuperación apropiada para los datos y el servicio que se modifican.

## 🎓 Ruta de aprendizaje {#-learning-path}

### Principiante {#beginner}
1. Comienza con [Recarga en caliente](development/hot-reload.md) para el desarrollo local
2. Aprende el [Despliegue de sitios estáticos](deployment/static-site-deploy.md)
3. Explora la integración con [GitHub Actions](integration/github-actions.md)

### Intermedio {#intermediate}
1. Domina el [Despliegue en Node.js](deployment/node-app-deploy.md)
2. Implementa la [Agregación de registros](maintenance/log-aggregation.md)
3. Configura [Copias de seguridad y restauración](maintenance/backup-restore.md)

### Avanzado {#advanced}
1. Despliega con [Docker](deployment/docker-deploy.md)
2. Orquesta con [Kubernetes](deployment/k8s-deploy.md)
3. Construye canalizaciones completas de CI/CD

## 🆘 Cómo obtener ayuda {#-getting-help}

- **Documentación**: Consulta la documentación detallada de cada receta
- **Ejemplos**: Revisa los ejemplos completos en cada receta
- **Solución de problemas**: Cada receta incluye una sección de solución de problemas
- **Soporte**: Abre un issue para problemas específicos de una receta

---

*Este recetario se actualiza continuamente con nuevas recetas y mejoras. Todas las recetas se prueban frente a la implementación actual de Xec y siguen el requisito de precisión quirúrgica en la documentación.*
