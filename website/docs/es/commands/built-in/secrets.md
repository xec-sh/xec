---
title: "secrets"
description: "Gestiona secretos de forma segura desde la CLI"
slug: "/es/docs/commands/built-in/secrets"
locale: "es"
canonicalId: "commands/built-in/secrets"
canonicalSha256: "4e70e4c993dbedab"
---

# secrets {#secrets}

Gestiona de forma segura secretos y datos de configuración sensibles.

## Sinopsis {#synopsis}

```bash
xec secrets [subcommand] [args...] [options]
xec secret [subcommand] [args...] [options]  # Alias
xec s [subcommand] [args...] [options]       # Short alias
```

## Descripción {#description}

El comando `secrets` proporciona almacenamiento y gestión seguros de datos sensibles como contraseñas, claves de API, tokens y certificados. Los secretos se cifran en reposo y pueden referenciarse en archivos de configuración y scripts.

## Subcomandos {#subcommands}

### set {#set}

Establece el valor de un secreto. En una terminal, el valor se solicita mediante un aviso enmascarado; cuando la entrada estándar (stdin) se recibe por tubería, la entrada canalizada se convierte en el valor (menos un salto de línea final).

```bash
xec secrets set <key> [options]
```

**Opciones:**
- `--value <value>` - Valor del secreto. Visible en la lista de procesos mientras se ejecuta el comando; es preferible usar el aviso interactivo o stdin.

**Ejemplos:**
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

Recupera el valor de un secreto.

```bash
xec secrets get <key>
```

**Ejemplos:**
```bash
# Get secret value (outputs to stdout)
xec secrets get DATABASE_PASSWORD

# Use in scripts
DB_PASS=$(xec secrets get DATABASE_PASSWORD)

# Use in other commands
curl -H "Authorization: Bearer $(xec secrets get API_TOKEN)" https://api.example.com
```

### list {#list}

Lista todas las claves de secretos (los valores nunca se muestran).

```bash
xec secrets list
xec secrets ls  # Alias
```

`-o json` devuelve `{ "secrets": [...], "total": n }`, y funciona tanto en el subcomando como en el grupo: `secrets list -o json` y `secrets -o json list` son la misma solicitud. (Hasta la versión 0.10.2 faltaban todas las opciones estándar aquí: este comando construía su propio analizador y respondía "unknown option" ante `-o`).

**Ejemplos:**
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

Elimina un secreto.

```bash
xec secrets delete <key> [options]
xec secrets rm <key> [options]  # Alias
```

**Opciones:**
- `-f, --force` - Omite la solicitud de confirmación

**Ejemplos:**
```bash
# Delete with confirmation
xec secrets delete OLD_API_KEY

# Force delete without confirmation
xec secrets delete OLD_API_KEY --force
```

### generate {#generate}

Genera un secreto aleatorio.

```bash
xec secrets generate <key> [options]
```

**Opciones:**
- `-l, --length <length>` - Longitud del secreto (predeterminado: 32)
- `-f, --force` - Sobrescribe un secreto existente sin confirmación

**Ejemplos:**
```bash
# Generate 32-character secret
xec secrets generate SESSION_SECRET

# Generate custom length
xec secrets generate API_SECRET -l 64

# Force overwrite existing
xec secrets generate TEMP_TOKEN -l 16 --force
```

### export {#export}

Exporta secretos (ADVERTENCIA: genera texto sin formato).

```bash
xec secrets export [options]
```

**Opciones:**
- `-f, --format <format>` - Formato de salida: json, env (predeterminado: json)
- `--force` - Omite la advertencia de confirmación

**Ejemplos:**
```bash
# Export as JSON (with warning prompt)
xec secrets export

# Export as environment variables
xec secrets export -f env

# Skip confirmation (dangerous!)
xec secrets export --force
```

### import {#import}

Importa secretos desde un archivo o stdin.

```bash
xec secrets import [options]
```

**Opciones:**
- `-f, --file <file>` - Archivo de entrada (usa stdin si no se proporciona)
- `--format <format>` - Formato de entrada: json, env (predeterminado: json)

**Ejemplos:**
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

## Modo interactivo {#interactive-mode}

Cuando se invoca sin argumentos, el comando `secrets` entra en modo interactivo:

```bash
xec secrets
```

El modo interactivo ofrece una interfaz basada en menús para todas las operaciones con secretos, con validaciones y avisos de seguridad mejorados. Requiere una terminal; en una tubería o entorno de CI finaliza con un error indicando los subcomandos que deben usarse en su lugar.

## Uso no interactivo {#non-interactive-use}

Cuando stdout no es una terminal (una tubería, CI, `NO_COLOR`), la salida consta únicamente de líneas simples —sin indicadores de carga, marcos ni colores— para que la sustitución de comandos capture valores limpios:

