---
title: "secrets"
description: "Bezpieczne zarządzanie sekretami z poziomu CLI"
slug: "/pl/docs/commands/built-in/secrets"
locale: "pl"
canonicalId: "commands/built-in/secrets"
canonicalSha256: "4e70e4c993dbedab"
---

# secrets {#secrets}

Bezpieczne zarządzanie sekretami i wrażliwymi danymi konfiguracyjnymi.

## Składnia {#synopsis}

```bash
xec secrets [subcommand] [args...] [options]
xec secret [subcommand] [args...] [options]  # Alias
xec s [subcommand] [args...] [options]       # Short alias
```

## Opis {#description}

Polecenie `secrets` zapewnia bezpieczne przechowywanie i zarządzanie wrażliwymi danymi, takimi jak hasła, klucze API, tokeny i certyfikaty. Sekrety są szyfrowane w spoczynku (at rest) i można się do nich odwoływać w plikach konfiguracyjnych oraz skryptach.

## Podpolecenia {#subcommands}

### set {#set}

Ustawia wartość sekretu. W terminalu wartość jest pobierana za pomocą maskowanego monitu; gdy standardowe wejście (stdin) pochodzi z potoku, przekazane dane wejściowe stają się wartością (bez jednego końcowego znaku nowej linii).

```bash
xec secrets set <key> [options]
```

**Opcje:**
- `--value <value>` - Wartość sekretu. Jest widoczna na liście procesów podczas działania polecenia — preferuj interaktywny monit lub stdin.

**Przykłady:**
```bash
# Interactive mode (recommended - secure prompt)
xec secrets set DATABASE_PASSWORD

# Piped stdin (recommended for scripts and CI)
printf '%s' "$DB_PASS" | xec secrets set DATABASE_PASSWORD
xec secrets set JWT_PRIVATE_KEY < private.key

# --value works, but the value is visible in `ps` and shell history
xec secrets set API_KEY --value "sk-1234567890abcdef"
```

### get {#get}

Pobiera wartość sekretu.

```bash
xec secrets get <key>
```

**Przykłady:**
```bash
# Get secret value (outputs to stdout)
xec secrets get DATABASE_PASSWORD

# Use in scripts
DB_PASS=$(xec secrets get DATABASE_PASSWORD)

# Use in other commands
curl -H "Authorization: Bearer $(xec secrets get API_TOKEN)" https://api.example.com
```

### list {#list}

Wyświetla wszystkie klucze sekretów (wartości nigdy nie są pokazywane).

```bash
xec secrets list
xec secrets ls  # Alias
```

Flaga `-o json` zwraca `{ "secrets": [...], "total": n }` i działa zarówno przy podpoleceniu, jak i przy grupie — `secrets list -o json` oraz `secrets -o json list` oznaczają to samo żądanie. (Przed wersją 0.10.2 brakowało tu wszystkich standardowych flag: to polecenie budowało własny parser i odpowiadało błędem „unknown option” na `-o`).

**Przykłady:**
```bash
# List all secrets
xec secrets list

# Output:
# Found 3 secrets:
#   • DATABASE_PASSWORD
#   • API_KEY  
#   • JWT_PRIVATE_KEY
```

### delete {#delete}

Usuwa sekret.

```bash
xec secrets delete <key> [options]
xec secrets rm <key> [options]  # Alias
```

**Opcje:**
- `-f, --force` - Pomija monit potwierdzenia

**Przykłady:**
```bash
# Delete with confirmation
xec secrets delete OLD_API_KEY

# Force delete without confirmation
xec secrets delete OLD_API_KEY --force
```

### generate {#generate}

Generuje losowy sekret.

```bash
xec secrets generate <key> [options]
```

**Opcje:**
- `-l, --length <length>` - Długość sekretu (domyślnie: 32)
- `-f, --force` - Nadpisuje istniejący sekret bez potwierdzenia

**Przykłady:**
```bash
# Generate 32-character secret
xec secrets generate SESSION_SECRET

# Generate custom length
xec secrets generate API_SECRET -l 64

# Force overwrite existing
xec secrets generate TEMP_TOKEN -l 16 --force
```

### export {#export}

Eksportuje sekrety (UWAGA: wyjście w postaci zwykłego tekstu).

```bash
xec secrets export [options]
```

**Opcje:**
- `-f, --format <format>` - Format wyjściowy: json, env (domyślnie: json)
- `--force` - Pomija ostrzeżenie z prośbą o potwierdzenie

**Przykłady:**
```bash
# Export as JSON (with warning prompt)
xec secrets export

# Export as environment variables
xec secrets export -f env

# Skip confirmation (dangerous!)
xec secrets export --force
```

