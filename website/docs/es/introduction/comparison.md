---
title: "Comparación con otras herramientas"
description: "Cómo se compara Xec con herramientas similares y cuándo utilizar cada una"
slug: "/es/docs/introduction/comparison"
locale: "es"
canonicalId: "introduction/comparison"
canonicalSha256: "fc29a1a78b4c55e0"
---

# Comparación con otras herramientas {#comparison-with-other-tools}

Comprender cómo se compara Xec con otras herramientas le ayuda a elegir la solución adecuada para sus necesidades.

## Matriz de comparación rápida {#quick-comparison-matrix}

Elija por responsabilidad en lugar de contar casillas de verificación. Xec proporciona ejecución tipada y orquestación; puede invocar una herramienta existente sin asumir la propiedad del modelo de estado de esa herramienta.

| Responsabilidad | Rol de Xec | Herramienta complementaria |
| --- | --- | --- |
| Scripts y comandos de proyecto | Ejecución en TypeScript, destinos, CLI dinámica e indicaciones de Kit | Shell nativo para comandos locales pequeños |
| Grafo de compilación de paquetes y reutilización de artefactos | Coordinar comprobaciones e invocar el comando de compilación del repositorio | [Turbo](https://turborepo.com/docs/crafting-your-repository/caching) calcula huellas digitales de entradas y restaura salidas de tareas en caché |
| Configuración de hosts | Ejecutar flujos de trabajo operativos tipados y verificación explícita | [Ansible](https://docs.ansible.com/ansible/latest/getting_started/index.html) gestiona el estado deseado mediante inventarios y módulos |
| Aprovisionamiento de infraestructura | Invocar pasos de planificación/aplicación y comprobaciones específicas de la aplicación | [Terraform](https://developer.hashicorp.com/terraform/intro) posee el estado de los recursos y los planes de aprovisionamiento |
| Contenedores y pods | Proporcionar ejecución/resultados consistentes y API de transferencia y reenvío | Docker y Kubernetes siguen siendo propietarios del estado de contenedores y clústeres |
| Ciclo de vida de la aplicación | Ejecutar ganchos (hooks) de despliegue e inspeccionar su resultado | Un supervisor de procesos o plataforma gestiona los servicios de larga duración |

La matriz `Pipeline` de Xec expande parámetros sobre el ejecutor actual. No aprovisiona sistemas operativos ni instala versiones de Node. Su campo `cache` está reservado; utilice la caché de artefactos de la herramienta de compilación. El almacenamiento en caché de resultados de comandos está disponible por separado en Core y requiere una política de invalidación adecuada.

## Comparaciones detalladas {#detailed-comparisons}

## Xec frente a scripts SSH/Shell {#xec-vs-sshshell-scripts}

### Scripts de shell tradicionales {#traditional-shell-scripts}
```bash
# Shell script
ssh user@server1 "cd /app && git pull && npm install"
ssh user@server2 "cd /app && git pull && npm install"
docker exec container1 "python manage.py migrate"
```

### Enfoque con Xec {#xec-approach}
```typescript
// Xec script
import { $, parallel } from '@xec-sh/core';

const servers = ['server1', 'server2'];
await parallel(servers.map(s => $.ssh(s)`
  cd /app
  git pull
  npm install
`));
await $.docker({ container: 'container1' })`python manage.py migrate`;
```

**Cuándo usar scripts de shell:**
- Tareas simples y puntuales
- Sistemas sin Node.js
- Dependencias mínimas requeridas

**Cuándo usar Xec:**
- Flujos de trabajo complejos en múltiples entornos
- Necesidad de manejo de errores y reintentos
- Se desea seguridad de tipos y soporte de IDE
- Se necesita agrupación de conexiones

## Xec frente a Ansible {#xec-vs-ansible}

### Playbook de Ansible {#ansible-playbook}
```yaml
# ansible-playbook.yml
- hosts: webservers
  tasks:
    - name: Update code
      git:
        repo: https://github.com/example/app
        dest: /app
    - name: Install dependencies
      npm:
        path: /app
```

### Equivalente en Xec {#xec-equivalent}
```typescript
// Xec script
import { $, parallel } from '@xec-sh/core';

const webservers = ['deploy@web-1', 'deploy@web-2'];
await parallel(webservers.map(host => $.ssh(host)`
  cd /app
  git pull
  npm install
`));
```

Ansible normalmente controla los hosts administrados desde su nodo de control; no requiere un agente de Ansible instalado permanentemente.

**Cuándo usar Ansible:**
- Gestión de configuración a gran escala
- Operaciones idempotentes requeridas
- Gestión de inventarios complejos
- El equipo prefiere un enfoque declarativo en YAML

**Cuándo usar Xec:**
- Automatización centrada en el desarrollador
- Equipos de TypeScript/JavaScript
- Flujos de trabajo de despliegue más simples
- Ejecución más rápida sin sobrecarga de agentes

## Xec frente a Terraform {#xec-vs-terraform}

### Configuración de Terraform {#terraform-configuration}
```hcl
# main.tf
resource "null_resource" "deploy" {
  provisioner "remote-exec" {
    inline = [
      "cd /app",
      "git pull",
      "docker-compose up -d"
    ]
  }
}
```

### Enfoque con Xec {#xec-approach-1}
```typescript
// Xec script
await $.ssh('server')`
  cd /app
  git pull
  docker-compose up -d
`;
```

**Cuándo usar Terraform:**
- Aprovisionamiento de infraestructura
- Gestión de recursos en la nube
- Estado declarativo de infraestructura
- Despliegues multinube

**Cuándo usar Xec:**
- Despliegue y automatización de aplicaciones
- Flujos de trabajo de ejecución de comandos
- Configuración posterior al aprovisionamiento
- Automatización de tareas imperativa

## Xec frente a la CLI de Docker/Kubernetes {#xec-vs-dockerkubernetes-cli}

### Comandos CLI tradicionales {#traditional-cli-commands}
```bash
# Docker commands
docker exec app-container npm run migrate
docker logs -f app-container

# Kubernetes commands
kubectl exec -it app-pod -- npm run migrate
kubectl logs -f app-pod
```

### Enfoque unificado de Xec {#xec-unified-approach}
```typescript
// Xec - same API for both
await $.docker({ container: 'app-container' })`npm run migrate`;
await $.k8s('app-pod')`npm run migrate`;

// Fetch logs from both
const dockerLogs = await $.docker().container('app-container').logs();
const k8sLogs = await $.k8s().pod('app-pod').logs();
```

**Cuándo usar las CLI nativas:**
- Comandos simples y puntuales
- Sesiones de depuración interactivas
- Gestión directa del clúster

**Cuándo usar Xec:**
- Operaciones sobre múltiples contenedores o pods
- Flujos de trabajo automatizados
- Consistencia entre entornos
- Procesamiento programático de registros

## Xec frente a zx/shelljs {#xec-vs-zxshelljs}

### Script con zx {#zx-script}

<!-- doc-check: skip — comparison uses zx, which is not an Xec workspace dependency -->
```javascript
// zx script
import 'zx/globals';

await $`npm install`;
await $`npm run build`;
// No built-in remote execution
```

### Script con Xec {#xec-script}
```typescript
// Xec script
import { $ } from '@xec-sh/core';

await $`npm install`;
await $`npm run build`;
// Plus remote execution
await $.ssh('server')`npm run deploy`;
await $.docker({ container: 'container' })`npm run migrate`;
```

**Cuándo usar zx/shelljs:**
- Automatización únicamente local
- Scripting de shell sencillo en JS
- Configuración mínima requerida

**Cuándo usar Xec:**
- Ejecución necesaria en múltiples entornos
- Integración requerida con SSH/Docker/K8s
- Agrupación de conexiones y funciones avanzadas
- Flujos de trabajo de despliegue empresariales

## Xec frente a Fabric (Python) {#xec-vs-fabric-python}

### Script con Fabric {#fabric-script}
```python
# fabfile.py
from fabric import Connection

def deploy(c):
    c.run('cd /app && git pull')
    c.run('npm install')
    c.run('pm2 restart app')

# Run with: fab -H server1,server2 deploy
```

### Script con Xec {#xec-script-1}
```typescript
// deploy.ts
import { $, parallel } from '@xec-sh/core';

async function deploy(servers: string[]) {
  await parallel(servers.map(host => $.ssh(host)`
    cd /app
    git pull
    npm install
    pm2 restart app
  `));
}

// Run with: xec deploy.ts
```

**Cuándo usar Fabric:**
- Equipos basados en Python
- Infraestructura existente con Fabric
- Automatización específica de Python

**Cuándo usar Xec:**
- Equipos de JavaScript/TypeScript
- Patrones modernos con async/await
- Requisitos de seguridad de tipos
- Ejecución entre múltiples entornos

## Xec frente a GitHub Actions / CI/CD {#xec-vs-github-actions--cicd}

### GitHub Actions {#github-actions}

Deje que el flujo de trabajo seleccione el evento, el runner, los permisos y la matriz. Un trabajo específico del proveedor, como subir un artefacto, puede permanecer íntegramente en el flujo de trabajo. Si varios trabajos repiten la misma secuencia de pruebas, mueva esa secuencia a una [tarea de proyecto](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline).

### Xec en CI/CD {#xec-in-cicd}

Después de la [instalación con bloqueo de versiones](../recipes/integration/github-actions.md#complete-cicd-workflow),
ejecute las mismas comprobaciones que los desarrolladores usan localmente.

```yaml
- name: Check the project
  run: pnpm exec xec run ci
```

Utilice un [comando de proyecto](../guides/automation/workflow-design.md) cuando el operador deba elegir una entrada o inspeccionar un informe estructurado. Mantenga las aprobaciones y la vinculación de credenciales de producción en un trabajo protegido.

## Xec frente a Make {#xec-vs-make}

### Makefile {#makefile}
```makefile
deploy:
	ssh server1 'cd /app && git pull && npm install'
	ssh server2 'cd /app && git pull && npm install'
	docker exec container 'npm run migrate'
```

### Tarea de Xec {#xec-task}
```yaml
# .xec/config.yaml
tasks:
  deploy:
    targets: [server1, server2]
    steps:
      - command: cd /app && git pull && npm install
      - target: container
        command: npm run migrate
```

**Cuándo usar Make:**
- Proyectos en C/C++
- Orquestación simple de comandos
- Entornos exclusivamente POSIX

**Cuándo usar Xec:**
- Proyectos en JavaScript/TypeScript
- Tareas complejas en múltiples entornos
- Necesidad de lógica de programación
- Ejecución asíncrona moderna

## Matriz de decisión {#decision-matrix}

### Elija Xec cuando necesite: {#choose-xec-when-you-need}

✅ **Ejecución en múltiples entornos**: local, SSH, Docker y Kubernetes
✅ **TypeScript/JavaScript**: soporte nativo del lenguaje
✅ **Seguridad de tipos**: IntelliSense completo y comprobación de tipos
✅ **Agrupación de conexiones**: reutilización eficiente de conexiones SSH
✅ **Patrones asíncronos modernos**: promesas, async/await y transmisión en flujo
✅ **API unificada**: el mismo código para todos los entornos
✅ **Experiencia de desarrollo**: excelente soporte de IDE y depuración

### Considere alternativas cuando: {#consider-alternatives-when}

❌ **Aprovisionamiento de infraestructura**: utilice Terraform o Pulumi
❌ **Gestión de configuración**: utilice Ansible, Puppet o Chef
❌ **Ecosistema Python**: utilice Fabric o Invoke
❌ **Scripts locales sencillos**: utilice scripts de shell o zx
❌ **Solo Kubernetes**: utilice Helm o Kustomize
❌ **Solo CI/CD**: utilice las funciones nativas de CI/CD

## Rutas de migración {#migration-paths}

### De scripts de shell a Xec {#from-shell-scripts-to-xec}
```bash
# Before: shell script
ssh user@server "deploy.sh"

# After: Xec
await $.ssh('server')`deploy.sh`;
```

### De Ansible a Xec {#from-ansible-to-xec}
```yaml
# Before: Ansible
- command: deploy.sh
  delegate_to: "{{ item }}"
  with_items: "{{ servers }}"
```
```typescript
// After: Xec
import { $, parallel } from '@xec-sh/core';

const servers = ['deploy@web-1', 'deploy@web-2'];
await parallel(servers.map(host => $.ssh(host)`deploy.sh`));
```

### De zx a Xec {#from-zx-to-xec}
```javascript
// Before: zx (local only)
await $`deploy.sh`;

// After: Xec (anywhere) — target local, SSH, Docker or Kubernetes with the
// same chain, e.g. an SSH host:
await $.ssh('deploy@web-1')`deploy.sh`;
```

## Comparación de rendimiento {#performance-comparison}

Mida las herramientas con el mismo comando, destino, política de reutilización de conexiones y volumen de salida. Este proyecto no publica aquí una comparativa reproducible de memoria o latencia entre herramientas. La agrupación de conexiones puede reducir el coste repetido de establecimiento de SSH; no hace más rápidos los comandos arbitrarios, y las herramientas de despliegue tienen semánticas diferentes.

## Resumen {#summary}

Xec cubre un nicho único en el ecosistema de herramientas de automatización:

- **Para desarrolladores**: sintaxis natural de TypeScript/JavaScript
- **Para DevOps**: ejecución unificada en múltiples entornos
- **Para equipos**: seguridad de tipos y facilidad de mantenimiento
- **Para escalar**: agrupación de conexiones y paralelismo

Elija Xec cuando necesite un enfoque moderno y con seguridad de tipos para la ejecución de comandos en múltiples entornos, con la flexibilidad de la programación imperativa y la comodidad de la configuración declarativa.

## Documentación relacionada {#related-documentation}

- [Cuándo usar Xec](./when-to-use.md): casos de uso detallados
- [Guías de migración](../migration/from-shell-scripts.md): migración desde otras herramientas
- [Inicio rápido](./quick-start.md): primeros pasos con Xec
- [Ejemplos](../recipes/index.md): ejemplos del mundo real
