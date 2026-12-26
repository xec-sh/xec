---
title: "Ricettario di Xec"
description: "Ricette pratiche ed esempi reali per i casi d'uso comuni di Xec"
slug: "/it/docs/recipes"
locale: "it"
canonicalId: "recipes/index"
canonicalSha256: "e3304012b7dd5207"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/pipeline/index.ts
---

# Ricettario di Xec {#xec-recipes-cookbook}

Benvenuto nel Ricettario di Xec — una raccolta di ricette adattabili per le attività di automazione comuni che sfruttano il sistema universale di esecuzione dei comandi di Xec.

## 📚 Categorie di ricette {#-recipe-categories}

### 🚀 [Deployment](deployment/node-app-deploy.md) {#-deployment}
Strategie di deployment e verifiche di accettazione esplicite

- **[Deployment di applicazioni Node.js](deployment/node-app-deploy.md)** - Esegui il deployment di applicazioni Node.js con una transizione verificata
- **[Deployment di siti statici](deployment/static-site-deploy.md)** - Esegui il deployment su CDN, S3, Nginx e altro
- **[Deployment di container Docker](deployment/docker-deploy.md)** - Orchestrazione e gestione dei container
- **[Deployment su Kubernetes](deployment/k8s-deploy.md)** - Esegui il deployment su cluster Kubernetes con Helm

### 🔧 [Manutenzione](maintenance/backup-restore.md) {#-maintenance}
Manutenzione di sistema ed eccellenza operativa

- **[Aggregazione dei log](maintenance/log-aggregation.md)** - Ispeziona le sorgenti e verifica la consegna centralizzata
- **[Backup e ripristino](maintenance/backup-restore.md)** - Strategie complete di backup
- **[Verifiche di integrità](maintenance/health-checks.md)** - Monitoraggio dei servizi e avvisi
- **[Rinnovo dei certificati](maintenance/certificate-renewal.md)** - Gestione dei certificati SSL/TLS

### 💻 [Sviluppo](development/database-setup.md) {#-development}
Flussi di lavoro di sviluppo e configurazione dell'ambiente

- **[Configurazione del database](development/database-setup.md)** - Configurazione del database locale
- **[Mocking delle API](development/api-mocking.md)** - Server di mock per lo sviluppo
- **[Generazione di dati di test](development/test-data.md)** - Genera fixture di test deterministiche
- **[Flussi di lavoro con Hot Reload](development/hot-reload.md)** - Sviluppo dal vivo con hot reload

### 🔌 [Integrazione](integration/github-actions.md) {#-integration}
Integrazioni con servizi e strumenti di terze parti

- **[GitHub Actions](integration/github-actions.md)** - CI/CD con GitHub Actions
- **[GitLab CI](integration/gitlab-ci.md)** - Pipeline CI/CD di GitLab
- **[Jenkins](integration/jenkins.md)** - Automazione con Jenkins
- **[Servizi AWS](integration/aws-integration.md)** - Integrazione con i servizi AWS

## 🎯 Come usare questo ricettario {#-how-to-use-this-cookbook}

### Struttura di una ricetta {#recipe-structure}

Ogni ricetta segue una struttura coerente:

1. **Problema** - La sfida affrontata
2. **Soluzione** - Come Xec la risolve
3. **Esempio rapido** - Esempio minimo funzionante
4. **Ricetta completa** - Implementazione completa con tutti i dettagli
5. **Esempi d'uso** - Pattern di utilizzo comuni
6. **Best practice** - Approcci raccomandati
7. **Risoluzione dei problemi** - Problemi comuni e soluzioni
8. **Argomenti correlati** - Collegamenti alle ricette correlate

### Verifica del codice {#code-verification}

Gli esempi JavaScript e TypeScript sono verificati rispetto ai tipi pubblici di Xec. I comandi che utilizzano servizi remoti, database o provider cloud richiedono inoltre gli strumenti indicati, le credenziali e gli script di proprietà dell'applicazione. Il controllo dei tipi non costituisce una garanzia di deployment o ripristino in produzione: esegui le verifiche di accettazione di ciascuna ricetta nell'ambiente previsto.

### Per iniziare {#getting-started}

1. **Scegli una ricetta** adatta al tuo caso d'uso
2. **Copia la configurazione** nel tuo `.xec/config.yaml`
3. **Adatta gli script** alle tue esigenze specifiche
4. **Esegui i comandi** come mostrato negli esempi d'uso

## 🔍 Trovare la ricetta giusta {#-finding-the-right-recipe}

### Per caso d'uso {#by-use-case}

**Deployment di applicazioni:**
- Applicazioni web → [Deployment Node.js](deployment/node-app-deploy.md)
- Siti web statici → [Deployment di siti statici](deployment/static-site-deploy.md)
- App containerizzate → [Deployment Docker](deployment/docker-deploy.md)
- Microservizi → [Deployment Kubernetes](deployment/k8s-deploy.md)

**Gestione dell'infrastruttura:**
- Gestione dei log → [Aggregazione dei log](maintenance/log-aggregation.md)
- Protezione dei dati → [Backup e ripristino](maintenance/backup-restore.md)
- Monitoraggio → [Verifiche di integrità](maintenance/health-checks.md)
- Certificati SSL → [Rinnovo dei certificati](maintenance/certificate-renewal.md)