### import {#import}

Importuje sekrety z pliku lub ze standardowego wejścia (stdin).

```bash
xec secrets import [options]
```

**Opcje:**
- `-f, --file <file>` - Plik wejściowy (używa stdin, jeśli nie podano)
- `--format <format>` - Format wejściowy: json, env (domyślnie: json)

**Przykłady:**
```bash
# Import from JSON file
xec secrets import -f secrets.json

# Import from environment format
xec secrets import -f .env --format env

# Import from stdin
cat secrets.json | xec secrets import

# Import environment variables from stdin
echo "SECRET_API_KEY=value123" | xec secrets import --format env
```

## Tryb interaktywny {#interactive-mode}

Po wywołaniu bez argumentów polecenie `secrets` przechodzi do trybu interaktywnego:

```bash
xec secrets
```

Tryb interaktywny udostępnia interfejs oparty na menu dla wszystkich operacji na sekretach, z rozszerzonymi monitami bezpieczeństwa i walidacją. Wymaga terminala; w potoku lub środowisku CI kończy działanie błędem wskazującym podpolecenia, których należy użyć zamiast niego.

## Użycie nieinteraktywne {#non-interactive-use}

Gdy stdout nie jest terminalem (potok, CI, `NO_COLOR`), wyjście składa się wyłącznie ze zwykłych linii tekstu — bez wskaźników postępu, ramek ani kolorów — dzięki czemu podstawienie polecenia przechwytuje czyste wartości:

```bash
VAL=$(xec secrets get API_KEY)       # the value, nothing else
xec secrets list | xargs -n1 echo    # bare keys, one per line
TOKEN=$(xec secrets generate token)  # generated value alone on stdout
```

Komunikaty o stanie trafiają na stderr. Wszystko, co wymagałoby potwierdzenia od użytkownika — potwierdzenia dla `delete` i `export`, wywołanie `generate` na istniejącym kluczu — kończy się odmową bez flagi `--force` zamiast zawiesić wykonanie.

## Przechowywanie sekretów {#secret-storage}

### Szyfrowanie {#encryption}

Sekrety są szyfrowane za pomocą standardowych mechanizmów kryptograficznych:

- **Algorytm**: AES-256-GCM
- **Wyprowadzanie klucza**: scrypt, funkcja wymagająca dużej ilości pamięci, odporna na ataki GPU w przeciwieństwie do PBKDF2
- **Sól (Salt)**: Unikalna dla każdego sekretu
- **Wektor inicjujący (IV)**: Unikalny dla każdego sekretu

### Lokalizacja magazynu {#storage-location}

Sekrety należą do projektu, z którego są używane. Magazyn znajduje się obok konfiguracji:

:::filetree{title="<project>/.xec/secrets/"}
- `.gitignore` — Zapisywany przy pierwszym użyciu; wyklucza cały katalog
- `.index.json` — Informacja o tym, jakie klucze istnieją, bez ich wartości
- `<sha256>.secret` — Jeden zaszyfrowany rekord na klucz, uprawnienia 0600
:::
Plik `.gitignore` znajduje się wewnątrz magazynu celowo. Sekrety leżą w drzewie roboczym, o jedno `git add -A` od opublikowania, a poświadczenie zapisane w historii repozytorium nie znika po późniejszym usunięciu pliku — dlatego magazyn sam się wyklucza, zamiast polegać na tym, że ktoś pomyśli o tym przed pierwszym commitem. Jeśli zmodyfikujesz ten plik, Twoje zmiany zostaną zachowane.

Magazyn w lokalizacji `~/.xec/secrets/` z wcześniejszej wersji nie jest odczytywany ani przenoszony. `xec secrets` informuje o tym jednorazowo, podając polecenie pozwalające skopiować wybrane dane:

```bash
cp -R ~/.xec/secrets/. .xec/secrets/
```

### Obsługiwani dostawcy {#provider-support}

Zaimplementowano trzech dostawców:

- **local** (domyślny): zaszyfrowane pliki, jak opisano powyżej
- **env**: odczyt ze zmiennych środowiskowych procesu; przydatne w CI, gdzie platforma już przechowuje sekrety
- **git**: zaszyfrowane rekordy zatwierdzane wraz z kodem, dla zespołów współdzielących je w ten sposób

Nazwy `vault`, `1password`, `aws-secrets` oraz `dotenv` są rozpoznawane, ale nie zostały zaimplementowane. Skonfigurowanie któregoś z nich powoduje błąd zamiast cichego powrotu do `local` — cichy fallback sprawiłby, że użytkownik byłby przekonany, iż wartości znajdują się w zupełnie innym miejscu.