```bash
VAL=$(xec secrets get API_KEY)       # the value, nothing else
xec secrets list | xargs -n1 echo    # bare keys, one per line
TOKEN=$(xec secrets generate token)  # generated value alone on stdout
```

Los mensajes de estado se envían a stderr. Cualquier operación que requiera confirmación —confirmaciones de `delete` y `export`, o `generate` sobre una clave existente— se rechaza sin `--force` en lugar de quedar bloqueada.

## Almacenamiento de secretos {#secret-storage}

### Cifrado {#encryption}

Los secretos se cifran mediante estándares de la industria:

- **Algoritmo**: AES-256-GCM
- **Derivación de claves**: scrypt, que requiere uso intensivo de memoria y resiste ataques con GPU frente a los que PBKDF2 es vulnerable
- **Sal (Salt)**: única por secreto
- **Vector de inicialización (IV)**: único por secreto

### Ubicación de almacenamiento {#storage-location}

Los secretos pertenecen al proyecto desde el que se utilizan. El almacén se encuentra junto a la configuración:

:::filetree{title="<proyecto>/.xec/secrets/"}
- `.gitignore` — Se escribe en el primer uso; excluye todo el directorio
- `.index.json` — Qué claves existen, no sus valores
- `<sha256>.secret` — Un registro cifrado por clave, con modo 0600
:::
El archivo `.gitignore` está dentro del almacén de forma deliberada. Los secretos residen en el árbol de trabajo, a un solo `git add -A` de ser publicados, y una credencial en el historial de un repositorio no se elimina borrando el archivo después; por ello, el almacén se excluye a sí mismo en lugar de depender de que alguien lo haya previsto antes del primer commit. Si editas ese archivo, se conservan tus cambios.

Un almacén en `~/.xec/secrets/` de una versión anterior no se lee ni se mueve. `xec secrets` lo indica una vez, junto con el comando para copiar lo que necesites:

```bash
cp -R ~/.xec/secrets/. .xec/secrets/
```

### Soporte de proveedores {#provider-support}

Hay tres proveedores implementados:

- **local** (predeterminado): archivos cifrados, como se describió arriba
- **env**: lee desde el entorno del proceso; útil en CI, donde la plataforma ya almacena los secretos
- **git**: registros cifrados confirmados junto con el código, para equipos que los comparten de esa manera

`vault`, `1password`, `aws-secrets` y `dotenv` son nombres reconocidos pero no están implementados. Configurarlo produce un error en lugar de recurrir silenciosamente a `local`, ya que un respaldo silencioso te haría creer que tus valores residen en otro lugar.

## Uso de secretos {#using-secrets}

### En la línea de comandos {#on-the-command-line}

`secret://name` en `--env` lee el valor localmente y lo entrega a través del entorno del proceso remoto:

```bash
xec secrets set pgpw
xec on hosts.db "psql -c '\\dt'" -e PGPASSWORD=secret://pgpw
xec in containers.app "./migrate.sh" -e PGPASSWORD=secret://pgpw
```

Si se escribe literalmente —`-e PGPASSWORD=hunter2`—, el valor queda en el historial del shell, en cualquier registro que repita la invocación y en `ps` en el extremo remoto. Una referencia nunca forma parte de la línea de comandos: SSH, docker y kubectl transmiten el entorno fuera de banda.

El valor también se registra en el enmascarador antes de transmitirse, de modo que se oculta en ecos de comandos, salida en streaming, eventos y mensajes de error incluso si el comando lo imprime:

```console
$ xec in app 'echo "connecting with $PGPASSWORD"' -e PGPASSWORD=secret://pgpw
connecting with [REDACTED]
```

Una referencia a una clave que no existe falla antes de que se ejecute nada en ningún sitio, indicando el nombre de la clave.

## Uso de secretos en la configuración {#using-secrets-in-configuration}

### Interpolación de variables {#variable-interpolation}

Referencia secretos en los archivos de configuración:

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

### Parámetros de tareas {#task-parameters}

Usa secretos en las definiciones de tareas:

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

### Acceso desde scripts {#script-access}

Accede a los secretos desde scripts:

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

## Validación de secretos {#secret-validation}

### Formato de claves {#key-format}

Las claves de secretos deben seguir reglas específicas:

- Comenzar con una letra (A-Z, a-z)
- Contener únicamente letras, números, guiones, puntos y guiones bajos
- Ejemplos: `API_KEY`, `database.password`, `jwt-secret`

### Restricciones de valores {#value-constraints}

- Longitud mínima: 1 carácter
- Longitud máxima: 64KB
- Soporte para datos binarios (codificados en base64)
- Codificación de texto UTF-8

## Formatos de exportación {#export-formats}

### Formato JSON {#json-format}

