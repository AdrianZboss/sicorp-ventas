# Modo Admin (vista previa)

Esta rama no se debe publicar ni mezclar hasta verificar los permisos y las cuentas. No se cambia la contraseña existente, ni se copian ni se eliminan ventas.

## Alcance implementado
- Entrada Modo Admin en el inicio de sesión compartido por web y Android.
- Autenticación independiente por Supabase Auth; alias técnico `control@sicorp-ventas.example.com`.
- La cuenta requiere `app_metadata.sicorp_control = true` y no debe tener `sicorp_admin = true` (rol comercial anterior).
- Consulta de solo lectura de totales de ventas y revisiones de sincronización por tienda, sin registrar aperturas, ubicación, IP, huellas de dispositivo, conexiones ni duración de sesiones ajenas.
- Contraseña y token administrativo no persistidos por la aplicación; cierre a los cinco minutos como máximo, o al ocultarse la página.
- El acceso administrativo requiere conexión. La cuenta comercial y sus datos cifrados permanecen intactos.
- Aviso visible de tratamiento de registros comerciales.

## Preparación del servidor (pendiente de pruebas y alta por el propietario)
Crear la cuenta técnica independiente en Authentication > Users. El propietario debe establecer su contraseña fuera del chat y del código. No habilitar el rol comercial heredado para esa cuenta. Asignar desde un canal de administración del servidor `sicorp_control: true` y `sicorp_workspace` con el UUID del propietario del historial comercial existente. No utilizar user_metadata como autorización. No incluir claves de servicio en los clientes.

Borrador de políticas de solo lectura, **no aplicado**. Validar primero que el UUID corresponde al espacio compartido y que las dos tablas tienen RLS activo.

```sql
begin;
create policy sicorp_control_history_read on public.sicorp_history
for select to authenticated
using (
  (select auth.jwt()->'app_metadata'->>'sicorp_control') = 'true'
  and coalesce((select auth.jwt()->'app_metadata'->>'sicorp_admin'),'false') <> 'true'
  and owner_id::text = (select auth.jwt()->'app_metadata'->>'sicorp_workspace')
);
create policy sicorp_control_pycca_read on public.sicorp_pycca_history
for select to authenticated
using (
  (select auth.jwt()->'app_metadata'->>'sicorp_control') = 'true'
  and coalesce((select auth.jwt()->'app_metadata'->>'sicorp_admin'),'false') <> 'true'
  and owner_id::text = (select auth.jwt()->'app_metadata'->>'sicorp_workspace')
);
commit;
```

No conceder nuevos permisos de escritura a la cuenta de control. Estas políticas permiten leer el historial comercial de ese espacio; no se agregan tablas de telemetría ni acceso a registros de autenticación de otras personas.

## Segunda cuenta comercial (pendiente)
La arquitectura actual usa el UUID de la cuenta en el historial, RPC de sincronización, evidencias y bóveda cifrada local. Antes de habilitar una segunda cuenta comercial:
1. Modelar un espacio comercial compartido y membresías con permisos explícitos, independientes de los identificadores de inicio de sesión.
2. Adaptar RLS, funciones de sincronización y almacenamiento al espacio, preservando la idempotencia y las revisiones.
3. Diseñar el cambio de cuenta en Android y web, evitando sobrescritura de la bóveda o pérdida de cambios pendientes. No reutilizar una copia local perteneciente a otra cuenta.
4. Permitir atribución de operaciones de venta a la cuenta que realmente las ejecuta, con aviso de auditoría comercial y sin seguimiento de comportamiento personal.
5. Establecer la nueva contraseña personal y la administrativa por separado. La credencial existente no se modifica.

## Pruebas de aceptación antes de publicar
- Cuenta comercial existente: mismo historial, sincronización y acceso biométrico.
- Cuenta administrativa independiente: lectura de ambas tiendas; sin acceso de escritura, sin acceso fuera del espacio autorizado.
- Clave comercial, clave incorrecta, rol ausente, sesión caducada y usuario no autorizado: no mostrar panel.
- Cerrar, ocultar o agotar el tiempo administrativo: limpiar pantalla, contraseña y token.
- Probar web y APK, modo claro/oscuro, offline, regreso de segundo plano, y ventas pendientes antes de publicar.
- Actualizar CHANGELOG y subir versionCode solo tras validar; verificar la firma y la publicación en GitHub Releases.
