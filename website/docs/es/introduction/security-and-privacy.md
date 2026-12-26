---
title: "Seguridad y privacidad"
description: "Responsabilidad de Xec en cuanto a ejecución, datos, dependencias y gestión de fallos."
slug: "/es/docs/introduction/security-and-privacy"
locale: "es"
canonicalId: "introduction/security-and-privacy"
canonicalSha256: "f18e06d9ec4e3acc"
---

# Seguridad y privacidad {#security-and-privacy}

Xec está diseñado para ingenieros y agentes que operan sistemas donde un destino incorrecto,
una credencial filtrada o un reintento ambiguo pueden tener consecuencias reales. La seguridad y
la privacidad forman parte de su contrato de ejecución, arquitectura de paquetes y proceso de
publicación.

Xec es responsable de su propio código, de los artefactos distribuidos y de su comportamiento. Esto
incluye los destinos de red que selecciona, el código que carga, los datos que escribe o emite,
la autoridad que ejerce y los resultados que informa. Invocar un programa externo
no excusa perder su resultado ni tergiversar sus efectos.

## Control sobre la ejecución y los datos {#control-over-execution-and-data}

| Límite | Responsabilidad de Xec |
| --- | --- |
| Destinos | Ejecutar en el adaptador y destino seleccionados; nunca sustituir por ejecución local tras un fallo remoto. |
| Identidad del host | Verificar hosts SSH de forma predeterminada y exponer identidades cambiadas o desconocidas. |
| Carga de módulos | Mantener local la resolución local. Xec 0.13.0 verifica los grafos de dependencias remotas antes de la ejecución y preserva pines de confianza inmutables bajo escritores concurrentes. |
| Operaciones de red | Hacer explícitos en la operación invocada los destinos remotos, orígenes de módulos, registros y destinos de publicación. |
| Credenciales | Mantener la redacción de diagnósticos separada de las cargas útiles de la aplicación; preservar la carga útil exacta donde la API lo promete. |
| Resultados | Distinguir los resultados completados de los acuses de recibo perdidos, limpiezas fallidas y efectos remotos desconocidos. |
| Publicaciones | Publicar los bytes del archivo aceptado; reanudar la publicación no debe volver a compilarlos. |

El código fuente no contiene ningún recopilador de telemetría operado por Xec ni servicio automático de envío de informes
de uso. Los eventos del motor son hooks orientados a la aplicación: los suscriptores, scripts,
plugins y herramientas invocadas pueden transmitir datos y se ejecutan con la autoridad del llamador.
El sitio web de documentación y los comandos propios de un usuario tienen límites de despliegue
y de datos independientes.

## Las dependencias son parte del producto {#dependencies-are-part-of-the-product}

El objetivo arquitectónico es **cero dependencias de tiempo de ejecución npm de terceros en los
paquetes Xec distribuidos**. Mover una dependencia dentro de un paquete empaquetado (bundle) no cumple ese
objetivo. Las herramientas de desarrollo y cualificación se rastrean por separado; no deben
omitirse de la revisión de la cadena de suministro de la publicación.

Ese objetivo aún no está completamente implementado. El código fuente en desarrollo todavía declara
paquetes de tiempo de ejecución externos:

| Propietario | Paquetes de tiempo de ejecución externos restantes |
| --- | --- |
| Loader | Transformación de TypeScript/JavaScript |
| Ops | Análisis de entorno, ayudantes de sistema de archivos, globbing, YAML, versiones semánticas y validación de esquemas |
| CLI | Análisis de comandos, ayudantes de sistema de archivos, globbing, YAML y validación de esquemas |

Kit y SSH ya no tienen dependencias externas de tiempo de ejecución. Kit es propietario de sus controles de
terminal; SSH utiliza criptografía nativa y es propietario de su decodificación acotada de claves OpenSSH. Core depende del paquete SSH propio. Testing también declara su dependencia peer del
ejecutor de pruebas; no es un componente de ejecución en producción. Los manifiestos de paquetes y el
grafo de dependencias del archivo preparado son autoritativos. Esta tabla describe áreas
de trabajo, no una exención ni una afirmación de que la eliminación de dependencias ya esté completa.

Usa primitivas del entorno de ejecución cuando proporcionen el contrato requerido. Donde sea necesaria una
implementación propia, conserva la procedencia y licencias del código fuente, acota su
alcance y cualifica sus límites de fallo. Copiar o renombrar una biblioteca por sí solo
no establece calidad de propiedad. Los formatos criptográficos deben seguir siendo
interoperables y no deben adquirir algoritmos alternativos más débiles.

## Garantías de agente y operador {#agent-and-operator-guarantees}

Un comando generado por un agente es una entrada no confiable hasta que la aplicación autoriza
la operación. Un valor tipado, un inicio de sesión SSH exitoso o una instrucción del repositorio no
otorga autoridad adicional. Restringe el destino, los argumentos, los artefactos y las
credenciales antes del envío.

Un plazo límite o un socket desconectado no demuestra que una escritura remota se haya deshecho.
Xec debe preservar esa incertidumbre. En la versión publicada 0.13.0, `.nothrow()` permite
inspeccionar un resultado real de comando completado; no fabrica un código de
salida para fallos de transporte o de propiedad. Reconcilia los efectos inciertos antes de
decidir si es seguro reintentar.

Los scripts y plugins de Xec se ejecutan con los privilegios del proceso anfitrión. No son
un límite de aislamiento para código hostil. Los despliegues que requieran confinamiento
deben proporcionar una cuenta, un contenedor o una política del sistema operativo con la autoridad prevista.

## Evidencia y límites {#evidence-and-limits}

Una garantía exigible identifica su alcance, comportamiento predeterminado, comportamiento ante fallos y
prueba. Para SSH, esto incluye pruebas con pares hostiles, cambios de confianza, análisis sintáctico acotado,
cancelación y comprobaciones del par exacto de archivos Core/SSH instalados. Las afirmaciones publicadas
deben describir la versión cualificada, no un cambio en curso del código fuente.

El entorno de ejecución, el sistema operativo y los programas seleccionados por el operador están fuera de la implementación de Xec.
Sus capacidades requeridas son precondiciones explícitas. Dentro de su propio límite,
Xec sigue siendo responsable de validar esas capacidades e informar los fallos
sin ocultarlos.

## Véase también {#see-also}

- [Prácticas de seguridad y manejo de credenciales](../guides/advanced/security.md)
- [Confianza y criptografía de SSH](../ssh/security.md)
- [SSH comparado con ssh2](../ssh/comparison.md)
- [Integridad de módulos remotos](../scripting/basics/typescript-setup.md#remote-module-integrity)
- [Publicaciones verificadas](../ops/release.md)