**Flussi di lavoro di sviluppo:**
- Sviluppo locale → [Hot Reload](development/hot-reload.md)
- Configurazione del database → [Configurazione del database](development/database-setup.md)
- Sviluppo API → [Mocking delle API](development/api-mocking.md)
- Test → [Generazione di dati di test](development/test-data.md)

**Automazione CI/CD:**
- GitHub → [GitHub Actions](integration/github-actions.md)
- GitLab → [GitLab CI](integration/gitlab-ci.md)
- Jenkins → [Integrazione Jenkins](integration/jenkins.md)
- AWS → [Integrazione AWS](integration/aws-integration.md)

### Per tecnologia {#by-technology}

**Tecnologie di containerizzazione:**
- Docker → [Deployment Docker](deployment/docker-deploy.md)
- Kubernetes → [Deployment Kubernetes](deployment/k8s-deploy.md)
- Docker Compose → Vedi le ricette di Deployment Docker

**Piattaforme cloud:**
- AWS → [Integrazione AWS](integration/aws-integration.md), [Deployment di siti statici](deployment/static-site-deploy.md)
- Google Cloud → Vedi le ricette Kubernetes e Docker
- Azure → Adattabile dai pattern AWS

**Database:**
- PostgreSQL → [Backup e ripristino](maintenance/backup-restore.md)
- MySQL → [Configurazione del database](development/database-setup.md)
- MongoDB → [Configurazione del database](development/database-setup.md)
- Redis → [Configurazione del database](development/database-setup.md)

## 💡 Pattern comuni {#-common-patterns}

### Esecuzione parallela {#parallel-execution}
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

### Gestione degli errori {#error-handling}
```typescript
const result = await $`node --version`.nothrow();
if (!result.ok) throw new Error(`Runtime probe failed: ${result.cause}`);
console.log(result.stdout.trim());
```

### Tracciamento dell'avanzamento {#progress-tracking}
```typescript
import { Pipeline } from '@xec-sh/ops';
const result = await Pipeline.create('validate')
  .step('runtime', { run: 'node --version' })
  .step('package-manager', { run: 'npm --version', dependsOn: ['runtime'] })
  .run({}, { onEvent: event => { console.log(event); } });
if (result.status !== 'success') throw new Error(`Validation ${result.status}`);
```

### Riutilizzo delle connessioni {#connection-reuse}
```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'observer' });
await server`hostname`;
await server`uptime`;
```

## 📝 Contribuire alle ricette {#-contributing-recipes}

I contributi sono benvenuti! Per aggiungere una nuova ricetta:

1. **Segui la struttura** - Usa le ricette esistenti come modello
2. **Testa il tuo codice** - Assicurati che tutti gli esempi funzionino
3. **Documenta in modo completo** - Includi tutti i dettagli necessari
4. **Fai riferimento alle implementazioni** - Collega i file sorgente effettivi di Xec
5. **Invia una PR** - Includi una descrizione del caso d'uso

## 🔗 Collegamenti rapidi {#-quick-links}

- [Documentazione Core di Xec](../core/execution-engine/overview.md)
- [Riferimento dei comandi](../commands/overview.md)
- [Guida alla configurazione](../configuration/overview.md)
- [Concetti fondamentali](../introduction/core-concepts.md)

## 📊 Statistiche del ricettario {#-recipe-statistics}

Il ricettario raggruppa le ricette in deployment, manutenzione, sviluppo e integrazione. Gli esempi utilizzano le API condivise di esecuzione, configurazione e ciclo di vita di Xec; gli schemi specifici dell'applicazione e le policy dei servizi rimangono input espliciti.

## 🚦 Maturità delle ricette {#-recipe-maturity}

Scegli i criteri di accettazione per il target effettivo: un'uscita riuscita del processo, un container sano, un endpoint HTTP raggiungibile e dati applicativi validati sono garanzie distinte. Adatta e testa la ricetta selezionata prima di abilitare modifiche automatizzate in produzione. Preserva un percorso di ripristino adeguato ai dati e al servizio modificati.

## 🎓 Percorso di apprendimento {#-learning-path}

### Principiante {#beginner}
1. Inizia con [Hot Reload](development/hot-reload.md) per lo sviluppo locale
2. Impara il [Deployment di siti statici](deployment/static-site-deploy.md)
3. Esplora l'integrazione con [GitHub Actions](integration/github-actions.md)

### Intermedio {#intermediate}
1. Padroneggia il [Deployment Node.js](deployment/node-app-deploy.md)
2. Implementa l'[Aggregazione dei log](maintenance/log-aggregation.md)
3. Configura [Backup e ripristino](maintenance/backup-restore.md)

### Avanzato {#advanced}
1. Esegui il deployment con [Docker](deployment/docker-deploy.md)
2. Orchestra con [Kubernetes](deployment/k8s-deploy.md)
3. Costruisci pipeline CI/CD complete

## 🆘 Ottenere supporto {#-getting-help}

- **Documentazione**: Consulta la documentazione dettagliata per ciascuna ricetta
- **Esempi**: Esamina gli esempi completi in ciascuna ricetta
- **Risoluzione dei problemi**: Ogni ricetta include una sezione dedicata alla risoluzione dei problemi
- **Supporto**: Apri una issue per problemi specifici di una ricetta

---

*Questo ricettario viene aggiornato continuamente con nuove ricette e miglioramenti. Tutte le ricette sono testate rispetto all'implementazione attuale di Xec e seguono il requisito di precisione chirurgica per l'accuratezza della documentazione.*