## Korzystanie z sekretów {#using-secrets}

### W wierszu poleceń {#on-the-command-line}

Zapis `secret://name` w `--env` odczytuje wartość lokalnie i przekazuje ją do środowiska zdalnego procesu:

```bash
xec secrets set pgpw
xec on hosts.db "psql -c '\\dt'" -e PGPASSWORD=secret://pgpw
xec in containers.app "./migrate.sh" -e PGPASSWORD=secret://pgpw
```

Wpisanie wartości dosłownie — `-e PGPASSWORD=hunter2` — pozostawia ją w historii powłoki, w każdym logu powtarzającym wywołanie oraz w wynikach `ps` po drugiej stronie. Referencja w ogóle nie staje się częścią wiersza poleceń: SSH, docker i kubectl przesyłają środowisko poza pasmem polecenia (out of band).

Wartość jest również rejestrowana w mechanizmie maskowania przed jej przesłaniem, dzięki czemu zostaje zamaskowana w echu poleceń, strumieniowanym wyjściu, zdarzeniach oraz komunikatach błędów, nawet jeśli samo polecenie ją wypisze:

```console
$ xec in app 'echo "connecting with $PGPASSWORD"' -e PGPASSWORD=secret://pgpw
connecting with [REDACTED]
```

Odwołanie do nieistniejącego klucza kończy się niepowodzeniem przed uruchomieniem czegokolwiek i wskazuje nazwę tego klucza.

## Korzystanie z sekretów w konfiguracji {#using-secrets-in-configuration}

### Interpolacja zmiennych {#variable-interpolation}

Odwoływanie się do sekretów w plikach konfiguracyjnych:

```yaml
# .xec/config.yaml
vars:
  DATABASE_URL: "postgresql://user:${secret:DATABASE_PASSWORD}@localhost/myapp"
  API_ENDPOINT: "https://api.example.com"
  
targets:
  hosts:
    production:
      host: prod.example.com
      username: deployer
      privateKey: ~/.ssh/id_rsa
      passphrase: "${secret:SSH_PASSPHRASE}"
```

### Parametry zadań {#task-parameters}

Używanie sekretów w definicjach zadań:

```yaml
tasks:
  deploy:
    description: Deploy to production
    steps:
      - name: Deploy
        command: |
          docker run --rm \
            -e DATABASE_PASSWORD="${secret:DATABASE_PASSWORD}" \
            -e API_KEY="${secret:API_KEY}" \
            myapp:latest
```

### Dostęp ze skryptów {#script-access}

Dostęp do sekretów w skryptach:

```javascript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const dbPassword = await secrets.get('DATABASE_PASSWORD');
const apiKey = await secrets.get('API_KEY');

// Connection string with secret
const connectionString = `postgresql://user:${encodeURIComponent(dbPassword ?? "")}@localhost/myapp`;

// HTTP request with secret
const response = await fetch('https://api.example.com/data', {
  headers: {
    'Authorization': `Bearer ${apiKey}`
  }
});
```

## Walidacja sekretów {#secret-validation}

### Format klucza {#key-format}

Klucze sekretów muszą spełniać określone reguły:

- Zaczynać się od litery (A-Z, a-z)
- Zawierać wyłącznie litery, cyfry, łączniki (`-`), kropki (`.`) oraz podkreślenia (`_`)
- Przykłady: `API_KEY`, `database.password`, `jwt-secret`

### Ograniczenia wartości {#value-constraints}

- Minimalna długość: 1 znak
- Maksymalna długość: 64 KB
- Obsługa danych binarnych (kodowanie base64)
- Kodowanie tekstu UTF-8

## Formaty eksportu {#export-formats}

### Format JSON {#json-format}

```json
{
  "DATABASE_PASSWORD": "secret123",
  "API_KEY": "sk-1234567890abcdef",
  "JWT_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\n..."
}
```

### Format zmiennych środowiskowych {#environment-format}

```bash
export SECRET_DATABASE_PASSWORD="secret123"
export SECRET_API_KEY="sk-1234567890abcdef"
export SECRET_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
..."
```

Uwaga: Format środowiskowy poprzedza nazwy kluczy prefiksem `SECRET_` oraz konwertuje je na wielkie litery z podkreśleniami.

## Formaty importu {#import-formats}

### Import JSON {#json-import}

```bash
# Create secrets.json
{
  "database-password": "secret123",
  "api.key": "sk-1234567890abcdef"
}

# Import
xec secrets import -f secrets.json
```

### Import zmiennych środowiskowych {#environment-import}

```bash
# Create .env file
SECRET_DATABASE_PASSWORD=secret123
SECRET_API_KEY=sk-1234567890abcdef

