---
title: "Xec-Rezeptbuch"
description: "Praxisnahe Rezepte und reale Beispiele für gängige Xec-Anwendungsfälle"
slug: "/de/docs/recipes"
locale: "de"
canonicalId: "recipes/index"
canonicalSha256: "e3304012b7dd5207"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/pipeline/index.ts
---

# Xec-Rezeptbuch {#xec-recipes-cookbook}

Willkommen im Xec-Rezeptbuch – einer Sammlung anpassbarer Rezepte für gängige Automatisierungsaufgaben mit dem universellen Befehlsausführungssystem von Xec.

## 📚 Rezeptkategorien {#-recipe-categories}

### 🚀 [Deployment](deployment/node-app-deploy.md) {#-deployment}
Deployment-Strategien und explizite Abnahmeprüfungen

- **[Node.js-Anwendungs-Deployment](deployment/node-app-deploy.md)** – Node.js-Anwendungen mit überprüftem Übergang deployen
- **[Deployment statischer Websites](deployment/static-site-deploy.md)** – Auf CDNs, S3, Nginx und mehr deployen
- **[Docker-Container-Deployment](deployment/docker-deploy.md)** – Container-Orchestrierung und -Verwaltung
- **[Kubernetes-Deployment](deployment/k8s-deploy.md)** – Mit Helm in Kubernetes-Cluster deployen

### 🔧 [Wartung](maintenance/backup-restore.md) {#-maintenance}
Systemwartung und betriebliche Exzellenz

- **[Log-Aggregation](maintenance/log-aggregation.md)** – Quellen prüfen und zentrale Auslieferung verifizieren
- **[Backup und Wiederherstellung](maintenance/backup-restore.md)** – Umfassende Backup-Strategien
- **[Integritätsprüfungen (Health Checks)](maintenance/health-checks.md)** – Dienstüberwachung und Alarmierung
- **[Zertifikatserneuerung](maintenance/certificate-renewal.md)** – Verwaltung von SSL/TLS-Zertifikaten

### 💻 [Entwicklung](development/database-setup.md) {#-development}
Entwicklungs-Workflows und Einrichtung von Umgebungen

- **[Datenbankeinrichtung](development/database-setup.md)** – Lokale Datenbankkonfiguration
- **[API-Mocking](development/api-mocking.md)** – Mock-Server für die Entwicklung
- **[Testdatengenerierung](development/test-data.md)** – Deterministische Test-Fixtures generieren
- **[Hot-Reload-Workflows](development/hot-reload.md)** – Live-Entwicklung mit Hot Reload

### 🔌 [Integration](integration/github-actions.md) {#-integration}
Integrationen von Drittanbieterdiensten und Werkzeugen

- **[GitHub Actions](integration/github-actions.md)** – CI/CD mit GitHub Actions
- **[GitLab CI](integration/gitlab-ci.md)** – GitLab CI/CD-Pipelines
- **[Jenkins](integration/jenkins.md)** – Jenkins-Automatisierung
- **[AWS-Dienste](integration/aws-integration.md)** – Integration von AWS-Diensten

## 🎯 Verwendung dieses Rezeptbuchs {#-how-to-use-this-cookbook}

### Rezeptstruktur {#recipe-structure}

Jedes Rezept folgt einer einheitlichen Struktur:

1. **Problem** – Die zu bewältigende Herausforderung
2. **Lösung** – Wie Xec das Problem löst
3. **Schnellbeispiel** – Minimal funktionsfähiges Beispiel
4. **Vollständiges Rezept** – Vollständige Implementierung mit allen Details
5. **Anwendungsbeispiele** – Gängige Nutzungsmuster
6. **Best Practices** – Empfohlene Ansätze
7. **Fehlerbehebung** – Häufige Probleme und Lösungen
8. **Verwandte Themen** – Links zu verwandten Rezepten

### Code-Überprüfung {#code-verification}

