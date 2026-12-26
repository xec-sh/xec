---
title: "Comparación con ssh2"
description: "Comparación basada en evidencia entre @xec-sh/ssh y ssh2 1.17.0, incluidas correcciones de seguridad, cambios de API y límites intencionales."
slug: "/es/docs/ssh/comparison"
locale: "es"
canonicalId: "ssh/comparison"
canonicalSha256: "9d5d07f6483f149a"
---

# Comparación con ssh2 {#compared-with-ssh2}

`@xec-sh/ssh` deriva su implementación privada en el cable de red de
[ssh2 1.17.0](https://github.com/mscdex/ssh2/tree/v1.17.0).
Combina ese linaje de protocolo con los mecanismos de conexión, confianza, transmisión y
propiedad mantenidos anteriormente dentro de Xec Core. El cliente de alto nivel también
conserva la atribución MIT por su [linaje node-ssh](https://github.com/steelbrain/node-ssh).

La comparación siguiente concierne a esa versión publicada fijada del proyecto original y al código en desarrollo
0.13.0 de Xec. No afirma que el proyecto original esté abandonado, que cada confirmación posterior
del proyecto original tenga los mismos defectos ni que Xec sea un reemplazo directo.
[PROVENANCE.json](https://github.com/xec-sh/xec/blob/main/packages/ssh/PROVENANCE.json)
registra el origen y el linaje de parches revisados; los avisos originales permanecen en el paquete.

## Diferencias arquitectónicas {#architectural-differences}

| Aspecto | ssh2 1.17.0 | @xec-sh/ssh |
| --- | --- | --- |
| Alcance | Cliente, servidor y agentes auxiliares | Conexiones de cliente, canales, SFTP, agrupación en pool y reenvío |
| API pública | API de transporte basada en eventos/callbacks; declaraciones TypeScript externas | ESM, contratos TypeScript propios, operaciones con Promise y flujos tipados |
| Confianza en el host | El llamador proporciona la política de verificación | `known_hosts` estricto por defecto; fijación explícita o verificador personalizado |
| Conexiones | El llamador gestiona la reutilización y el retiro | Concesiones, reservas de capacidad, confianza actual e identidad de clave |
| Efectos remotos | La aplicación interpreta eventos de transporte | Resultados desconocidos explícitos; sin reintento automático de comandos |
| Distribución criptográfica | Enlaces nativos opcionales y rutas en JavaScript | Criptografía del entorno de ejecución; derivación propia de claves OpenSSH; sin complemento ni compilación al instalar |
| Algoritmos | Incluye algoritmos de compatibilidad y compresión | Política estrecha verificada por capacidades; consulta [negociación](./security.md#negotiation) |
| Integración | Los consumidores construyen su propia capa de propiedad | Core delega la mecánica SSH al mismo paquete independiente |

El proyecto original ya ofrece multiplexación SSH real, PTY, SFTP, reenvío y
contrapresión. Esas capacidades se heredan y adaptan, no son invenciones de
esta bifurcación. El cambio radica en su propiedad, política soportada, contrato público y
cualificación. Consulta la [API](https://github.com/mscdex/ssh2/tree/v1.17.0#api) del proyecto original
y su [implementación criptográfica](https://github.com/mscdex/ssh2/blob/v1.17.0/lib/protocol/crypto.js).

## Correcciones concretas y comprobaciones {#concrete-fixes-and-checks}

Los siguientes casos tienen oráculos de regresión específicos. Un informe del proyecto original es
contexto; una comprobación aprobada debe ejercitar la implementación real del candidato.

| Límite | Fallo abordado | Comportamiento requerido |
| --- | --- | --- |
| Apertura de canal | Un tamaño de paquete cero puede impedir el progreso del envío ([1504](https://github.com/mscdex/ssh2/issues/1504)) | Rechazar los parámetros de canal inválidos del par |
| Crédito de recepción | El exceso de datos puede llevar una ventana a valores negativos ([1505](https://github.com/mscdex/ssh2/issues/1505)) | Rechazar los bytes excedentes antes de la entrega; preservar el crédito válido |
| Crédito de envío | El ajuste de ventana puede desbordar el rango del protocolo | Rechazar el desbordamiento; no inflar el crédito utilizable |
| Escrituras estacionadas | Cerrar un canal puede dejar un escritor en cola sin resolver ([1509](https://github.com/mscdex/ssh2/pull/1509)) | Liquidar las escrituras propias al cierre terminal |
| Cifrado de paquetes | Escrituras anidadas pueden reutilizar estado mutable de nonce ([1523](https://github.com/mscdex/ssh2/pull/1523)) | Reservar estado de nonce/contador antes de los callbacks |
| Cierre SFTP | El cierre iniciado por el servidor puede carecer de acuse de recibo ([1522](https://github.com/mscdex/ssh2/issues/1522)) | Responder una vez y liquidar las operaciones pendientes |
| Flujos SFTP | OPEN/CLOSE pendientes y la cancelación pueden dejar manejadores sin resolver | Preservar el acuse de recibo y la propiedad de limpieza |
| Confianza en el host | Decisiones en caché, entradas revocadas y condiciones de carrera en el primer uso | Observar la revocación actual; serializar y confirmar las escrituras de primer uso |
| Patrones de host | Expresiones regulares con retroceso pueden monopolizar la CPU | Coincidencia de comodines acotada |
| Decodificación de claves | Texto con formato similar a PEM puede confundirse con una clave válida | Decodificar y validar el material de clave real |
| Firma con agente | Tramas sobredimensionadas o algoritmos devueltos discordantes | Acotar la entrada y validar el contrato de firma |
| Despacho | Una finalización perdida puede confundirse con un fallo seguro | Reportar resultado desconocido y prohibir el reintento ciego |

No todas las filas corresponden a defectos del proyecto original. La confianza en el host, las concesiones de conexión, el acceso a archivos de clave
y la clasificación de resultados también corrigen o consolidan el antiguo envoltorio de Xec.
Esta distinción importa al evaluar tanto la procedencia como el impacto.

## Cambios de compatibilidad intencionales {#intentional-compatibility-changes}

El paquete no tiene `Server`, `HTTPAgent`, `HTTPSAgent`, puente Pageant ni
puente Cygwin públicos. No conserva ramas antiguas de compatibilidad con Node, PuTTY PPK,
firmas SHA1, DSA, CBC/RC4 ni compresión. No hay ninguna ruta de importación pública hacia
el motor de transporte en el cable.

Algunos archivos privados de protocolo del proyecto original permanecen en JavaScript; las declaraciones de la API pública
se mantienen en TypeScript. El paquete no se describe como una reescritura completa
en TypeScript. No tiene dependencias npm externas en tiempo de ejecución. Las firmas nativas
IEEE-P1363 eliminan la dependencia de ASN.1; la implementación estrecha y atribuida de bcrypt para OpenSSH
usa SHA512 nativo en lugar de TweetNaCl. El código heredado
permanece documentado en los archivos de licencia y procedencia.

Un servidor que requiera un algoritmo eliminado falla en la negociación. Corrige la política de ese servidor
o selecciona otro cliente aprobado explícitamente; no hay respaldo silencioso
de compatibilidad.

## Migración de una aplicación {#migrating-an-application}

| Uso anterior | API actual |
| --- | --- |
| `new ssh2.Client()` y callback `ready` | `await new SSHClient().connect(config)` |
| `NodeSSH` de Xec desde `@xec-sh/core/ssh` | `SSHClient` desde `@xec-sh/ssh` |
| `execCommand(command)` | `exec(command, options)` |
| `cwd` de bajo nivel o concatenación de argv | Core `$.ssh(target).cd(path)` y plantillas etiquetadas |
| Manejador de transporte sin procesar | Métodos tipados de canal/subsistema/reenvío |
| Mapa de conexiones por aplicación | `SSHConnectionPool` y concesiones explícitas |
| Parche pnpm solo en la raíz | Código fuente propio y el archivo SSH publicado normal |
| Éxito inferido tras desconexión | Inspeccionar el resultado, reconciliar el estado remoto y luego decidir |

Los verificadores de host personalizados reciben bytes de clave sin procesar y devuelven un booleano o una Promise.
Se eliminan la selección de hash y las sobrecargas de callback de transporte. No traslades
`hostVerifier: () => true` por comodidad: aprovisiona hosts conocidos o una
fijación verificada de forma independiente.

No se afirma ninguna superioridad en rendimiento o inicio sin mediciones
comparables. Menos capas de propiedad y ninguna compilación nativa al instalar son
cambios estructurales; la latencia real depende del entorno de ejecución, el servidor y la carga de trabajo.

## Límites de verificación {#verification-boundaries}

El código fuente incluye pruebas nativas de criptografía/claves/agente/protocolo, un fixture independiente de servidor ssh2,
regresiones de conexión y cancelación, y una puerta de consumidor empaquetado. Esta última debe instalar los archivos exactos de Core y SSH que se están publicando,
en lugar de volver a empaquetar una variante no cualificada.

Las comprobaciones de interoperabilidad en tiempo de ejecución y las pruebas de código fuente no reemplazan la CI en Linux/Windows
ni la aceptación del artefacto instalado. Una puerta de lanzamiento exitosa cualifica esos
bytes y escenarios exactos, no cada par posible ni una flota de producción.

## Ver también {#see-also}

- [Biblioteca SSH](./overview.md)
- [Confianza y criptografía](./security.md)
- [Canales y archivos](./channels-and-files.md)
- [Lanzamientos verificados](../ops/release.md)
