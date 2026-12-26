---
sidebar_position: 3
title: "Dobre praktyki bezpieczeństwa"
description: "Używaj poświadczeń Xec, granic poleceń oraz zweryfikowanych celów zdalnych"
slug: "/pl/docs/guides/advanced/security"
locale: "pl"
canonicalId: "guides/advanced/security"
canonicalSha256: "956bb70462a56e66"
---

# Dobre praktyki bezpieczeństwa {#security-best-practices}

## Problem {#problem}

Automatyzacja dysponuje uprawnieniami konta, które ją uruchamia. Przypisz każde polecenie do zamierzonego celu, waliduj dane wejściowe aplikacji oraz ograniczaj poświadczenia wyłącznie do operacji, która ich potrzebuje.

## Wymagania wstępne {#prerequisites}

- Xec CLI oraz jego publiczne pakiety
- Konto z uprawnieniami wymaganymi przez operację
- Niezależnie zweryfikowane tożsamości hostów SSH dla celów zdalnych
- Dostawca poświadczeń skonfigurowany dla środowiska

## Rozwiązanie {#solution}

### Diagnostyka poleceń {#command-diagnostics}

Xec maskuje rozpoznane formy poświadczeń w błędach poleceń, przechwyconym wyjściu oraz zdarzeniach. Rejestruj sekrety czasu wykonania, zanim będą mogły pojawić się w poleceniu lub jego wyjściu. Użyj istniejącego menedżera sekretów, aby pobrać wartość.

```typescript
import { registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const password = await secrets.getRequired('service-password');
if (!registerSecret(password)) throw new Error('Secret is too short to register');
```

Domyślny dostawca środowiskowy odczytuje dla tego klucza zmienną `SECRET_SERVICE_PASSWORD`. Redagowanie diagnostyczne obejmuje zarejestrowaną wartość. Osobno ogranicz dostęp do pamięci procesu, zmiennych środowiskowych oraz programów zewnętrznych.

### Krok 1: Bezpieczne zarządzanie poświadczeniami {#step-1-secure-credential-management}

`SecretManager` dostarcza wspólny kontrakt dostawcy. Zaimplementowane typy dostawców to `env`, `local` oraz `git`. Skonfiguruj jednego z nich jawnie i pozwól, aby brakujące poświadczenie spowodowało błąd przed rozpoczęciem operacji. Dostawca środowiskowy przechowuje wartości dla bieżącego procesu. Jego źródłem może być magazyn sekretów CI lub zatwierdzone środowisko poświadczeń operatora.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');

await $.exec('docker', {
  args: ['login', 'registry.example.com', '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
  timeout: '30s',
});
```

Tutaj token trafia do Dockera przez standardowe wejście. Ogranicz konto w rejestrze wyłącznie do potrzebnych repozytoriów i operacji. Przechowywanie w ramach dostawców lokalnego i Git ma własne wymagania dotyczące kluczy i dostępu. [Konfiguracja dostawców sekretów](../../ops/secrets.md)

### Krok 2: Walidacja i oczyszczanie danych wejściowych {#step-2-input-validation-and-sanitization}

Wybieraj polecenia spośród operacji zdefiniowanych przez aplikację. Przekazuj dane wejściowe jako argumenty i tam, gdzie jest to obsługiwane, używaj znacznika końca opcji programu wykonywalnego. Ustawienie `shell: false` zachowuje lokalny wektor argumentów.

```typescript
import { $ } from '@xec-sh/core';

const branch = process.argv[2];
if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch)) {
  throw new Error('Provide a branch name');
}
await $.exec('git', { args: ['check-ref-format', '--branch', branch], shell: false });
await $.exec('git', { args: ['show', '--stat', '--end-of-options', branch], shell: false });
```

W przypadku poleceń powłoki interpolacja w szablonach znakowych (tagged interpolation) zabezpiecza wartości pod kątem docelowej powłoki. Skrypt jest właścicielem składni powłoki oraz nazwy pliku wykonywalnego.

```typescript
import { $ } from '@xec-sh/core';