JavaScript- und TypeScript-Beispiele sind gegen die öffentlichen Typen von Xec geprüft. Befehle, die Remote-Dienste, Datenbanken oder Cloud-Anbieter nutzen, erfordern zudem die genannten Werkzeuge, Zugangsdaten und anwendungseigenen Skripte. Eine Typprüfung stellt keine Produktions-Deployment- oder Wiederherstellungsgarantie dar: Führen Sie die Abnahmeprüfungen jedes Rezepts in der vorgesehenen Umgebung aus.

### Erste Schritte {#getting-started}

1. **Wählen Sie ein Rezept**, das zu Ihrem Anwendungsfall passt
2. **Kopieren Sie die Konfiguration** in Ihre `.xec/config.yaml`
3. **Passen Sie die Skripte** an Ihre spezifischen Anforderungen an
4. **Führen Sie die Befehle aus**, wie in den Anwendungsbeispielen gezeigt

## 🔍 Das richtige Rezept finden {#-finding-the-right-recipe}

### Nach Anwendungsfall {#by-use-case}

**Anwendungen deployen:**
- Webanwendungen → [Node.js-Deployment](deployment/node-app-deploy.md)
- Statische Websites → [Deployment statischer Websites](deployment/static-site-deploy.md)
- Containerisierte Apps → [Docker-Deployment](deployment/docker-deploy.md)
- Microservices → [Kubernetes-Deployment](deployment/k8s-deploy.md)

**Infrastruktur verwalten:**
- Log-Verwaltung → [Log-Aggregation](maintenance/log-aggregation.md)
- Datensicherung → [Backup und Wiederherstellung](maintenance/backup-restore.md)
- Überwachung → [Integritätsprüfungen (Health Checks)](maintenance/health-checks.md)
- SSL-Zertifikate → [Zertifikatserneuerung](maintenance/certificate-renewal.md)

**Entwicklungs-Workflows:**
- Lokale Entwicklung → [Hot Reload](development/hot-reload.md)
- Datenbankeinrichtung → [Datenbankeinrichtung](development/database-setup.md)
- API-Entwicklung → [API-Mocking](development/api-mocking.md)
- Testen → [Testdatengenerierung](development/test-data.md)

**CI/CD-Automatisierung:**
- GitHub → [GitHub Actions](integration/github-actions.md)
- GitLab → [GitLab CI](integration/gitlab-ci.md)
- Jenkins → [Jenkins-Integration](integration/jenkins.md)
- AWS → [AWS-Integration](integration/aws-integration.md)

### Nach Technologie {#by-technology}

**Container-Technologien:**
- Docker → [Docker-Deployment](deployment/docker-deploy.md)
- Kubernetes → [Kubernetes-Deployment](deployment/k8s-deploy.md)
- Docker Compose → Siehe Docker-Deployment-Rezepte

**Cloud-Plattformen:**
- AWS → [AWS-Integration](integration/aws-integration.md), [Deployment statischer Websites](deployment/static-site-deploy.md)
- Google Cloud → Siehe Kubernetes- und Docker-Rezepte
- Azure → Aus den AWS-Mustern ableitbar

**Datenbanken:**
- PostgreSQL → [Backup und Wiederherstellung](maintenance/backup-restore.md)
- MySQL → [Datenbankeinrichtung](development/database-setup.md)
- MongoDB → [Datenbankeinrichtung](development/database-setup.md)
- Redis → [Datenbankeinrichtung](development/database-setup.md)

## 💡 Gängige Muster {#-common-patterns}

### Parallele Ausführung {#parallel-execution}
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

### Fehlerbehandlung {#error-handling}
```typescript
const result = await $`node --version`.nothrow();
if (!result.ok) throw new Error(`Runtime probe failed: ${result.cause}`);
console.log(result.stdout.trim());
```

### Fortschrittsverfolgung {#progress-tracking}
```typescript
import { Pipeline } from '@xec-sh/ops';
const result = await Pipeline.create('validate')
  .step('runtime', { run: 'node --version' })
  .step('package-manager', { run: 'npm --version', dependsOn: ['runtime'] })
  .run({}, { onEvent: event => { console.log(event); } });
if (result.status !== 'success') throw new Error(`Validation ${result.status}`);
```