```json
{
  "DATABASE_PASSWORD": "secret123",
  "API_KEY": "sk-1234567890abcdef",
  "JWT_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\n..."
}
```

### Formato de entorno {#environment-format}

```bash
export SECRET_DATABASE_PASSWORD="secret123"
export SECRET_API_KEY="sk-1234567890abcdef"
export SECRET_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
..."
```

Nota: El formato de entorno antepone `SECRET_` a las claves y las convierte a mayúsculas con guiones bajos.

## Formatos de importación {#import-formats}

### Importación JSON {#json-import}

```bash
# Create secrets.json
{
  "database-password": "secret123",
  "api.key": "sk-1234567890abcdef"
}

# Import
xec secrets import -f secrets.json
```

### Importación de entorno {#environment-import}

```bash
# Create .env file
SECRET_DATABASE_PASSWORD=secret123
SECRET_API_KEY=sk-1234567890abcdef

# Import (strips SECRET_ prefix)
xec secrets import -f .env --format env
```

## Buenas prácticas de seguridad {#security-best-practices}

### Creación de secretos {#secret-creation}

1. **Usa el modo interactivo** para introducir secretos (evita el historial del shell)
2. **Genera secretos aleatorios** siempre que sea posible
3. **Usa nombres descriptivos** que indiquen su propósito
4. **Rota los secretos periódicamente**

```bash
# Good: Interactive input
xec secrets set DATABASE_PASSWORD

# Good: Piped stdin in scripts
printf '%s' "$GENERATED" | xec secrets set DATABASE_PASSWORD

# Bad: Visible in shell history and the process list
xec secrets set DATABASE_PASSWORD --value "secret123"
```

### Uso de secretos {#secret-usage}

1. **Nunca registres valores de secretos** en los logs
2. **Usa variables de entorno** en los procesos
3. **Limita el alcance de los secretos** a los componentes necesarios
4. **Audita el acceso a los secretos**

### Seguridad del almacenamiento {#storage-security}

1. **Realiza copias de seguridad periódicas** del almacén cifrado de secretos
2. **Almacena de forma segura** las copias de seguridad
3. **Rota las claves** para secretos de larga duración
4. **Supervisa el acceso**

## Copia de seguridad y recuperación {#backup-and-recovery}

### Copia de seguridad manual {#manual-backup}

```bash
# Backup encrypted secrets
cp -r ~/.xec/secrets/ ~/backups/xec-secrets-$(date +%Y%m%d)

# Export for migration (WARNING: plain text)
xec secrets export > secrets-backup.json
```

### Recuperación {#recovery}

```bash
# Restore from backup
cp -r ~/backups/xec-secrets-20231201/ ~/.xec/secrets/

# Import from export
xec secrets import -f secrets-backup.json
```

## Migración entre sistemas {#migration-between-systems}

### Exportar desde el origen {#export-from-source}

```bash
# On source system
xec secrets export -f json > secrets.json
```

### Importar al destino {#import-to-target}

```bash
# On target system
xec secrets import -f secrets.json

# Or via stdin
cat secrets.json | xec secrets import
```

## Solución de problemas {#troubleshooting}

### Problemas comunes {#common-issues}

**Errores de "Permission denied":**
```bash
# Fix permissions
chmod 700 ~/.xec/secrets/
chmod 600 ~/.xec/secrets/*
```

**Errores de "Secret not found":**
```bash
# List available secrets
xec secrets list

# Check secret name spelling
xec secrets list | grep -i "partial_name"
```

**Errores de "Decryption failed":**
- Indica un almacén de secretos dañado o una clave de cifrado incorrecta
- Restaura desde una copia de seguridad si está disponible
- Vuelve a crear los secretos si es necesario

### Modo de depuración {#debug-mode}

```bash
# Enable debug logging
export XEC_DEBUG=secrets
xec secrets list
```

## Consideraciones de rendimiento {#performance-considerations}

- **Almacenamiento en caché**: Los secretos no se almacenan en caché por defecto por seguridad
- **Operaciones por lotes**: Importa y exporta múltiples secretos a la vez
- **Almacenamiento en red**: Evita sistemas de archivos en red para almacenar secretos
- **Derivación de claves**: El primer acceso puede ser más lento debido a PBKDF2

## Comandos relacionados {#related-commands}

- [config](config.md) - Gestiona la configuración con referencias a secretos
- [run](run.md) - Ejecuta scripts con acceso a secretos
- [inspect](inspect.md) - Inspecciona la configuración (los secretos se enmascaran)

## Configuración {#configuration}

El comportamiento de los secretos se puede configurar en `.xec/config.yaml`:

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

## Códigos de salida {#exit-codes}

- `0` - Éxito
- `1` - Error general
- `2` - Argumentos no válidos
- `3` - Secreto no encontrado
- `4` - Error de cifrado o descifrado
- `5` - Error de permisos
