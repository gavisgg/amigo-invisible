# Enlaces de invitación – Pasos para ponerlo en marcha

## Qué hace
- Cada usuario tiene un **enlace de invitación personal**, en el panel → **✉️ Invitar amigos**:
  - se puede **copiar** o **compartir** (en el móvil abre WhatsApp, Telegram…);
  - es **reutilizable** hasta que el propio usuario pulse **🔄 Generar nuevo enlace**; entonces el anterior deja de funcionar.
- Si A le manda su enlace a B:
  - **B no tiene cuenta:** ve *"A te ha invitado"* y se registra normalmente. Al crear la cuenta, **A y B quedan como contactos el uno del otro**.
  - **B ya tiene cuenta:** inicia sesión y le aparece *"A te ha invitado — ¿Añadir como contacto?"*. Si acepta, **A y B quedan como contactos el uno del otro**. Si pulsa *Ignorar*, no pasa nada.
- Si un enlace no es válido o se ha renovado, se avisa y el registro funciona igual, solo que sin contactos automáticos.

## ¿Afecta a los datos existentes?
**No.**
- Solo se **añade** una tabla nueva (`invitaciones`) y funciones nuevas.
- Se **amplía** la función que crea el perfil al registrarse, y solo afecta a **registros nuevos**.
- Las tablas, usuarios, grupos, sorteos, contactos y mensajes existentes no se tocan.
- Los usuarios ya registrados tendrán su enlace la primera vez que pulsen *Invitar amigos*.

---

## Archivos modificados
| Archivo | Cambio |
|---|---|
| `supabase/schema.sql` | Tabla `invitaciones`, funciones `obtener_invitacion`, `info_invitacion` y `aceptar_invitacion`, y el bloque de invitación en `handle_new_user` |
| `app.js` | Botón y ventana *Invitar amigos*, lectura del enlace `?inv=`, aviso en el inicio de sesión y el registro, y la ventana *¿Añadir como contacto?* |
| `i18n.js` | Textos nuevos en ES/EN/DE |
| `styles.css` | Estilos del aviso y de los botones |

---

## Paso 1 – Actualizar la base de datos en Supabase
1. Abre `supabase/schema.sql` → `Ctrl + A` → `Ctrl + C`.
2. Supabase → **SQL Editor** → **New query** → pega → **Run**.
3. Debe salir **"Success. No rows returned"**. Si avisa de operaciones destructivas, confirma: el script solo reajusta permisos.
4. Comprueba en **Table Editor** que aparece la tabla nueva **`invitaciones`**, vacía.
5. **Advisors → Security Advisor → Refresh**: sin avisos en rojo.

> ⚠️ Haz este paso **antes** de publicar la web nueva. Ejecutar el SQL primero no afecta a la web actual.

## Paso 2 – Probar en local
Abre `index.html` con **Live Server** y comprueba:

**Usuario nuevo con enlace**
- [ ] Con el usuario A: **✉️ Invitar amigos** → se muestra el enlace → **Copiar**.
- [ ] En una ventana de **incógnito**, pega el enlace: se abre el registro con el aviso *"A te ha invitado"*.
- [ ] Cambia de idioma o pasa a *Iniciar sesión* y vuelve: el aviso sigue ahí.
- [ ] Registra al usuario B: el mensaje dice que ya sois contactos y **A aparece en los contactos de B**.
- [ ] Con A, recarga: **B aparece en los contactos de A**.
- [ ] A puede crear un grupo con B (y otra persona) sin que el admin intervenga.

**Usuario ya registrado con enlace**
- [ ] Con otro usuario C ya registrado y que no sea contacto de A, abre el enlace de A en una ventana donde C tenga la sesión iniciada (o inicia sesión desde el enlace).
- [ ] Aparece *"A te ha invitado — ¿Añadir como contacto?"* → **Añadir**: A y C quedan como contactos en los dos sentidos.
- [ ] Repite con **Ignorar**: no se añade nada y la ventana no vuelve a salir.

**Renovar el enlace**
- [ ] Con A: **🔄 Generar nuevo enlace** → confirma → cambia el enlace.
- [ ] El **enlace antiguo** en incógnito: aparece *"Este enlace de invitación no es válido o ha sido renovado"* y el registro funciona, pero sin contactos automáticos.

**Casos límite**
- [ ] A abre **su propio** enlace con la sesión iniciada: aviso *"Este es tu propio enlace"* y no pasa nada más.
- [ ] Registrarse como **super admin** desde un enlace también crea los contactos.

## Paso 3 – Publicar
Cuando todo funcione, sube los cambios a GitHub con tu flujo habitual (rama, *commit*, *push* y *pull request*). Los archivos modificados son los cuatro de la tabla de arriba y este `.md`.

GitHub Pages se actualiza en 1–2 minutos. Si no ves los cambios, recarga con `Ctrl + F5`.

---

## Notas de seguridad
| Aspecto | Cómo está resuelto |
|---|---|
| Adivinar un enlace | Código aleatorio de 12 caracteres: imposible en la práctica |
| Enlace compartido de más | **🔄 Generar nuevo enlace** anula el anterior al momento |
| Ver el código de otro usuario | La tabla `invitaciones` no se puede leer desde la web; solo se accede a través de funciones del servidor |
| Que un enlace erróneo bloquee el registro | El bloque de invitación está protegido: el registro siempre se completa |
| Reglas de la tabla `contacts` | No cambian; los contactos del enlace los crea el servidor |
