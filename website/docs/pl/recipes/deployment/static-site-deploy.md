---
title: "Wdrażanie stron statycznych"
description: "Publikowanie przygotowanej strony statycznej i weryfikacja jej rzeczywistego serwera źródłowego"
slug: "/pl/docs/recipes/deployment/static-site-deploy"
locale: "pl"
canonicalId: "recipes/deployment/static-site-deploy"
canonicalSha256: "cec61910572a5768"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Wdrażanie stron statycznych {#static-site-deployment}

## Problem {#problem}

Opublikuj znany artefakt statyczny bez utraty poprzedniego wydania i bez mylenia udanego przesłania plików z faktycznym serwowaniem nowej treści.

## Rozwiązanie {#solution}

Zbuduj projekt raz, zachowaj wynik kompilacji oraz tożsamość wydania, a następnie użyj ścieżki wdrożeniowej dostawcy hostingu. Xec orkiestruje tę ścieżkę i sprawdza jej rezultat. Unieważnienie pamięci podręcznej (cache invalidation) oraz aktywacja źródła (origin) są oddzielnymi operacjami.

## Szybki przykład {#quick-example}

Ten przykład umieszcza przygotowaną kompilację pod niezmiennym prefiksem w S3. Celowo nie usuwa bieżącej strony ani nie zmienia jej źródła:

```typescript
const bucket = process.env.SITE_BUCKET;
const commit = args[0];
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select SITE_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass the prepared source commit');
await $`npm run verify:site-artifact -- ${commit}`;
const destination = `s3://${bucket}/releases/${commit}/`;
await $`aws s3 cp dist/ ${destination} --recursive`;
console.log(`Staged ${destination}; origin activation and acceptance are still required`);
```

`verify:site-artifact` to projektowe sprawdzenie potwierdzające, że katalog `dist/` należy do tego commita. Poświadczenia AWS skonfiguruj poza skryptem.

## Kompletne receptury wdrożeniowe {#complete-deployment-recipes}

### Konfiguracja {#configuration}

```yaml
version: '1.0'
tasks:
  site:build:
    command: npm run build
  site:stage:
    params:
      - name: commit
        required: true
    command: xec run scripts/stage-site.ts ${params.commit}
  site:deploy:
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy-site.ts ${params.commit}
```

Rozdziel etap budowania i przesyłania, aby ponowienia prób nie przebudowały po cichu innego artefaktu.

### Wieloplatformowy skrypt wdrożeniowy {#multi-platform-deployment-script}

Używaj jednego zweryfikowanego punktu wejścia dostawcy zamiast wymyślania uniwersalnej implementacji przełączania źródła. Poniższe skrypty projektu realizują określone kontrakty wdrożenia i odzyskiwania dla wskazanego hosta:

```typescript
// scripts/deploy-site.ts
import { Deployer } from '@xec-sh/ops';
const provider = process.env.SITE_PROVIDER;
const commit = args[0];
if (provider !== 's3' && provider !== 'nginx') throw new Error('Select s3 or nginx');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass a full commit');
const result = await Deployer.create({
  name: 'static-site', targets: [provider], strategy: 'all-at-once', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run site:prepare -- ${ctx.target} ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run site:activate -- ${ctx.target} ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run site:verify -- ${ctx.target} ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run site:restore-reviewed -- ${ctx.target}`; }
  }
}).deploy(commit);
console.log(result);
if (!result.success) throw new Error('Site activation or acceptance failed');
```

W przypadku S3 projekt kontroluje prefiks zasobnika oraz źródło CDN. W przypadku Nginx kontroluje niezmienny katalog i selektor serwowania. Polecenie `site:verify` musi pobrać zawartość z publicznego adresu źródła i porównać oczekiwany znacznik wydania. Zachowaj poprzedni selektor oraz artefakt; wycofanie kodu nie cofa zmian w zewnętrznych danych.

### Wdrożenie CDN z optymalizacją {#cdn-deployment-with-optimization}

Po pomyślnym przełączeniu źródła unieważnij wyłącznie ścieżki wymagane przez przyjętą politykę buforowania i poczekaj na zakończenie tej operacji:

```typescript
const distribution = process.env.CLOUDFRONT_DISTRIBUTION;
if (!distribution) throw new Error('CLOUDFRONT_DISTRIBUTION is required');
const id = (await $`aws cloudfront create-invalidation --distribution-id ${distribution} --paths ${'/*'} --query Invalidation.Id --output text`.text()).trim();
if (!id || id === 'None') throw new Error('CloudFront did not return an invalidation ID');
await $`aws cloudfront wait invalidation-completed --distribution-id ${distribution} --id ${id}`.timeout(660_000);
```

Mechanizm oczekiwania [AWS invalidation waiter](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/wait/invalidation-completed.html) potwierdza zakończenie unieważniania pamięci podręcznej, a nie poprawność działania aplikacji. Następnie pobierz i zweryfikuj opublikowane wydanie pod publicznym adresem.

## Zarządzanie certyfikatami SSL {#ssl-certificate-management}

Korzystaj z zarządzania cyklem życia certyfikatów dostawcy hostingu lub z [receptury odnawiania certyfikatów](../maintenance/certificate-renewal.md) dla jawnie zarządzanego hosta. Nie generuj konfiguracji Nginx, która po cichu wyłącza walidację certyfikatów lub nadpisuje nasłuchiwanie (listener) innej strony.

## Optymalizacja wydajności {#performance-optimization}

Pozwól, aby narzędzie budujące stronę (bundler) odpowiadało za kompresję, hasze w nazwach plików oraz mapy źródłowe. Przesyłaj niezmienne zasoby z przypisaną im polityką buforowania, a pliki HTML i metadane wydania utrzymuj z możliwością rewalidacji. Nie zmieniaj nazw plików ani nie kompresuj ich za pomocą gzip po wygenerowaniu odniesień, chyba że narzędzie budujące aktualizuje również te odniesienia.

## Przykłady użycia {#usage-examples}

```bash
xec run scripts/stage-site.ts 0123456789abcdef0123456789abcdef01234567
SITE_PROVIDER=s3 xec run scripts/deploy-site.ts 0123456789abcdef0123456789abcdef01234567
```

Użyj rzeczywistego przygotowanego commita i zaimplementuj wskazane hooki dostawcy przed aktywacją.

## Najlepsze praktyki {#best-practices}

Sprawdź względne ścieżki do zasobów, przekierowania, kotwice fragmentów oraz produkcyjny bazowy adres URL. Zachowaj uprzednio zaakceptowany artefakt. Zweryfikuj zarówno kod HTML, jak i reprezentatywne zasoby za pośrednictwem rzeczywistego publicznego źródła, włącznie z nagłówkami buforowania.

## Rozwiązywanie problemów {#troubleshooting}

### Problemy z pamięcią podręczną {#cache-issues}

```typescript
const origin = process.env.SITE_URL;
if (!origin || new URL(origin).protocol !== 'https:') throw new Error('Select an HTTPS SITE_URL');
const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
console.log({ status: response.status, cacheControl: response.headers.get('cache-control'), age: response.headers.get('age') });
if (!response.ok) throw new Error('Published site is not reachable');
```

Sprawdź wybór źródła przed ponownym unieważnieniem pamięci podręcznej.

### Błędy CORS {#cors-errors}

Konfiguruj wyłącznie źródła, metody i nagłówki wymagane przez aplikację. CORS jest polityką przeglądarki; nie uwierzytelnia dostępu do prywatnego zasobnika ani nie zastępuje sprawdzania uprawnień do plików.

## Powiązane tematy {#related-topics}

- [Wdrażanie z Docker](docker-deploy.md)
- [GitHub Actions](../integration/github-actions.md)
- [Odnawianie certyfikatów](../maintenance/certificate-renewal.md)
