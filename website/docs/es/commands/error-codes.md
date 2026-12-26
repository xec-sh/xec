---
title: "Códigos de error"
description: "Los códigos mediante los cuales se puede identificar un fallo"
slug: "/es/docs/commands/error-codes"
locale: "es"
canonicalId: "commands/error-codes"
canonicalSha256: "f1389dd64216a4cb"
---

# Códigos de error {#error-codes}

Cada fallo incluye un `code`. Es la parte sobre la que debe coincidir un script o un agente:
el mensaje está escrito para una persona y puede reformularse; el código es una promesa.

```bash
xec on hosts.web-1 "systemctl restart nginx" -o json
```

```json
{
  "error": true,
  "code": "CONNECTION_FAILED",
  "message": "…",
  "type": "EnhancedConnectionError"
}
```

El documento de error se envía a **stderr**, y stdout permanece vacío en caso de fallo,
de modo que un llamador que redirija stdout a un archivo nunca encuentre medio diagnóstico
en su interior.

## Por qué palabras y no números {#why-words-and-not-numbers}

`XE0417` necesitaría tener esta página abierta en otra ventana para significar algo.
`CONNECTION_FAILED` no. Los códigos se leen con mucha más frecuencia de la que se
consultan, y renombrar los legibles a números rompería cada
comparador ya escrito contra ellos a cambio de nada.

Los números de error del sistema — `ENOENT`, `EACCES`, `ECONNREFUSED`, `ETIMEDOUT` —
se transmiten sin cambios en lugar de traducirse. Ya son un
vocabulario que todo operador y todo lenguaje conoce.

## Los códigos {#the-codes}

| Código | Significado |
|---|---|
| `USER_ERROR` | Se le pidió al comando hacer algo que no puede; el mensaje cuenta toda la historia. |
| `VALIDATION_ERROR` | Una opción o argumento no tenía la forma que acepta el comando. |
| `CONFIG_ERROR` | Falta la configuración del proyecto, no es legible o describe algo imposible. |
| `RESOURCE_NOT_FOUND` | Un destino, tarea o archivo nombrado no existe. |
| `COMMAND_FAILED` | El comando se ejecutó en el destino y salió con código distinto de cero. |
| `TIMEOUT_ERROR` | El comando seguía ejecutándose cuando se agotó su tiempo. |
| `MAX_BUFFER_EXCEEDED` | El comando produjo más salida de la que permite el búfer; transmítela en flujo continuo en su lugar. |
| `OPERATION_FAILED` | Una operación que esta herramienta realiza por sí misma — una copia, una transferencia — no se completó. |
| `CONNECTION_FAILED` | No se pudo alcanzar el destino o rechazó la conexión. |
| `ADAPTER_ERROR` | El adaptador para este tipo de destino no pudo llevar a cabo la solicitud. |
| `DOCKER_ERROR` | Docker rechazó la operación o el daemon no está accesible. |
| `KUBERNETES_ERROR` | El clúster rechazó la operación o kubectl no pudo alcanzarlo. |
| `NETWORK_ERROR` | Una operación de red falló por una razón que el adaptador no pudo clasificar. |
| `CONTEXT_ERROR` | El destino nombra un contexto de clúster o kubeconfig que no existe. |
| `TASK_ERROR` | Una tarea configurada falló o está definida de una forma que no puede ejecutarse. |
| `RECIPE_ERROR` | Una receta falló o está definida de una forma que no puede ejecutarse. |
| `MODULE_ERROR` | No se pudo cargar un script o módulo. |
| `FILESYSTEM_ERROR` | Una operación de archivo falló por una razón sin un código más específico. |
| `SECRET_NOT_FOUND` | No hay ningún secreto almacenado con ese nombre. |
| `GET_ERROR` | El secreto existe pero no pudo leerse del almacén. |
| `SET_ERROR` | El secreto no pudo escribirse en el almacén. |
| `DELETE_ERROR` | El secreto no pudo eliminarse del almacén. |
| `LIST_ERROR` | No se pudo enumerar el almacén. |
| `DECRYPTION_FAILED` | Se encontró el registro pero no pudo descifrarse; la frase de contraseña o la máquina difiere. |
| `STORAGE_ACCESS_ERROR` | El directorio del almacén de secretos no puede leerse ni escribirse. |
| `GIT_OPERATION_FAILED` | El proveedor de secretos git no pudo completar una operación de git. |
| `TEAM_MEMBER_NOT_FOUND` | No hay ningún miembro del equipo registrado con ese nombre. |
| `UNKNOWN_ERROR` | No se reconoció el fallo; el mensaje y, con --verbose, la traza de pila es todo lo que hay. |
## Códigos de salida {#exit-codes}

El código identifica *qué* falló; el estado de salida solo indica si
algo falló. Están separados a propósito — un shell puede actuar sobre uno y
un programa sobre el otro.

- `0`: éxito.
- Se preserva el estado de salida válido distinto de cero de un comando hijo cuando la operación
  expone ese fallo, incluida la ejecución `on`/`in` en un solo destino.
- Los errores tipados de Ops se asignan a `2`–`9`; los errores del sistema de archivos se asignan a `10`–`13`.
- `130` / `143`: cancelación por `SIGINT` / `SIGTERM` tras la limpieza.
- `1`: un fallo sin otra clasificación.

Consulta el [mapeo completo](cli-reference.md#exit-codes). Los identificadores de error y los
códigos de salida de proceso son contratos separados; `KUBERNETES_ERROR`, por ejemplo, no es
en sí mismo un estado numérico.

## Añadir un código {#adding-a-code}

Un código es una promesa, por lo que la lista está fijada: `error-codes.test.ts` falla si
se elimina uno, si dos códigos describen la misma idea o si el código fuente
emite un código que el catálogo no describe. Un código que un llamador puede ver es
uno sobre el que puede coincidir.
