---
title: "Confianza y criptografía en SSH"
description: "Comprenda la autenticación de hosts, los algoritmos nativos, la decodificación acotada de claves y los límites de la limpieza local."
slug: "/es/docs/ssh/security"
locale: "es"
canonicalId: "ssh/security"
canonicalSha256: "86b0473980dfb158"
---

# Confianza y criptografía en SSH {#ssh-trust-and-cryptography}

El cifrado SSH autentica un servidor solo cuando su clave se comprueba frente a una
fuente de confianza. El cliente aplica por defecto una verificación estricta de host; conectarse
a un servidor desconocido produce un error.

Esta página describe la implementación publicada en la versión 0.13.0. Es un contrato
técnico y una guía de revisión, no una declaración de certificación de seguridad independiente.

## Confianza del host {#host-trust}

| Política | Comportamiento |
| --- | --- |
| `strict`, la predeterminada | Exige una clave de confianza coincidente existente |
| `accept-new` | Registra una clave previamente desconocida; rechaza una clave cambiada o revocada |
| `off` | Desactiva explícitamente la autenticación del host |
| `expectedHostFingerprint` | Exige una fijación SHA256 verificada de forma independiente |
| `hostVerifier` | Delega la decisión a un verificador explícito que devuelva un booleano o una promesa |

No se pueden combinar una fijación y un verificador personalizado. Cualquiera de los dos sustituye
la decisión de `known_hosts` para esa conexión; tampoco consulta ese archivo para comprobar
revocaciones. Un verificador personalizado debe devolver exactamente `true` para aceptar la clave.
Trate `accept-new` como confianza en el primer uso, no como verificación independiente. Ni una
conexión exitosa ni `SSHClient.probeHostKey` establecen la autenticidad de una huella observada.
`off` solo es apropiado para un fixture desechable no autenticado de forma intencionada.

El archivo de confianza predeterminado es `~/.ssh/known_hosts`; establezca `knownHostsPath` para usar
un archivo propiedad de la aplicación. Se reconocen entradas de host de OpenSSH en texto plano y
con hash, patrones de nombres de host, negaciones y entradas `@revoked`. La revocación prevalece
sobre una entrada permitida que de otro modo coincidiría. Los nombres de host DNS se comparan sin
distinguir entre mayúsculas y minúsculas. Los certificados de host y `@cert-authority` no reciben confianza implícita.

Cada verificación lee el archivo actual. Un pool revalida una conexión antes de conceder un nuevo
préstamo. Cambiar la confianza no termina de forma remota las operaciones existentes; la aplicación
debe decidir cómo retirar las sesiones que ya están activas.

### Escrituras en el primer uso {#first-use-writes}

Un escritor `accept-new` toma la propiedad de `<knownHostsPath>.xec-lock`, vuelve a leer el archivo de
confianza, añade su decisión y sincroniza el archivo. Otros verificadores rechazan la confianza
mientras esa actualización esté activa o sin resolver. Un resultado perdido de escritura, sincronización
o cierre conserva el bloqueo e informa `EHOSTKEYSTORE`; ninguna heurística de TTL o PID lo roba.

Conserve el archivo sin resolver y el bloqueo como evidencia. Una vía segura de recuperación consiste
en preparar un archivo de confianza independiente con claves verificadas por separado y luego
seleccionarlo explícitamente con `knownHostsPath`. Reutilizar el archivo original requiere comprobar
que su escritor se haya detenido y conciliar la entrada incierta antes de liberar ese bloqueo exacto.
La biblioteca no tiene una API automática de desbloqueo o conciliación. Otro software que escriba en
el mismo archivo debe coordinarse por separado; el bloqueo de Xec no es una transacción a nivel de todo el sistema de archivos.

## Claves y firma {#keys-and-signing}

Las claves privadas se decodifican; no se aceptan simplemente porque su texto se parezca a PEM.
El análisis asimétrico, la firma y la verificación PEM utilizan criptografía nativa `KeyObject`.
Las entradas públicas aceptan PEM sin cifrar, contenedores de clave privada OpenSSH, líneas de clave
pública OpenSSH y blobs binarios de clave pública SSH; una entrada DER arbitraria no es un formato de
clave admitido. Los contenedores OpenSSH tienen longitudes de campo acotadas y una sola clave privada;
sus partes pública y privada deben coincidir.

Los formatos PKCS8 cifrados y PEM cifrados heredados se rechazan antes del análisis nativo de claves:
su trabajo de KDF incrustado no está acotado por la API del entorno de ejecución. Use un contenedor
OpenSSH cifrado dentro de los límites siguientes, o un agente SSH que gestione el desbloqueo de claves.
PEM acepta un único sobre coincidente de clave pública/privada y nunca reenvía una frase de paso al
análisis nativo. Reetiquetar datos cifrados no habilita el descifrado nativo. La misma política se
aplica a la validación, los archivos de clave y la autenticación, incluidos los manejadores de autenticación personalizados.

