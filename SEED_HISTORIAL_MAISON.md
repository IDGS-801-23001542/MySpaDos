# MySpa2 — Datos de demostración, noviembre/diciembre 2026

Actualización aditiva compatible con la V5. No modifica el seed original, frontend, servidor, `.env`, dependencias ni contraseñas originales. Los datos son ficticios para demostración académica; no representan operaciones reales.

## Antes de borrar

1. Guarda tu código en Git. Git NO respalda MongoDB.
2. Si hay datos o fotos que necesitas conservar, realiza una copia de la base `myspa2` de Atlas (por ejemplo, `mongodump` con tu URI y `--db myspa2`). No compartas la URI ni la guardes en Git. No ejecutes el reset si hay información real que necesites conservar.
3. Detén el servidor y el cliente (`Ctrl+C`) y otras instancias conectadas a la base. Confirma que `.env` apunta al clúster de demostración, no al de producción. El servidor usa el nombre fijo `myspa2`.
4. Descomprime el ZIP en la raíz de MySpa2. No reemplaza archivos existentes.

## Simular sin conectarse a MongoDB

```sh
npm run seed:check
node --test tests/demo-history.test.mjs
npm test
```

La prueba utiliza el catálogo original simulado y una fecha fija de referencia del 2 de diciembre de 2026. No accede a MongoDB ni requiere las dependencias de la API.

## Borrar las pruebas manuales y poblar la base

Ejecuta los siguientes comandos, uno a la vez, desde la raíz del proyecto. Comprueba que cada uno termine correctamente antes de pasar al siguiente.

```sh
npm run seed -- --reset --confirm-reset=MYSPA2
node scripts/seed-history.mjs --apply --confirm-demo=MYSPA2
npm run dev
```

El primer comando es el reset original del proyecto. Vacía las colecciones de esta aplicación en `myspa2`, incluidas cuentas, sesiones, reservaciones, servicios, inventario, catálogos y archivos multimedia subidos. No hace dropDatabase, ni borra otras bases del clúster. A continuación recrea sus cuentas y catálogos originales. Las imágenes estáticas de salas del proyecto permanecen en disco; los avatares que habías subido a MongoDB se pierden. Todas las sesiones anteriores quedan inválidas. Tendrás que iniciar sesión otra vez.

El segundo comando valida que la base esté recién inicializada con los 8 usuarios, 3 reservaciones, 1 servicio y catálogos del seed original. Si encuentra datos adicionales, sesiones activas o un historial extendido, se detiene sin borrar nada. Sustituye las tres reservaciones y el servicio iniciales por un historial consistente y añade los nuevos perfiles y existencias. Esta ampliación se aplica dentro de una sola transacción de MongoDB. El reset original y la ampliación son dos operaciones separadas: si falla la segunda, no se revierte el reset anterior. No reinicies repetidamente si el mensaje indica que ya existe el historial.

No ejecutes `npm run seed` por sí solo después de la ampliación: el seed original podría volver a insertar sus tres citas de demostración. Para regenerar toda la demostración, repite ambos comandos, con respaldo previo si corresponde.

## Contenido de la demostración

- Actividad a partir del 1 de noviembre de 2026; citas futuras hasta el 31 de diciembre (si se ejecuta a fines de diciembre/enero, el horizonte se amplía a 21 días). El estado depende de la hora de León al ejecutar la carga. El generador acepta ejecuciones hasta el 31 de enero de 2027.
- 3 sucursales, 7 salas, 7 horarios, 12 productos, 8 tratamientos originales.
- 24 clientes (4 originales + 20 nuevos) y 10 perfiles de personal (1 administrador, 9 empleados).
- 14 reservaciones destacadas del titular original (usuario `jeypeeh`): citas pasadas, cancelada, pendiente de confirmar y futuras, varias con Isabel como segunda asistente en salas de capacidad 2. Los acompañantes no necesitan cuenta ni teléfono.
- Cada cita atendida tiene un servicio único por `reservationId`, tratamientos por asistente (`guestIndex`, `guestName`), empleado activo de la sucursal, productos, cantidades y costos exactos. Algunas aplicaciones incluyen tratamientos adicionales respecto a la solicitud.
- Citas pendientes, canceladas, no asistidas y atendidas. Ausencias históricas confirmadas manualmente y algunas citas pendientes vencidas para probar la revisión de asistencia.
- Stock de consumibles ajustado por uso; las piedras calientes conservan su stock porque son reutilizables. Entradas iniciales de inventario y alertas de reposición. Los costos son de insumos, no ingresos.
- No hay correos salientes ni llamadas a los endpoints de notificación.

### Acceso

Las cuentas originales usan las contraseñas de prueba que ya están en tu `scripts/seed.mjs`. No se copian al ZIP. Las nuevas cuentas tienen nombres `demo.cliente01` a `demo.cliente20` y `demo.personal1` a `demo.personal6`; usan una contraseña común aleatoria que el script muestra solo al finalizar. No publiques esa contraseña ni la salida de la terminal. Opcionalmente define `MYSPA_DEMO_PASSWORD` en el entorno del proceso (no es necesario modificar `.env`). Los correos nuevos son ficticios bajo `myspa.example`.

### Resultado de la simulación del 2 de diciembre de 2026 a las 00:16 en León

296 reservaciones: 139 atendidas, 109 pendientes, 33 canceladas y 15 no asistidas. 139 servicios, $47,980.00 de costos de insumos, 2 productos con stock de 5 o menos. Los resultados pueden cambiar según el momento de ejecución. El día de hoy, si se ejecuta antes de la apertura, solo contiene citas futuras o canceladas; no se simula que un servicio ya ocurrió cuando todavía no ha llegado su horario. La comparación de últimos 30 días con el periodo previo tiene poca actividad previa porque el negocio ficticio comienza el 1 de noviembre.

## Comprobaciones y límites

- 26 pruebas originales + 3 nuevas = 29 aprobadas.
- Verificación de sintaxis de ambos scripts nuevos.
- Pruebas de unicidad de horarios y servicios, capacidades, relaciones, asignación de empleados, cantidades, costos, inventario, series temporales por sucursal y citas destacadas.
- No se ha ejecutado el reset ni la ampliación contra Atlas. El entorno de trabajo no contiene una instalación completa de las dependencias del servidor y no se solicitó acceso directo a MongoDB. La operación en Atlas y su presentación en el navegador quedan por comprobar en tu equipo.
- Los datos se crean directamente como documentos de demostración siguiendo los formatos de la API; no se simulan envíos de notificación. La transacción requiere que el clúster tenga soporte de transacciones, como lo requiere el proyecto original.
