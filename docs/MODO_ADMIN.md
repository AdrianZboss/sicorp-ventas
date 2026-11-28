# Modo Admin — SICORP 2.3.0

## Estado

Los tres accesos se conservan separados. La cuenta original mantiene su contraseña y su UUID de espacio comercial. Las cuentas personal y de control se han confirmado y recibido roles del servidor. No se han cambiado contraseñas.

- Cuenta original: acceso comercial existente.
- Cuenta personal: lectura y escritura del mismo espacio comercial, incluidas evidencias.
- Cuenta de control: acceso independiente de solo lectura al historial de las dos tiendas, sin escritura.

La migración aplicada está documentada en [shared_workspace.sql](shared_workspace.sql). Las políticas son aditivas y no trasladan, duplican ni eliminan registros. Los roles se asignan en app_metadata, nunca en user_metadata.

## Uso

En el inicio de sesión, la cuenta original utiliza el acceso habitual. Para la cuenta personal, marcar la casilla correspondiente e ingresar su contraseña. Si existe una copia cifrada anterior, el dispositivo puede solicitar la clave anterior para conservarla y trasladarla a la nueva cuenta. No borrar los datos de la aplicación. La biometría se desactiva durante el cambio de cuenta y puede activarse otra vez después.

El botón Modo Admin solicita exclusivamente la contraseña administrativa. Requiere internet; el token no se persiste en la aplicación. Se cierra al ocultar la página o al alcanzar cinco minutos. El panel presenta totales y revisiones de sincronización de las dos tiendas.

No se añade seguimiento de ubicación, IP, huellas de dispositivo, aperturas o duración de sesiones de otras personas. El aviso de tratamiento de datos comerciales está visible en el inicio.

## Verificación

- La compilación de prueba sin firmar y las pruebas web existentes finalizaron correctamente (Actions 46173667811).
- Se comprobó en Supabase que cada rol puede leer los historiales de ambas tiendas; la cuenta personal puede escribir mediante la RPC, y la cuenta de control no. La escritura de prueba fue revertida.
- No se han probado las contraseñas reales ni el cambio de cuenta en un dispositivo físico; el propietario debe verificarlo con sus propias credenciales.
