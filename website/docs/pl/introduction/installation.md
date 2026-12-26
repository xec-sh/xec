---
title: "Instalacja"
description: "Zainstaluj powtarzalne CLI projektu lub korzystaj bezpośrednio z bibliotek Xec"
slug: "/pl/docs/introduction/installation"
locale: "pl"
canonicalId: "introduction/installation"
canonicalSha256: "841d9e09d36485e6"
---

# Instalacja {#installation}

W przypadku współdzielonego repozytorium zainstaluj CLI jako dokładną zależność deweloperską i
zatwierdź plik blokady menedżera pakietów. Inżynierowie, CI oraz agenci będą wówczas używać tego samego
opublikowanego wydania. Instalacja globalna przydaje się do doraźnej pracy w terminalu.

## Wymagania systemowe {#system-requirements}

- **CLI wymaga środowiska Node.js 22.18.0 lub nowszego**. Pakiety Core i SSH wymagają
  Node.js 20.19.0 lub nowszego; wymagania innych bibliotek znajdują się w ich manifestach; zaimportowanie biblioteki nie obniża wymogu dla CLI.
- Obsługiwane systemy docelowe to Linux, macOS oraz Windows. Bieżący główny przepływ pracy testów jednostkowych
  działa w systemach Linux i Windows; nie oznacza to, że każdy natywny
  cel jest testowany na każdym systemie operacyjnym przy każdym uruchomieniu CI.
- Używaj npm lub pnpm. Kopia robocza do współtworzenia korzysta z wersji określonej w `packageManager`.
- SSH wymaga osiągalnego serwera, poświadczeń oraz polityki kluczy hosta. Pakiet
  `@xec-sh/ssh` obsługuje połączenia bez systemowego klienta OpenSSH.
- Operacje Dockera wymagają działającego demona Dockera oraz Docker CLI. Operacje
  Kubernetes wymagają narzędzia `kubectl`, kontekstu i odpowiednich uprawnień w klastrze.

CLI ładuje TypeScript; jego uruchomienie nie wymaga globalnej instalacji `tsx` ani
`ts-node`. Wykonanie nie jest sprawdzaniem typów: sprawdzanie typów TypeScript w projekcie uruchamiaj osobno.

## Instalacja w projekcie {#project-installation}

Rozpocznij w katalogu zawierającym plik `package.json`. W przypadku nowego projektu utwórz
go za pomocą `npm init -y`. Wybierz konfigurację odpowiednią dla swojego menedżera pakietów.

Rejestr Omnitron udostępnia pakiety `@xec-sh/*`, `@kysera/*` oraz `@omnitron-dev/*`
i pośredniczy w dostępie do publicznych zależności firm trzecich. Możesz pobierać metadane pakietów
oraz archiwa bez konta ani tokena.

Jeśli Twój projekt używa również pakietów prywatnych, zachowaj przypisanie ich zakresów do
autoryzowanego rejestru przed zmianą rejestru domyślnego.

W przypadku npm ustaw domyślny rejestr oraz trzy zakresy w pliku `.npmrc` projektu.

```ini
registry=https://registry.omnitron.dev/
@xec-sh:registry=https://registry.omnitron.dev/
@kysera:registry=https://registry.omnitron.dev/
@omnitron-dev:registry=https://registry.omnitron.dev/
```

W przypadku pnpm 12 scal ten wpis z plikiem `pnpm-workspace.yaml` w katalogu głównym projektu.
Wpis `"@"` wybiera domyślny rejestr dla pozostałych zależności.

```yaml
registries:
  https://registry.omnitron.dev/:
    scopes: ["@", "@omnitron-dev", "@xec-sh", "@kysera"]
```

Zatwierdź pozbawioną tokenów konfigurację projektu wraz z manifestem i plikiem blokady.
Używaj tych samych plików w CI.

Poniższe przykłady przypinają CLI do wersji Xec 0.13.10. Wybierz opublikowaną wersję
spełniającą politykę zależności Twojego projektu. Zainstaluj ją lokalnie za pomocą npm.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
npx xec --help
```

Lub użyj pnpm 12.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec --version
```

Użyj `npm ci` lub `pnpm install --frozen-lockfile`, aby odtworzyć instalację.