const fileName = process.argv[2];
if (!fileName) throw new Error('Provide a file name');
await $`ls -ld -- ${fileName}`;
```

W przypadku dostępu do plików ograniczonego do katalogu rozwiąż rzeczywistą ścieżkę (real path) i zweryfikuj zawieranie się w katalogu. Poniższy odczyt wymaga, aby katalog oraz jego katalogi nadrzędne należały do zaufanego konta, tak aby inny aktor nie mógł podmienić ścieżek po sprawdzeniu.

```typescript
import { realpath, readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const root = await realpath('./reports');
const requested = process.argv[2];
if (!requested) throw new Error('Provide a report path');
const file = await realpath(resolve(root, requested));
const inside = relative(root, file);
if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith(`..${sep}`)) {
  throw new Error('Report must be inside the configured directory');
}
const content = await readFile(file, 'utf8');
console.log(content);
```

Limity czasu poleceń i limity wyjścia ograniczają zużycie zasobów. Działają one w ramach uprawnień procesu. Podczas uruchamiania niezaufanych programów korzystaj z piaskownicy systemu operacyjnego (OS sandbox), polityki kontenera lub dedykowanego konta.

### Krok 3: Bezpieczne połączenia SSH i zdalne {#step-3-secure-ssh-and-remote-connections}

Używaj pliku `known_hosts` wypełnionego na podstawie niezależnie zweryfikowanej tożsamości. Tryb ścisły Xec odrzuca nieznane lub zmienione klucze.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $, dispose } from '@xec-sh/core';

const server = $.ssh({
  host: 'deploy.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'deploy_ed25519'),
  knownHostsPath: join(homedir(), '.ssh', 'known_hosts'),
  hostKeyChecking: 'strict',
});

try {
  console.log(await server`id -un`.timeout('10s').text());
} finally {
  await dispose();
}
```

Zmiana klucza hosta wymaga weryfikacji za pośrednictwem zaufanego kanału zarządzania serwera. Narzędzie `ssh-keyscan` może zebrać kandydujący klucz, ale zaakceptowanie jego wyniku bez niezależnej weryfikacji oznaczałoby zaufanie właśnie testowanej ścieżce sieciowej. Używaj dedykowanego klucza wdrożeniowego i ogranicz uprawnienia konta zdalnego.

### Krok 4: Bezpieczne operacje na plikach {#step-4-secure-file-operations}

Twórz tymczasowe poświadczenia wewnątrz prywatnego katalogu, stosuj wyłączne tworzenie (exclusive creation) i oczekuj na sprzątanie. Ten przykład zapisuje syntetyczne poświadczenie wyłącznie do własnego nowego katalogu.

```typescript
import { chmod, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'xec-private-'));
try {
  await chmod(directory, 0o700);
  const file = await open(join(directory, 'credential.txt'), 'wx', 0o600);
  try {
    await file.writeFile('synthetic-example-credential', 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
} finally {
  await rm(directory, { recursive: true });
}
```

Przedstawione uprawnienia dotyczą systemów plików POSIX. Na systemie Windows skonfiguruj równoważne listy ACL. Usunięcie pliku zwalnia jego wpis w katalogu. Szyfrowanie danych w spoczynku (encryption at rest) oraz polityki cyklu życia kluczy chronią kopie zachowane w migawkach, kopiach zapasowych i na urządzeniach pamięci masowej.

### Krok 5: Logowanie audytowe i monitorowanie {#step-5-audit-logging-and-monitoring}