### Wiederverwendung von Verbindungen {#connection-reuse}
```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'observer' });
await server`hostname`;
await server`uptime`;
```

## 📝 Rezepte beisteuern {#-contributing-recipes}

Beiträge sind willkommen! Um ein neues Rezept hinzuzufügen:

1. **Folgen Sie der Struktur** – Verwenden Sie vorhandene Rezepte als Vorlage
2. **Testen Sie Ihren Code** – Stellen Sie sicher, dass alle Beispiele funktionieren
3. **Dokumentieren Sie gründlich** – Fügen Sie alle erforderlichen Details hinzu
4. **Referenzieren Sie Implementierungen** – Verlinken Sie auf die tatsächlichen Xec-Quelldateien
5. **Reichen Sie einen PR ein** – Fügen Sie eine Beschreibung des Anwendungsfalls bei

## 🔗 Schnellzugriff {#-quick-links}

- [Xec Core-Dokumentation](../core/execution-engine/overview.md)
- [Befehlsreferenz](../commands/overview.md)
- [Konfigurationsleitfaden](../configuration/overview.md)
- [Kernkonzepte](../introduction/core-concepts.md)

## 📊 Rezeptstatistik {#-recipe-statistics}

Das Rezeptbuch gruppiert Rezepte in Deployment, Wartung, Entwicklung und Integration. Die Beispiele nutzen gemeinsame Xec-APIs für Ausführung, Konfiguration und Lebenszyklus; anwendungsspezifische Schemas und Servicerichtlinien bleiben explizite Eingaben.

## 🚦 Rezeptreife {#-recipe-maturity}

Wählen Sie Abnahmekriterien für das tatsächliche Ziel: Ein erfolgreicher Prozess-Exit, ein gesunder Container, ein erreichbarer HTTP-Endpunkt und validierte Anwendungsdaten sind getrennte Garantien. Passen Sie das gewählte Rezept an und testen Sie es, bevor Sie automatisierte Produktionsänderungen aktivieren. Bewahren Sie einen Wiederherstellungspfad auf, der zu den geänderten Daten und Diensten passt.

## 🎓 Lernpfad {#-learning-path}

### Einsteiger {#beginner}
1. Beginnen Sie mit [Hot Reload](development/hot-reload.md) für die lokale Entwicklung
2. Lernen Sie das [Deployment statischer Websites](deployment/static-site-deploy.md)
3. Entdecken Sie die [GitHub Actions-Integration](integration/github-actions.md)

### Fortgeschrittene {#intermediate}
1. Meistern Sie das [Node.js-Deployment](deployment/node-app-deploy.md)
2. Implementieren Sie [Log-Aggregation](maintenance/log-aggregation.md)
3. Richten Sie [Backup und Wiederherstellung](maintenance/backup-restore.md) ein

### Experten {#advanced}
1. Deployen Sie mit [Docker](deployment/docker-deploy.md)
2. Orchestrieren Sie mit [Kubernetes](deployment/k8s-deploy.md)
3. Erstellen Sie vollständige CI/CD-Pipelines

## 🆘 Hilfe erhalten {#-getting-help}

- **Dokumentation**: Prüfen Sie die detaillierte Dokumentation jedes Rezepts
- **Beispiele**: Sehen Sie sich die vollständigen Beispiele in jedem Rezept an
- **Fehlerbehebung**: Jedes Rezept enthält einen Abschnitt zur Fehlerbehebung
- **Support**: Erstellen Sie ein Issue bei rezeptspezifischen Problemen

---

*Dieses Rezeptbuch wird fortlaufend um neue Rezepte und Verbesserungen erweitert. Alle Rezepte sind gegen die aktuelle Xec-Implementierung getestet und folgen den höchsten Präzisionsanforderungen für Dokumentationsgenauigkeit.*