# Import (strips SECRET_ prefix)
xec secrets import -f .env --format env
```

## Najlepsze praktyki bezpieczeństwa {#security-best-practices}

### Tworzenie sekretów {#secret-creation}

1. **Używaj trybu interaktywnego** do wprowadzania sekretów (unikasz zapisu w historii powłoki)
2. **Generuj losowe sekrety**, gdy tylko to możliwe
3. **Stosuj czytelne nazwy** wskazujące na przeznaczenie
4. **Regularnie rotuj sekrety**

```bash
# Good: Interactive input
xec secrets set DATABASE_PASSWORD

# Good: Piped stdin in scripts
printf '%s' "$GENERATED" | xec secrets set DATABASE_PASSWORD

# Bad: Visible in shell history and the process list
xec secrets set DATABASE_PASSWORD --value "secret123"
```

### Używanie sekretów {#secret-usage}

1. **Nigdy nie loguj wartości sekretów**
2. **Używaj zmiennych środowiskowych** w procesach
3. **Ograniczaj zakres sekretów** do niezbędnych komponentów
4. **Audytuj dostęp do sekretów**

### Bezpieczeństwo przechowywania {#storage-security}

1. **Regularne kopie zapasowe** zaszyfrowanego magazynu sekretów
2. **Bezpieczne przechowywanie kopii zapasowych**
3. **Rotacja kluczy** dla długowiecznych sekretów
4. **Monitorowanie dostępu**

## Kopie zapasowe i odzyskiwanie {#backup-and-recovery}

### Ręczna kopia zapasowa {#manual-backup}

```bash
# Backup encrypted secrets
cp -r ~/.xec/secrets/ ~/backups/xec-secrets-$(date +%Y%m%d)

# Export for migration (WARNING: plain text)
xec secrets export > secrets-backup.json
```

### Odzyskiwanie {#recovery}

```bash
# Restore from backup
cp -r ~/backups/xec-secrets-20231201/ ~/.xec/secrets/

# Import from export
xec secrets import -f secrets-backup.json
```

## Migracja między systemami {#migration-between-systems}

### Eksport ze źródła {#export-from-source}

```bash
# On source system
xec secrets export -f json > secrets.json
```

### Import na cel {#import-to-target}

```bash
# On target system
xec secrets import -f secrets.json

# Or via stdin
cat secrets.json | xec secrets import
```

## Rozwiązywanie problemów {#troubleshooting}

### Typowe problemy {#common-issues}

**Błędy „Permission denied”:**
```bash
# Fix permissions
chmod 700 ~/.xec/secrets/
chmod 600 ~/.xec/secrets/*
```

**Błędy „Secret not found”:**
```bash
# List available secrets
xec secrets list

# Check secret name spelling
xec secrets list | grep -i "partial_name"
```

**Błędy „Decryption failed”:**
- Oznacza uszkodzony magazyn sekretów lub błędny klucz szyfrowania
- Przywróć dane z kopii zapasowej, jeśli jest dostępna
- W razie potrzeby utwórz sekrety ponownie

### Tryb debugowania {#debug-mode}

```bash
# Enable debug logging
export XEC_DEBUG=secrets
xec secrets list
```

## Kwestie wydajności {#performance-considerations}

- **Buforowanie (Caching)**: Ze względów bezpieczeństwa sekrety nie są domyślnie buforowane
- **Operacje wsadowe**: Używaj importu/eksportu dla wielu sekretów naraz
- **Pamięć sieciowa**: Unikaj sieciowych systemów plików do przechowywania sekretów
- **Wyprowadzanie klucza**: Pierwszy dostęp może być wolniejszy z powodu funkcji PBKDF2

## Powiązane polecenia {#related-commands}

- [config](config.md) - Zarządzanie konfiguracją z referencjami do sekretów
- [run](run.md) - Wykonywanie skryptów z dostępem do sekretów
- [inspect](inspect.md) - Inspekcja konfiguracji (sekrety są maskowane)

## Konfiguracja {#configuration}

Zachowanie sekretów można skonfigurować w pliku `.xec/config.yaml`:

```yaml
secrets:
  provider: file  # file, keyring, vault
  
  # File provider settings
  file:
    directory: ~/.xec/secrets
    
  # Keyring provider settings
  keyring:
    service: xec
    
  # Vault provider settings
  vault:
    address: https://vault.example.com
    path: secret/xec
```

## Kody wyjścia {#exit-codes}

- `0` - Sukces
- `1` - Błąd ogólny
- `2` - Nieprawidłowe argumenty
- `3` - Nie znaleziono sekretu
- `4` - Błąd szyfrowania/deszyfrowania
- `5` - Błąd uprawnień