Subskrybuj zdarzenia silnika i zapisuj mały, jawny schemat danych. Rdzeń maskuje zdarzenia poleceń. Kontekst dodawany przez aplikację powinien zawierać identyfikatory oraz wyniki zamiast poświadczeń czy całych środowisk.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '10s' });
engine.on('command:start', event => {
  console.log(JSON.stringify({
    event: 'command:start',
    at: event.timestamp,
    adapter: event.adapter,
    command: event.command,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    event: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});
engine.on('command:error', event => {
  console.error(JSON.stringify({ event: 'command:error', at: event.timestamp, error: event.error }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

Przekazuj te rekordy do usługi logowania środowiska i skonfiguruj jej retencję, kontrolę dostępu oraz monitorowanie dostarczania.

## Dobre praktyki {#best-practices}

- Przypinaj cel zdalny, tożsamość hosta oraz artefakt wdrożeniowy.
- Przechowuj tajne wartości we wspólnym dostawcy i przepływie redagowania.
- Przydzielaj automatyzacji dedykowane poświadczenia o wymaganym zakresie.
- Gdy program docelowy to obsługuje, przekazuj poświadczenia przez standardowe wejście.
- Waliduj ścieżki oraz nazwy operacji, zanim polecenie będzie mogło zmodyfikować stan.
- Oczekuj na zakończenie procesu i zweryfikuj wynikowy stan aplikacji.

## Częste pułapki {#common-pitfalls}

Lista zabronionych poleceń (blocklist) pozostawia dostępne alternatywne konstrukcje składniowe i pliki wykonywalne. Zdefiniuj dozwoloną operację i waliduj jej argumenty. Dla dowolnego kodu wymuszaj izolację na granicy systemu operacyjnego lub kontenera.

Przekroczenie limitu czasu transportu może pozostawić wynik zdalnej mutacji nieznanym. Przed podjęciem decyzji o ponowieniu sprawdź trwały stan aplikacji. [Obsługa błędów](./error-handling.md)

## Rozwiązywanie problemów {#troubleshooting}

### Problem: Błędy odmowy dostępu (Permission Denied) {#issue-permission-denied-errors}

Sprawdź docelowe konto oraz uprawnienia plików przed ich zmianą.

```bash
id
ls -ld ~/.ssh
ls -l ~/.ssh/deploy_ed25519
```

Dla posiadanego klucza wdrożeniowego POSIX typowe uprawnienia to `0700` dla katalogu `.ssh` oraz `0600` dla klucza prywatnego. Modyfikuj wyłącznie zamierzone pliki.

### Problem: Nieudane uwierzytelnianie kluczem SSH {#issue-ssh-key-authentication-failing}

Sprawdź ścieżkę klucza, zdalną nazwę użytkownika oraz zweryfikowany wpis hosta. Użyj tego samego konta i klucza w polityce dostępu serwera.

```bash
ssh-keygen -F deploy.example.com -f ~/.ssh/known_hosts
ssh -o StrictHostKeyChecking=yes -i ~/.ssh/deploy_ed25519 deploy@deploy.example.com id -un
```

### Problem: Nie znaleziono sekretu {#issue-secret-not-found}

Sprawdź obecność sekretu bez wypisywania jego wartości.

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
console.log(await secrets.has('registry-token') ? 'Credential configured' : 'Credential missing');
```

Ten dostawca korzysta ze zmiennej `SECRET_REGISTRY_TOKEN`. Sprawdź konfigurację dostawcy, jeśli poświadczenie zostało zapisane pod innym prefiksem lub u innego dostawcy.

### Problem: Log audytu rośnie zbyt szybko {#issue-audit-log-growing-too-large}

Skonfiguruj rotację i retencję w kolektorze logów. Zweryfikuj dostarczenie przed usunięciem lokalnych rekordów i zachowaj rekordy wymagane do odzyskiwania wdrożeń.

## Powiązane przewodniki {#related-guides}

- [Dostawcy sekretów](../../ops/secrets.md)
- [Obsługa błędów](./error-handling.md)
- [Zarządzanie serwerami](../infrastructure/server-management.md)