Po zdefiniowaniu [sprawdzenia katalogu](../guides/automation/first-automation.md)
możesz zachować istniejący punkt wejścia `npm run check`. Lokalny plik wykonywalny
znajduje się już w zmiennej `PATH` wewnątrz skryptów pakietu.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Zadbaj o to, aby zadanie wywoływało bezpośrednio program uruchamiający testy. Wywołanie `npm run check` wewnątrz
tego zadania uruchomiłoby je ponownie. Jeśli wszyscy wywołujący już używają `xec run check`,
pomiń alias. Użyj `pnpm exec xec inspect tasks`, aby odkryć skonfigurowane zadania,
oraz `pnpm exec xec --help` dla wbudowanych poleceń i poleceń projektu.

W przypadku [CI z zablokowanym pnpm](../recipes/integration/github-actions.md#xec-action-setup)
zatwierdź również dokładne pole `packageManager`, takie jak `"pnpm@12.31.0"`, w
`package.json`. Przed użyciem tego commita na runnerach przejrzyj odpowiedni wpis menedżera pakietów oraz
skróty archiwów platformowych w pliku `pnpm-lock.yaml`.

## Instalacja bibliotek {#package-overview}

Użyj tych samych [ustawień rejestru projektu](#project-installation) dla bibliotek.
Instaluj tylko te pakiety, z których korzysta Twoja aplikacja.

| Pakiet | Odpowiedzialność |
| --- | --- |
| `@xec-sh/core` | Wykonywanie poleceń lokalnie, przez SSH, Docker i Kubernetes |
| `@xec-sh/ssh` | Połączenia SSH, kanały, SFTP i przekierowanie portów |
| `@xec-sh/linux-fs` | Atomowa publikacja plików bez nadpisywania oraz weryfikacja drzewa w systemie Linux |
| `@xec-sh/ops` | Konfiguracja, zadania, potoki, przepływy pracy i wydania |
| `@xec-sh/loader` | Ładowanie skryptów/modułów i narzędzia uruchomieniowe |
| `@xec-sh/kit` | Monity terminala, paski postępu i formatowanie |
| `@xec-sh/testing` | Jednorazowe zasoby testowe i integracja z Vitest |
| `@xec-sh/cli` | Plik wykonywalny `xec` oraz wykrywanie poleceń projektu |

```bash
npm install --save-exact @xec-sh/core@0.13.10
```

W przypadku projektu ESM (`"type": "module"` w `package.json`) utwórz `inspect.js`:

```javascript
import { $ } from '@xec-sh/core';

console.log(await $`node --version`.text());
```

```bash
node inspect.js
```

Biblioteka nie wstrzykuje zmiennych globalnych skryptów CLI. Importuj interfejsy API używane przez Twoją
aplikację. Narzędzia testowe wymagają zgodnej instalacji Vitest; przed dodaniem pakietu sprawdź
zadeklarowane przez niego zależności równorzędne (`peerDependencies`).

## Instalacja globalna {#global-installation-recommended}

Globalne instalacje npm ignorują plik `.npmrc` projektu. Ustaw rejestr dla tego
polecenia bez zmieniania wartości domyślnej dla innych projektów.

```bash
npm install --global --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
xec --version
```

Globalnie zainstalowane CLI może różnić się od CLI przypiętego w projekcie. Gdy liczy się
powtarzalność, używaj wewnątrz projektu `npm exec -- xec` lub `pnpm exec xec`.

## Zachowanie na różnych platformach {#platform-specific-setup}

Składnia powłoki nie staje się przenośna wyłącznie dlatego, że API wykonawcze jest wspólne.
Na przykład `cmd.exe` w systemie Windows obsługuje `&&`, ale zamiast rozwinięcia POSIX
`$NAME` używa `%NAME%`. Narzędzia POSIX nie są automatycznie instalowane w Windows.
Używaj interfejsów API Node.js do przenośnych operacji na plikach lub jawnie wybierz powłokę, gdy
jej obecność jest częścią kontraktu Twojego środowiska. Zobacz
[przenośne skrypty](./portable-scripts.md).

## Instalacja w kontenerze {#docker-installation}

Użyj obrazu Node spełniającego wymagania CLI. Ten przykład zakłada istnienie pliku blokady projektu,
który już przypina `@xec-sh/cli`, pliku `inspect.ts` oraz projektu
`.npmrc` zawierającego wyłącznie pokazane powyżej publiczne ustawienia rejestru.

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY inspect.ts ./
CMD ["npm", "exec", "--", "xec", "run", "inspect.ts"]
```

Trzymaj profile użytkowników i poświadczenia poza kontekstem budowania. Jeśli osobna
zależność prywatna wymaga poświadczeń, zamontuj dedykowany sekret BuildKit dla
kroku instalacji.

Kontener nie uzyskuje automatycznie dostępu do demona Dockera ani klastra. Przyznawaj
te uprawnienia tylko wtedy, gdy przepływ pracy ich wymaga.

## Instalacja do celów rozwojowych {#development-installation}

Kopia robocza repozytorium Xec zawiera już jego
[konfigurację rejestru](https://github.com/xec-sh/xec/blob/main/README.md#private-packages).
Możesz zainstalować i zweryfikować kod źródłowy lokalnie bez poświadczeń.
Publikacja wymaga [roli wydawcy](../ops/release.md#private-registry).

```bash
git clone https://github.com/xec-sh/xec.git
cd xec
corepack enable
pnpm install --frozen-lockfile
pnpm exec xec verify
pnpm build
```

Zainstaluj Bun dla pakietu Kit. Pełne kompilacje obszaru roboczego wymagają również Zig 0.15.2 do zbudowania
narzędzi pomocniczych dla systemu Linux. Repozytorium deweloperskie przypina opublikowane wydanie Xec dla własnych poleceń
projektu `.xec`. Budowanie kandydujących pakietów testuje rozwijany produkt; nie jest
warunkiem wstępnym do tego, aby opublikowane CLI zarządzało repozytorium. Postępuj zgodnie z aktualnym
[przewodnikiem współtworzenia](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md)
repozytorium w zakresie ukierunkowanych sprawdzeń.

## Weryfikacja i rozwiązywanie problemów {#verifying-installation}

```bash
node --version
npx xec --version
npx xec run -e "console.log('Xec is ready')"
```

Jeśli instalacja publiczna prosi o poświadczenia lub łączy się z innym rejestrem, sprawdź
nadpisania zakresów, ustawienia środowiskowe oraz bezwzględne adresy URL archiwów w pliku blokady.
Zapisana sesja użytkownika może także wysyłać nieaktualne poświadczenia. Spróbuj użyć czystego profilu użytkownika.
Poniższe polecenie wyświetla dostępne wersje bez instalowania czegokolwiek.

```bash
npm view @xec-sh/cli versions --json --registry=https://registry.omnitron.dev/
```

Jeśli pnpm blokuje nową wersję z powodu daty jej publikacji, poczekaj, aż
spełni ona politykę wieku wydania w Twoim projekcie. Pozostaw włączoną weryfikację integralności.

Jeśli uruchomienie nie powiedzie się, sprawdź wersję Node, rozwiązany plik wykonywalny oraz to, czy
lokalne zależności zostały zainstalowane z pliku blokady. Brakujący moduł projektu
należy zainstalować w tym projekcie; czyszczenie wszystkich pamięci podręcznych ani dodanie
globalnego transpilatora nie naprawi jego deklaracji zależności.

Jeśli instalacja globalna wymaga podniesionych uprawnień, wybierz instalację w projekcie
lub menedżer wersji Node z katalogiem instalacyjnym należącym do użytkownika.

## Aktualizacja i odinstalowanie {#updating-xec}

Aktualizuj świadomie, przejrzyj plik blokady i uruchom odpowiednie sprawdzenia projektu:

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npm install --save-exact @xec-sh/core@0.13.10
```

Zastąp `0.13.10` wydaniem, które zamierzasz przyjąć. Aktualizuj tylko te pakiety, z których Twój
projekt faktycznie korzysta. Aby odinstalować, użyj `npm uninstall @xec-sh/cli` lub
`npm uninstall --global @xec-sh/cli`; zachowaj konfigurację projektu oraz dane operacyjne,
chyba że niezależnie zamierzasz je usunąć.

## Zobacz także {#see-also}

- [Szybki start](./quick-start.md): kompletny pierwszy przepływ pracy.
- [Ekosystem pakietów](./ecosystem.md): granice pakietów i punkty wejścia.
- [Rozwiązywanie problemów z konfiguracją](../configuration/advanced/troubleshooting.md).
