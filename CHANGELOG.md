# Historial de versiones de SICORP Ventas

Registro técnico externo a la aplicación. Las versiones publicadas se verifican en [GitHub Releases](https://github.com/AdrianZboss/sicorp-ventas/releases). No se incluyen datos de ventas, credenciales ni información personal.

## 2.4.8 (2026-11-28)

- Analista comercial compartido entre inicio personal, resultados de invitado y estadísticas, para ambas tiendas.
- Conserva el análisis local, sin duplicarlo en Resultados ni modificar permisos.
- Pruebas configuradas con zona horaria Ecuador para fechas comerciales.
- Código Android: 41.

## 2.4.7 (2026-11-28)

- Analista comercial local en Resultados: interpreta unidades de hoy frente a ayer, último registro disponible y referencia destacada.
- Mensajes adaptados al resultado, preguntas comerciales y advertencias de incertidumbre; sin servicios externos, emojis ni seguimiento personal.
- Código Android: 40.

## 2.4.6 (2026-11-28)

- Panel de últimas cinco ventas registradas por tienda, hora de Ecuador, cantidades y medidas cuando están disponibles.
- Las ventas nuevas conservan detalles de productos; registros históricos sin detalles se muestran sin inventar referencias.
- Código Android: 39. Mantiene el acceso invitado de solo lectura.

## 2.4.5 (2026-11-28)

- Microanimaciones compartidas para inicio de sesión, selector de tiendas, navegación, botones, diálogos, catálogo, gráficas y cambio de tema.
- Respeta la preferencia de movimiento reducido del sistema; no cambia permisos, registros ni sincronización.
- Código Android: 38.

## 2.4.4 (2026-11-28)

- Vista invitada centrada en resultados: unidades de hoy, ayer y mes, comparación, evolución, ranking y filtros de período.
- Sustituye el registro visual por un panel de consulta; mantiene las ventas por fecha y el selector de tiendas.
- Conserva el flujo comercial personal y los permisos de servidor. Añade pruebas de interfaz invitada.
- Código Android: 37.

## 2.4.3 — 2026-11-28

- Modo invitado explícito: oculta controles de cantidades, alta, edición, eliminación y restauración de ventas, conservando navegación y fichas de producto.
- Bloquea acciones de modificación en la interfaz y mantiene las restricciones del servidor.
- Prioriza la cuenta invitada si ambas credenciales coinciden.
- Pruebas automatizadas de controles ocultos y permisos del invitado.
- Código Android: 36.

## 2.4.2 — 2026-11-28

- Añade el cierre de sesión directamente en el selector de tiendas para ambas cuentas.
- Reutiliza el flujo de bloqueo seguro, respetando las ventas pendientes y las copias cifradas.
- Prueba automatizada de salida desde el selector sin modificar la copia personal.
- Código Android: 35.

## 2.4.1 — 2026-11-28

- Aclara el error de contraseña local sin conexión y comprueba el bloqueo por inactividad antes de consultar como invitado.
- Añade pruebas automatizadas de acceso comercial por contraseña, consulta de invitado sin alterar la bóveda y panel administrativo.
- Código Android: 34.

## 2.4.0 — 2026-11-28

- Inicio de sesión comercial con una sola contraseña: intenta autenticación personal y, si la clave no corresponde, la cuenta invitada.
- Invitada de solo lectura: servidor impide escritura y subida de evidencias; consulta temporal sin modificar la copia cifrada personal.
- Cuenta personal mantiene registro, corrección, sincronización y datos locales.
- Modo Admin ampliado con ventas por fecha, productos, totales históricos, revisiones y permisos. No se añade seguimiento personal.
- Código Android: 33.

## 2.3.2 — 2026-11-28

- Sustituye la confirmación nativa file:// por un diálogo integrado de transferencia de copia local.
- Permite corregir la clave anterior en el mismo diálogo sin repetir el inicio de sesión.
- Conserva la validación de la cuenta y del espacio comercial, el cifrado y las ventas pendientes.
- Código Android: 32.

## 2.3.1 — 2026-11-28

- Mejor diagnóstico de contraseña incorrecta y límite de intentos de acceso comercial y administrativo.
- Permite volver a vincular una copia local descifrada a una cuenta comercial recreada, previa confirmación y validación del mismo espacio autorizado.
- Conserva la cuenta original, los datos comerciales y las restricciones de administración de solo lectura.
- Código Android: 31.

## 2.3.0 — 2026-11-28

- Cuenta comercial personal independiente, con acceso al mismo espacio de ventas y evidencias que la cuenta original.
- Cuenta original y su contraseña conservadas.
- Modo Admin con contraseña independiente: consulta de totales de tiendas y estado de sincronización, sin permisos de escritura.
- Migración de copia local cifrada mediante confirmación de la clave anterior; reactivación de biometría tras cambio de cuenta.
- Aviso visible de tratamiento de datos comerciales; sin seguimiento personal ni de ubicación.
- Permisos del servidor comprobados mediante pruebas de lectura y escritura revertidas; compilación de prueba Android y pruebas web existentes superadas.
- Código Android: 30.

## 2.2.1 — 2026-11-28

- Nueva bienvenida corporativa y selector de DEPRATI ROTONDA y PYCCA, con unidades de hoy, mes y comparación con ayer.
- Estadísticas independientes por tienda: filtros de mes, 7 días, 30 días y todo el historial; productos, categorías, medidas, días y horas de registro.
- Registro de ventas históricas mediante selector de fecha, accesos Hoy/Ayer y selección de fecha dentro del producto.
- Corrección de fecha de una parte o totalidad de las unidades de una referencia, sin cambiar el total de la tienda ni generar nuevos eventos de registro.
- Validación de fechas en horario de Ecuador, sin fechas futuras; tratamiento de conflictos de sincronización y pruebas de traslado de unidades.
- Android y web comparten los mismos archivos de interfaz; se mantienen el acceso biométrico en Android, la sincronización y la firma existente.
- Historial de versiones en el repositorio; no se añade ninguna pantalla de cambios a la app.
- Código Android: 29. La publicación y firma se comprueban en Releases.

## 2.2.0 — 2026-11-28

- Incorporación de PYCCA, catálogo compartido con marca STYLO y registros separados por tienda.
- Selector multitienda, rendimiento diario y mensual, navegación y estadísticas iniciales.
- Protección de selecciones pendientes, registro atómico de eventos con hora y sincronización de ambas tiendas.
- Acceso biométrico opcional en Android con clave protegida por hardware.

## 2.1.6 — 2026-11-28

- Normalización del nombre DEPRATI en encabezados e informes.

## 2.1.5 — 2026-11-27

- Exclusión del set Deconova no contabilizable de nuevas ventas.
- Preparación de despliegue web en Cloudflare Pages.

## 2.1.4 — 2026-11-27

- Contador opcional del tiempo restante antes del bloqueo por inactividad.

## 2.1.3 — 2026-11-27

- Bloqueo por tiempo transcurrido incluso al dejar Android en segundo plano.
- Corrección del ciclo de vida Android.

## 2.1.2 — 2026-11-27 (cambio de código; sin Release independiente verificado)

- Bloqueo tras cinco minutos de inactividad y cifrado de selección pendiente.

## 2.1.1 — 2026-11-27

- Inicio de sesión corporativo adaptable y persistencia de apariencia.
- Informes WhatsApp compacto C y ejecutivo D.

## 2.1.0 — 2026-11-27

- Acceso por cuenta, ventas locales cifradas sin conexión, renovación de sesión y tarjetas de modelos.
- Pruebas de desbloqueo sin conexión, persistencia y reconexión.

## 2.0.1 — 2026-11-27

- Inicio privado de estilo cyberpunk y teclado numérico móvil.

## 2.0.0 — 2026-11-27

- Interfaz unificada Android/web, sincronización de historial con revisiones y guardado idempotente.
- Panel de evidencias privadas, selector de documentos Android y copia local atómica.

## 1.4.11 — 2026-11-27

- Registro simultáneo de varias medidas y cantidades.

## 1.4.10 — 2026-11-27

- Accesos rápidos según historial de ventas y colores de colección.

## 1.4.9 — 2026-11-27

- Rediseño móvil, filtros directos, navegación y alto contraste.

## 1.4.8 — 2026-11-27

- Actualizaciones públicas firmadas sin autorización OAuth ni códigos.

## 1.4.7 — 2026-11-27

- Detección automática de versiones al abrir la aplicación y actualización con un toque; comprobación en primer plano.

## 1.4.6 — 2026-11-27

- Descarga directa y alternativa en navegador; ajustes de reintentos.

## 1.4.5 — 2026-11-27

- Recuperación automática de autorización ante fallos DNS.

## 1.4.4 — 2026-11-27

- Diagnóstico de conectividad y recuperación de conexión.

## 1.4.3 — 2026-11-27

- Selector claro/oscuro, persistencia y adaptación de barras y avisos.

## 1.4.2 — 2026-11-27

- Actualizador integrado, verificación de firma y permisos de instalación.

## 1.4.1 — 2026-11-27

- Registro por pasos y opciones secundarias plegables.

## 1.4 — 2026-11-27

- Actualizaciones por Internet y acceso al actualizador desde Historial.

Las entradas anteriores se reconstruyeron a partir de commits y Releases existentes. Las fechas corresponden a Ecuador (UTC−5).