Las claves admitidas son Ed25519, RSA de 2048–8192 bits y ECDSA P-256/P-384/P-521.
La entrada de clave está limitada a 1 MiB. Los contenedores OpenSSH cifrados acotan además las frases
de paso, la sal y el trabajo de bcrypt: 1024 bytes, 16–64 bytes y como máximo 64 rondas,
respectivamente. Las claves fuera de estos límites fallan explícitamente. La derivación de claves bcrypt
de OpenSSH utiliza una implementación propia y atribuida con SHA512 nativo y vectores de prueba
publicados: la criptografía nativa del entorno de ejecución no expone esa primitiva de contenedor. No
se carga ningún paquete criptográfico externo ni implementación SHA en JavaScript.

La firma y verificación ECDSA utilizan firmas nativas IEEE-P1363. Los métodos `sign`/`verify` de una
clave analizada utilizan `r || s` de ancho fijo: 64, 96 o 132 bytes para P-256, P-384 o P-521. El
protocolo convierte esto una sola vez hacia/desde enteros SSH canónicos. Las respuestas del agente usan
el formato de transmisión SSH declarado; el cliente no deduce el formato a partir del primer byte de la firma.

Los sockets de agente y el contrato tipado `SSHAgent` admiten la firma externa. El cliente de socket
integrado limita las tramas a 1 MiB, las identidades a 256 y cada solicitud de socket a diez segundos;
el algoritmo de firma devuelto debe coincidir con la solicitud. `SSHAgent` es una interfaz de devolución
de llamada implementada por la aplicación, no un constructor público. Los firmantes personalizados
gestionan sus propias devoluciones de llamada y la política de hash solicitada; el reenvío de agente
requiere además su implementación opcional de `getStream`. Los puentes Pageant/Cygwin y el análisis PPK
de PuTTY no forman parte de este cliente. Una comprobación de modo POSIX en Windows no puede demostrar
la seguridad de ACL; `checkKeyFilePermissions` informa de esa limitación.

## Negociación {#negotiation}

| Capa | Política |
| --- | --- |
| Intercambio de claves | Curve25519-SHA256; ECDH P-256/P-384/P-521; DH fijo group14-SHA256/group16-SHA512 cuando esté disponible |
| Firmas de host | Ed25519, ECDSA y RSA-SHA256/SHA512 |
| Cifrado de paquetes | AES-128-GCM y AES-256-GCM |
| Cifrado de paquetes opcional | OpenSSH ChaCha20-Poly1305 solo tras una comprobación nativa de capacidad y respuesta conocida |
| Compresión | `none` |

El cliente no ofrece firmas SHA1, DSA, CBC, RC4, AES-CTR negociado ni compresión zlib.
AES-CTR puede seguir usándose para decodificar un contenedor de clave cifrado; no se ofrece como
cifrado de transporte. Las entradas con hash en `known_hosts` de OpenSSH usan su formato especificado
HMAC-SHA1 para búsqueda local de nombres de host, no como firma de red.

OpenSSH ChaCha20-Poly1305 tiene reglas de entramado y nonce distintas a las de IETF ChaCha20-Poly1305.
La implementación requiere ChaCha20 y Poly1305 nativos en bruto; no sustituye la API AEAD de IETF ni
recurre a una implementación alternativa en JavaScript. Por ello, su disponibilidad varía según el entorno
de ejecución. AES-GCM sigue siendo la ruta habitual.

Los paquetes se autentican antes de entregarse. Los contadores se reservan antes de que las
devoluciones de llamada puedan provocar escrituras anidadas. Las ventanas de recepción, los tamaños de
paquete de canal y las colas de renovación de clave están acotados. El cliente realiza renovación de
claves basada en tiempo de vida y termina una renovación no reconocida dentro de su plazo límite.

## Alcance de las garantías {#scope-of-the-guarantees}

El cifrado no hace que la salida remota sea fiable ni autoriza su uso como comando, ruta o decisión de
despliegue. Aplique la autorización en la aplicación consumidora. Los acuses de recibo SFTP no
proporcionan una transacción multiarchivo. La pérdida del transporte no demuestra que un comando o una
escritura se haya revertido.

Las pruebas nativas de regresión de protocolo y de pares independientes ejercitan las rutas admitidas.
No demuestran que todo par, proveedor FIPS, sistema operativo o entrada hostil sea seguro. La
[comparación](./comparison.md) separa la funcionalidad heredada, las nuevas políticas, la compatibilidad
eliminada y las comprobaciones concretas de regresión.

## Véase también {#see-also}

- [Conexiones y fallos](./connections.md)
- [Comparación con ssh2](./comparison.md)
- [Criptografía en Node.js](https://nodejs.org/api/crypto.html)
- [Extensiones del protocolo OpenSSH](https://www.openssh.com/specs.html)
