# 🎁 Amigo Invisible

Aplicación web para organizar el amigo invisible:

- registro con **username**;
- grupos con **sorteo automático y secreto**;
- **chat** por grupo;
- **invitaciones** por enlace;
- **recuperación de contraseña** por correo;
- panel de **super admin**;
- disponible en **español, inglés y alemán**.

Se aloja **gratis** con:

- **GitHub Pages:** la web, archivos estáticos;
- **Supabase:** base de datos, inicio de sesión, chat en tiempo real y Edge Function, en el plan *Free*;
- **Google Apps Script:** envía los correos desde una cuenta de Gmail.

Esta guía explica cómo **montar toda la infraestructura desde cero**.

> 🔒 **Esta guía no contiene ningún secreto.** Los valores de cada instalación aparecen como `<MARCADORES>`.
> Consulta la sección [Seguridad](#-seguridad-qué-es-secreto-y-dónde-vive) para saber qué no se sube nunca.

---

## Índice

1. [Funcionalidades](#1-funcionalidades)
2. [Arquitectura y archivos](#2-arquitectura-y-archivos)
3. [Requisitos](#3-requisitos)
4. [Supabase: crear el proyecto](#4-supabase-crear-el-proyecto)
5. [Supabase: inicio de sesión y URLs](#5-supabase-inicio-de-sesión-y-urls)
6. [Conectar la web (config.js)](#6-conectar-la-web-configjs)
7. [Base de datos (schema.sql)](#7-base-de-datos-schemasql)
8. [Sistema de super admin](#8-sistema-de-super-admin)
9. [Correos: Gmail + Apps Script + Edge Function](#9-correos-gmail--apps-script--edge-function)
10. [Probar en local](#10-probar-en-local)
11. [Publicar en GitHub Pages](#11-publicar-en-github-pages)
12. [Actualizar más adelante](#12-actualizar-más-adelante)
13. [Gestión del día a día](#13-gestión-del-día-a-día)
14. [Problemas frecuentes](#14-problemas-frecuentes)
15. [Seguridad: qué es secreto y dónde vive](#-seguridad-qué-es-secreto-y-dónde-vive)

---

## 1. Funcionalidades

| Para todos los usuarios                                                                   | Para el super admin                                                                                                |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Registro con nombre, username, correo y contraseña                                       | Ver todos los usuarios (y sus correos) y eliminarlos                                                               |
| Inicio de sesión con username                                                            | Crear grupos con cualquier usuario, participe o no él mismo                                                       |
| Grupos: descripción, límite de dinero, fecha y **sorteo automático** al crearlos | Añadir o quitar personas de un grupo (se repite el sorteo) y repetir el sorteo                                    |
| Ver **solo** a quién te ha tocado regalar (oculto hasta pulsar *Mostrar*)        | **Consultar el sorteo bajo demanda**: *¿a quién regala A?*, *¿quién regala a B?* o la tabla completa |
| Chat en tiempo real por grupo                                                             | Eliminar grupos                                                                                                    |
| Contactos: desde un grupo compartido o con un **enlace de invitación**             |                                                                                                                    |
| Crear grupos con tus contactos (mínimo 3 participantes)                                  |                                                                                                                    |
| El **creador** de un grupo también puede consultar el sorteo bajo demanda          |                                                                                                                    |
| El **creador** (y el super admin) puede **editar** nombre, descripción, límite y fecha sin rehacer el sorteo | |
| Confirmar tu correo y **recuperar la contraseña** si la olvidas                    |                                                                                                                    |
| Idioma: 🇪🇸 / 🇬🇧 / 🇩🇪, se puede cambiar en cualquier momento                         |                                                                                                                    |

---

## 2. Arquitectura y archivos

```
 Navegador ──► GitHub Pages (index.html + módulos de src/)
     │
     ├──► Supabase Auth ........ inicio de sesión (username → email interno)
     ├──► Supabase Database .... tablas + reglas de seguridad (RLS) + funciones SQL
     ├──► Supabase Realtime .... chat en tiempo real
     └──► Edge Function "correos" ──► Google Apps Script ──► correo enviado desde Gmail
```

**Cómo funciona el inicio de sesión:** el usuario escribe su *username*, y la web lo convierte en un email interno que nunca recibe correos (`username@amigo-invisible.local`). El **correo real** se guarda aparte y solo sirve para confirmarlo y recuperar la contraseña.

### Estructura del repositorio

| Archivo                                 | Qué es                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------ |
| `index.html`                          | Página principal (la que sirve GitHub Pages)                            |
| `src/`                                | Código de la web, en módulos JavaScript (ver [2.1](#21-cómo-está-organizado-el-código-src)) |
| `src/i18n/`                           | Textos en español, inglés y alemán (un archivo por idioma)             |
| `styles.css`                          | Estilos                                                                  |
| `src/jsconfig.json`, `src/globals.d.ts` | Ayuda a VS Code y a `npm run typecheck` (autocompletado y comprobación de tipos). No afectan a la web |
| `package.json`, `dev/`                | Herramientas de desarrollo y tests (`npm run check`). No afectan a la web |
| `config.js`                           | URL y clave **pública** de Supabase                               |
| `vendor/supabase.js`                  | Librería oficial de Supabase, incluida en el repositorio                |
| `supabase/schema.sql`                 | Base de datos: tablas, seguridad y funciones. Se puede volver a ejecutar. Se despliega solo al hacer *merge* a `main` |
| `supabase/functions/correos/index.ts` | Edge Function que prepara y envía los correos                           |
| `supabase/apps-script/Codigo.gs`      | Código del "cartero" de Google Apps Script                              |
| `.gitignore`                          | Evita que se suban `.env`, `*.key` y `clave_maestra.txt`           |

### 2.1 Cómo está organizado el código (src/)

La web usa **módulos JavaScript nativos** (`import` / `export`). **No hay que compilar nada**: GitHub Pages sirve los archivos tal cual. `index.html` carga primero `vendor/supabase.js` y `config.js`, que son scripts normales, y después `src/main.js` con `type="module"`.

```
src/
├── main.js            ← arranque: sesión, enlace de recuperación, idioma, iniciar el router
├── rutas.js           ← tabla de rutas: qué vista se pinta en cada #/…
│
├── core/              ← la base (no depende de nada del resto)
│   ├── enlaceInicial.js   lee el enlace con el que se abrió la web (ANTES de crear Supabase)
│   ├── config.js          configuración pública (window.APP_CONFIG)
│   ├── supabase.js        el ÚNICO cliente de Supabase + ok() para comprobar respuestas
│   ├── state.js           estado global: sesión, mi perfil, mi correo, canal del chat
│   └── router.js          router genérico por "#": leerHash(), navegar(), route()
│
├── i18n/              ← traducciones
│   ├── index.js           t(), setLang(), idioma(), locale(), traducción de errores del servidor
│   └── es.js · en.js · de.js
│
├── lib/               ← utilidades puras (sin Supabase)
│   ├── dom.js             esc(), setBusy(), showFormError(), setTitle(), contenedores de la página
│   ├── formato.js         fechas, dinero, ordenación de grupos y personas
│   ├── errores.js         errMsg(): cualquier error → mensaje traducido
│   └── validacion.js      reglas de username, correo, contraseña e invitación
│
├── api/               ← TODAS las llamadas a Supabase (sin HTML)
│   ├── auth.js            login, registro, logout, perfil, contraseña, super admin
│   ├── grupos.js          grupos, participantes, mi asignación, consultar sorteo
│   ├── contactos.js · chat.js · invitaciones.js · correos.js · admin.js
│
├── components/        ← piezas de interfaz reutilizables
│   ├── ui.js              toast(), openModal(), avatar(), estadoFecha(), pantallaError()
│   ├── topbar.js · bannerCorreo.js · selectorIdioma.js · tarjetaGrupo.js
│   └── modales/           crearGrupo.js · invitar.js · miCorreo.js · invitacionPendiente.js
│
└── views/             ← una pantalla por archivo
    ├── auth/              shell.js (marcos comunes) · login · registro · recuperar · nuevaPassword · verificar
    ├── dashboard.js · admin.js
    └── grupo/             index.js (compone la página) · chat · participantes · consultaSorteo · panelAdmin
```

**Reglas para que siga siendo legible**
1. **Las dependencias van en un solo sentido:** `rutas/main → views → components → api → core · lib · i18n`. Nunca al revés: por ejemplo, `core/` no importa vistas y `api/` no importa componentes.
2. **`api/` no genera HTML y las vistas no llaman a Supabase directamente:** siempre a través de `api/`. Las funciones de `api/` **lanzan un error** si algo falla; quien las llama lo captura y lo muestra con `errMsg()`.
3. **Todo dato de usuario que se inserta en HTML pasa por `esc()`.**
4. **Archivos pequeños:** si uno supera las ~200 líneas, se divide.
5. **Cuando un módulo necesita "volver a pintar" algo de una capa superior, recibe una función** en vez de importarla. Por ejemplo, `modalMiCorreo(alGuardar)` o `conectarPanelAdmin(ctx, recargar)`. Así no hay dependencias circulares.

**Recetas rápidas**

| Quiero… | Dónde |
|---|---|
| Añadir un texto | La misma clave en `src/i18n/es.js`, `en.js` y `de.js`. Se usa con `t('clave')` |
| Llamar a una función o tabla nueva de Supabase | Una función en el archivo de `src/api/` que corresponda |
| Añadir una pantalla | Un archivo en `src/views/` que exporte `viewAlgo()` y una línea en `src/rutas.js` |
| Añadir una ventana emergente | Un archivo en `src/components/modales/` que use `openModal()` |
| Cambiar cómo se ve la página de un grupo | La parte concreta en `src/views/grupo/` (chat, participantes, consulta o panel de admin) |

> 💡 Los archivos que empiezan por `// @ts-check` los comprueba VS Code como si fueran TypeScript (gracias a `src/jsconfig.json`). Si marca algo en rojo, suele ser un error real.
> Esta estructura está pensada para pasar a **TypeScript + Vite + GitHub Actions** más adelante: cada `archivo.js` se convertirá en `archivo.ts` sin moverlo de sitio.

### Fuera del repositorio (nunca se sube)

```
Escritorio\
├── amigo_invisible\amigo-invisible\   ← este repositorio
└── amigo_invisible_admin\             ← script de super admin y sus secretos
    ├── generar_admin.py
    ├── clave_maestra.txt              (secreto)
    └── admin_<username>.key           (secretos de un solo uso)
```

---

## 3. Requisitos

| Herramienta                                                        | Para qué                                      | Dónde                                                               |
| ------------------------------------------------------------------ | ---------------------------------------------- | -------------------------------------------------------------------- |
| Cuenta de **GitHub**                                         | Alojar el código y la web; entrar en Supabase | https://github.com/signup                                            |
| **Git**                                                      | Subir el código                               | https://git-scm.com/download/win                                     |
| **Python 3**                                                 | Script de super admin y generar claves         | https://www.python.org/downloads/ (marca *Add python.exe to PATH*) |
| **VS Code** + extensión **Live Server** (Ritwick Dey) | Editar y probar en local                       | https://code.visualstudio.com/                                       |
| **Cuenta de Gmail** dedicada a la app                        | Remitente de los correos                       | https://accounts.google.com/signup                                   |

Comprueba en una terminal:

```
git --version
python --version
```

---

## 4. Supabase: crear el proyecto

1. Entra en https://supabase.com → **Start your project** → **Continue with GitHub**.
2. **Organización:** *Type* `Personal` y *Plan* **Free**.
3. **New project:**

   | Campo             | Valor                                                                                                        |
   | ----------------- | ------------------------------------------------------------------------------------------------------------ |
   | Project name      | `amigo-invisible`                                                                                          |
   | Database password | **Generate a password** → guárdala en un **gestor de contraseñas**. No hace falta para la app |
   | Region            | **West EU (Paris)** o **Central EU (Frankfurt)**                                                 |

   Si aparecen *"Enable Data API"* o *"Enable automatic RLS"*, **déjalas activadas**.
4. Espera 1–2 minutos a que el proyecto esté listo.

---

## 5. Supabase: inicio de sesión y URLs

### 5.1 Proveedor de email

**Authentication → Sign In / Providers → Email**:

| Opción                       | Valor                                                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Email (Enable Email provider) | ✅ Activado                                                                                                                     |
| Allow new users to sign up    | ✅ Activado                                                                                                                     |
| **Confirm email**       | ❌ **Desactivado**. Los emails internos no pueden recibir correos; la confirmación del correo real la hace la propia app |

Recomendado: **Minimum password length = 8**. Pulsa **Save**.

### 5.2 URLs permitidas

Las usan los enlaces de los correos (confirmación y recuperación) para volver a la web.

**Authentication → URL Configuration**:

- **Site URL:** `https://<TU_USUARIO_GITHUB>.github.io/<NOMBRE_REPO>/`
- **Redirect URLs** → **Add URL**:
  - `https://<TU_USUARIO_GITHUB>.github.io/<NOMBRE_REPO>/**`
  - `http://127.0.0.1:5500/**` (Live Server; añade también `http://localhost:5500/**` si lo usas)

Pulsa **Save**.

> Si aún no sabes la URL de GitHub Pages, pon primero solo la de Live Server y vuelve aquí tras el paso 11.

---

## 6. Conectar la web (config.js)

1. **Project Settings → Data API:** copia la **Project URL** (`https://<PROJECT_REF>.supabase.co`, **sin** `/rest/v1/`).
2. **Project Settings → API Keys:** copia la **Publishable key** (`sb_publishable_…`). Si no existe, usa la *anon / public* de *Legacy API Keys*.
3. Edita `config.js`:
   ```js
   window.APP_CONFIG = {
     SUPABASE_URL: "https://<PROJECT_REF>.supabase.co",
     SUPABASE_KEY: "<PUBLISHABLE_KEY>",
     EMAIL_DOMAIN: "amigo-invisible.local",
   };
   ```

✅ Estos dos valores son **públicos por diseño**: la seguridad la imponen las reglas RLS de la base de datos.
⛔ **Nunca** pongas en `config.js` (ni en ningún archivo del repositorio) la **Secret key / service_role** ni la contraseña de la base de datos.

---

## 7. Base de datos (schema.sql)

1. Abre `supabase/schema.sql` → `Ctrl + A` → `Ctrl + C`.
2. Supabase → **SQL Editor** → **New query** → pega → **Run**.
3. Debe salir **"Success. No rows returned"**. Si avisa de *operaciones destructivas*, confirma: el script solo reajusta permisos.
4. En **Table Editor** deben aparecer:
   `profiles`, `contacts`, `groups`, `group_members`, `assignments`, `messages`, `admin_secret`, `admin_tokens_usados`, `invitaciones` y `user_emails`.
5. **Advisors → Security Advisor → Refresh:** sin avisos en rojo.

> El script es **idempotente**: se puede volver a ejecutar entero cuando se actualice, **sin perder datos**.

---

## 8. Sistema de super admin

Para hacerse super admin al registrarse se adjunta un **fichero firmado** generado con un script local. La firma se comprueba en el servidor con una **clave maestra** que solo conoces tú.

### 8.1 Crear el script (solo si no lo tienes)

El script **no está en el repositorio**. Crea la carpeta `amigo_invisible_admin` **fuera** del repositorio y dentro un archivo `generar_admin.py` con este contenido. El script no contiene secretos: los genera.

<details>
<summary><b>Ver código de generar_admin.py</b></summary>

```python
"""
Generador de ficheros de SUPER ADMIN para la app Amigo Invisible.

ESTA CARPETA NO SE SUBE NUNCA A GITHUB.

Uso:
  python generar_admin.py init                 -> crea la clave maestra (solo la primera vez)
  python generar_admin.py sql                  -> muestra el SQL para guardar la clave en Supabase
  python generar_admin.py crear USERNAME       -> genera admin_USERNAME.key (caduca en 24 h)
  python generar_admin.py crear USERNAME --horas 72
"""

import argparse
import base64
import hashlib
import hmac
import json
import re
import secrets
import sys
import time
from pathlib import Path

CARPETA = Path(__file__).resolve().parent
CLAVE_MAESTRA = CARPETA / "clave_maestra.txt"
USERNAME_RE = re.compile(r"^[a-z0-9_.-]{3,20}$")


def leer_clave() -> str:
    if not CLAVE_MAESTRA.exists():
        sys.exit("No existe la clave maestra. Ejecuta primero:  python generar_admin.py init")
    return CLAVE_MAESTRA.read_text(encoding="utf-8").strip()


def sql_para(clave: str) -> str:
    return (
        "insert into public.admin_secret (id, secret) values (1, '" + clave + "')\n"
        "on conflict (id) do update set secret = excluded.secret;"
    )


def cmd_init(forzar: bool) -> None:
    if CLAVE_MAESTRA.exists() and not forzar:
        sys.exit(
            "Ya existe una clave maestra. Si quieres reemplazarla (invalida todos los ficheros\n"
            "generados antes), ejecuta:  python generar_admin.py init --forzar"
        )
    clave = secrets.token_hex(32)
    CLAVE_MAESTRA.write_text(clave, encoding="utf-8")
    print(f"Clave maestra creada en: {CLAVE_MAESTRA}\n")
    print("Ahora copia este SQL en Supabase -> SQL Editor -> New query -> Run:\n")
    print(sql_para(clave))


def cmd_sql() -> None:
    print(sql_para(leer_clave()))


def cmd_crear(username: str, horas: float) -> None:
    username = username.strip().lower()
    if not USERNAME_RE.match(username):
        sys.exit("Username no válido: 3-20 caracteres, solo minúsculas, números, _ . -")
    clave = leer_clave()

    v = 1
    exp = int(time.time() + horas * 3600)
    token_id = secrets.token_hex(16)
    datos = f"{v}|{username}|{exp}|{token_id}"
    firma = hmac.new(clave.encode("utf-8"), datos.encode("utf-8"), hashlib.sha256).hexdigest()

    contenido = json.dumps(
        {"v": v, "username": username, "exp": exp, "id": token_id, "sig": firma},
        separators=(",", ":"),
    )
    fichero = CARPETA / f"admin_{username}.key"
    fichero.write_text(base64.b64encode(contenido.encode("utf-8")).decode("ascii"), encoding="utf-8")

    caduca = time.strftime("%d/%m/%Y %H:%M", time.localtime(exp))
    print(f"Fichero creado: {fichero}")
    print(f"  Username: {username}")
    print(f"  Caduca:   {caduca}")
    print("  Es de un solo uso. Adjúntalo en 'Registrarse como super admin' con ese mismo username.")


def main() -> None:
    p = argparse.ArgumentParser(description="Generador de ficheros de super admin")
    sub = p.add_subparsers(dest="cmd", required=True)
    pi = sub.add_parser("init", help="crear la clave maestra")
    pi.add_argument("--forzar", action="store_true", help="reemplazar la clave existente")
    sub.add_parser("sql", help="mostrar el SQL de la clave maestra")
    pc = sub.add_parser("crear", help="generar un fichero admin.key")
    pc.add_argument("username")
    pc.add_argument("--horas", type=float, default=24, help="horas de validez (por defecto 24)")
    a = p.parse_args()

    if a.cmd == "init":
        cmd_init(a.forzar)
    elif a.cmd == "sql":
        cmd_sql()
    else:
        cmd_crear(a.username, a.horas)


if __name__ == "__main__":
    main()
```

</details>

### 8.2 Inicializar la clave maestra (solo la primera vez)

```
cd <RUTA>\amigo_invisible_admin
python generar_admin.py init
```

Copia la línea SQL que muestra (`insert into public.admin_secret …`) → Supabase → **SQL Editor** → **Run**.

### 8.3 Generar un fichero de admin

```
python generar_admin.py crear <USERNAME>
```

Se crea `admin_<USERNAME>.key`: válido **24 h** (`--horas 72` para más), de **un solo uso** y ligado a ese username.

| Comando              | Qué hace                                                                         |
| -------------------- | --------------------------------------------------------------------------------- |
| `init`             | Crea la clave maestra y muestra su SQL                                            |
| `sql`              | Vuelve a mostrar el SQL de la clave maestra                                       |
| `crear <USERNAME>` | Genera un fichero de admin                                                        |
| `init --forzar`    | Clave nueva: los ficheros antiguos dejan de valer (hay que volver a pegar el SQL) |

---

## 9. Correos: Gmail + Apps Script + Edge Function

Los correos (confirmación del correo y recuperar contraseña) se envían **desde una cuenta de Gmail**, a través de un pequeño script de **Google Apps Script**. La **Edge Function** `correos` de Supabase prepara cada correo y se lo pasa al Apps Script.

> ℹ️ No se usa el SMTP de Gmail porque **Gmail rechaza las conexiones SMTP desde los servidores de Supabase**, aunque las credenciales sean correctas. Apps Script es gratis, no requiere registrarse en ningún servicio nuevo y los correos los envía Google, así que llegan bien.
> Límite: **100 correos al día** (cuentas gratuitas de Google).

### 9.1 Cuenta de Gmail

1. Crea (o usa) una cuenta de Gmail **solo para la app**: `<CUENTA_GMAIL_APP>`.
2. Recomendado: activa la **verificación en dos pasos** en https://myaccount.google.com/security para proteger la cuenta remitente.
3. Opcional: en Gmail → ⚙️ → *Ver todos los ajustes* → **Cuentas e importación** → *Enviar como* → nombre `Amigo Invisible`.

### 9.2 Clave compartida

El Apps Script y la Edge Function comparten una clave secreta para que **solo tu Edge Function** pueda enviar correos:

```
python -c "import secrets; print(secrets.token_hex(24))"
```

Guarda el resultado (48 caracteres) en tu gestor de contraseñas: es `<APPS_SCRIPT_TOKEN>`.

### 9.3 Apps Script (con la sesión de `<CUENTA_GMAIL_APP>`)

1. https://script.google.com → **Nuevo proyecto** → llámalo `Amigo Invisible - Correos`.
2. Borra el contenido de `Código.gs`, pega **todo** `supabase/apps-script/Codigo.gs` y guarda (`Ctrl + S`).
3. **⚙️ Configuración del proyecto → Propiedades del script → Añadir propiedad**:

   - Propiedad: `TOKEN`
   - Valor: `<APPS_SCRIPT_TOKEN>`

   Pulsa **Guardar**.
4. **Dar permiso y probar:**

   1. vuelve al editor y elige la función **`probar`** → **▶ Ejecutar**;
   2. **Revisar permisos** → elige la cuenta;
   3. en *"Google no ha verificado esta aplicación"*: **Configuración avanzada** → **Ir a … (no seguro)** → **Permitir**. Es normal: la app es tuya.

   En el registro debe salir `TOKEN configurado (48 caracteres)` y llegará el correo **"Prueba – Amigo Invisible"**.
5. **Publicar:** **Implementar → Nueva implementación** → ⚙️ **Aplicación web**:

   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario**. Es necesario para que Supabase pueda llamarlo; sin el `TOKEN` responde *"No autorizado"*.

   Pulsa **Implementar** y copia la **URL de la aplicación web**, que acaba en `/exec`: es `<APPS_SCRIPT_URL>`.

> Para actualizar el código del Apps Script más adelante sin cambiar la URL: **Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva versión → Implementar**.

### 9.4 Secretos de la Edge Function

Supabase → **Edge Functions → Secrets** → **Add new secret**:

| Name                  | Value                                                            |
| --------------------- | ---------------------------------------------------------------- |
| `APPS_SCRIPT_URL`   | `<APPS_SCRIPT_URL>` (acaba en `/exec`)                       |
| `APPS_SCRIPT_TOKEN` | `<APPS_SCRIPT_TOKEN>` (idéntico al `TOKEN` del Apps Script) |
| `SITE_URL`          | `https://<TU_USUARIO_GITHUB>.github.io/<NOMBRE_REPO>/`         |

`SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` **ya vienen de serie**: no hay que añadirlas.

### 9.5 Desplegar la Edge Function

1. **Edge Functions → Deploy a new function → Via Editor**.
2. Pega **todo** `supabase/functions/correos/index.ts`.
3. **Function name:** `correos`. Tiene que ser exactamente este nombre.
4. **Deploy function**.
5. En la página de la función → **Details** → **Function configuration** → **desactiva "Verify JWT with legacy secret"** → **Save changes**.
   *"¿Has olvidado tu contraseña?"* se usa sin sesión; la función comprueba la sesión ella misma cuando hace falta.

> ⚠️ **Cada vez que cambies un secreto, vuelve a desplegar la función** para que lo lea.

---

## 10. Probar en local

Clic derecho sobre `index.html` → **Open with Live Server**. Usa ventanas de **incógnito** u otro navegador para tener varias sesiones a la vez.

> ⚠️ **No abras `index.html` con doble clic** (`file://…`): los módulos JavaScript solo funcionan si la web se sirve por `http://`. Usa Live Server en local o la web publicada en GitHub Pages.
> Tras cambiar archivos, recarga con **`Ctrl + F5`** para que el navegador no mezcle módulos viejos y nuevos.
> Si algo no se pinta, abre la consola (**F12**): los errores indican el archivo de `src/` y la línea exacta.

**Cuentas y grupos**

- [ ] Registro como **super admin** (pestaña *Registrarse → Super admin*, mismo username que el `.key`, adjuntar el fichero) → aparece la etiqueta **admin**.
- [ ] Registro de 2–3 usuarios normales (con correo).
- [ ] El admin crea un grupo → cada usuario ve **solo** su asignación (botón *Mostrar*).
- [ ] El chat llega en tiempo real a otra ventana.
- [ ] Cambiar el idioma 🇪🇸 / 🇬🇧 / 🇩🇪 traduce toda la web.

**Sorteo bajo demanda** (admin o creador del grupo)

- [ ] Al entrar al grupo **no** se ve ninguna asignación ajena.
- [ ] *¿A quién le regala…?*, *¿Quién le regala a…?* y *Ver tabla completa* funcionan, y *Ocultar* las esconde.
- [ ] Un participante normal no ve la tarjeta de consulta.

**Invitaciones**

- [ ] *✉️ Invitar amigos* → copiar el enlace → abrirlo en incógnito → aparece *"X te ha invitado"* → al registrarse quedan **contactos en los dos sentidos**.
- [ ] Un usuario ya registrado abre el enlace → *"¿Añadir como contacto?"*.
- [ ] *Generar nuevo enlace* invalida el anterior.

**Correos** (si no llega, mira en spam)

- [ ] Al registrarse llega **"Confirma tu correo"** → al confirmarlo desaparece el aviso.
- [ ] Un usuario sin correo ve **"⚠️ IMPORTANTE: REGISTRA UN CORREO"**.
- [ ] Cerrar sesión → *¿Has olvidado tu contraseña?* → llega **"Recupera tu contraseña"** → al elegir la nueva, la antigua deja de funcionar → el mismo enlace ya no vale una segunda vez.
- [ ] En el panel de admin aparece la columna **Correo** (✓ si está confirmado).

---

## 11. Publicar en GitHub Pages

### 11.1 Configurar Git (solo la primera vez en el PC)

```
git config --global user.name "<TU_NOMBRE>"
git config --global user.email "<EMAIL_DE_TU_CUENTA_GITHUB>"
```

### 11.2 Crear el repositorio

https://github.com/new → nombre `<NOMBRE_REPO>` → **Public**, porque GitHub Pages es gratis con repositorios públicos. **No** marques README, .gitignore ni licencia.

### 11.3 Subir el código

Desde la carpeta del repositorio:

```
git init
git add .
git status
```

⚠️ **Antes de continuar**, comprueba que en `git status`:

- **NO** aparecen `.env`, `*.key`, `clave_maestra.txt` ni `generar_admin.py`;
- **SÍ** aparecen `index.html`, `src/`, `styles.css`, `config.js`, `vendor/`, `supabase/`, `dev/`, `package.json`, `package-lock.json`, `.gitignore` y `README.md`. **NO** debe aparecer `node_modules/`.

```
git commit -m "Primera versión"
git branch -M main
git remote add origin https://github.com/<TU_USUARIO_GITHUB>/<NOMBRE_REPO>.git
git push -u origin main
```

La primera vez se abrirá una ventana para iniciar sesión en GitHub.

### 11.4 Activar GitHub Pages

1. Repositorio → **Settings → Pages**.
2. **Source:** *Deploy from a branch* → **Branch:** `main` / `(root)` → **Save**.
3. En 1–2 minutos estará en `https://<TU_USUARIO_GITHUB>.github.io/<NOMBRE_REPO>/`.
4. Asegúrate de que esa URL está en **Site URL** y **Redirect URLs** (paso 5.2) y en el secreto **`SITE_URL`** (paso 9.4). Si has cambiado el secreto, **vuelve a desplegar** la Edge Function.

---

## 12. Actualizar más adelante

| Qué cambia                                                    | Qué hacer                                                                                                                 |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Archivos de la web (`src/`, `styles.css`, `index.html`…) | En una **rama**: `npm run check` → *commit* → *push* → **pull request** a `main` → *merge* cuando el check esté en verde (ver [12.1](#121-tests-y-protección-de-main)). GitHub Pages se actualiza en 1–2 min (recarga con `Ctrl + F5`) |
| `supabase/schema.sql`                                        | **Automático** al hacer *merge* a `main` (ver [12.2](#122-despliegue-automático-a-supabase)). Antes, `npm run test:db` en tu PC |
| `supabase/functions/correos/index.ts`                        | **Automático** al hacer *merge* a `main` (ver [12.2](#122-despliegue-automático-a-supabase))                    |
| `supabase/apps-script/Codigo.gs`                             | **Manual:** pegar en Apps Script → guardar → **Gestionar implementaciones → ✏️ → Nueva versión**                          |
| Un secreto de la Edge Function                                 | Cambiarlo en **Secrets** y volver a desplegar la función: **Actions → Despliegue → Run workflow** |

> Si cambian varias cosas a la vez, el despliegue automático respeta el orden: **1) esquema → 2) Edge Function**. La web la publica GitHub Pages en paralelo.

### 12.1 Tests y protección de main

Ningún cambio llega a `main` sin pasar los tests automáticos:

```
rama nueva → cambios → npm run check (en tu PC) → commit → push
          → pull request a main → GitHub ejecuta los tests (GitHub Actions)
          → ✅ Merge (GitHub Pages publica)   |   ❌ corregir y volver a hacer push
```

**Comandos** (desde la raíz del repositorio; la primera vez, `npm install`):

| Comando | Qué hace |
|---|---|
| `npm run check` | **Todo**: tipos + lint + tests. Es lo mismo que ejecuta GitHub |
| `npm test` | Solo los tests |
| `npm run test:watch` | Tests que se repiten al guardar un archivo |
| `npm run lint` | Solo ESLint (errores comunes de código) |
| `npm run typecheck` | Solo la comprobación de tipos (archivos con `// @ts-check`) |
| `npm run test:db` | **Seguridad de la base de datos** (pgTAP) sobre un Supabase **local** en Docker. Necesita **Docker Desktop abierto**. Tarda ~1 min (la primera vez 3–5 min, porque descarga las imágenes) y **detiene el Supabase local al acabar** |

**Qué comprueban los tests de la web** (`dev/tests/unit/`). Supabase está **simulado**: nunca se conectan a tu proyecto real.

| Test | Comprueba |
|---|---|
| `i18n` | ES, EN y DE tienen las mismas claves y las mismas `{variables}`, ninguna vacía, y toda clave usada en `src/` existe |
| `errores-sql` | Cada error de `schema.sql` y de la Edge Function tiene traducción (`srv.*`) |
| `formato` | Fechas, días que faltan, orden de los grupos y dinero en los tres idiomas |
| `validacion` | Username, correo, invitación y contraseña (las mismas reglas que la base de datos) |
| `errores` | `errMsg()` convierte los errores de Supabase en mensajes traducidos |
| `escapado` | **Seguridad (XSS):** nombres, descripciones o correos maliciosos nunca se convierten en HTML |
| `estructura` | Las reglas de arquitectura de la sección 2.1 (dependencias en un solo sentido, Supabase solo desde `api/`) |

**Qué comprueban los tests de la base de datos** (`supabase/tests/`, con `npm run test:db`)

Se ejecutan sobre un Supabase **local y desechable**, con tu `supabase/schema.sql` **tal cual** y usuarios falsos. Cada comprobación se hace **"como" un usuario concreto** (anónimo, normal, creador o super admin), así que las reglas RLS se comportan igual que en producción. **Tu Supabase real no se toca nunca**: el script se niega a funcionar con una base de datos que no sea local y no usa ningún secreto.

| Archivo | Comprueba |
|---|---|
| `01_anonimo` | Sin sesión no se lee **ninguna tabla** y solo funcionan las 4 funciones públicas |
| `02_sorteo_secreto` ⭐ | Cada uno ve **solo su asignación**; el creador tampoco lee la tabla y solo puede consultar con `consultar_sorteo`; alguien de fuera no ve nada del grupo |
| `03_sorteo` | El sorteo forma **un único círculo** (probado con 3, 4 y 7 personas y 30 repeticiones), mínimo 3 personas y se repite al añadir o quitar a alguien |
| `04_admin` ⭐ | Nadie se hace admin ni usa funciones de admin sin serlo. El fichero de admin caducado, ya usado, para otro username o manipulado se rechaza |
| `05_editar_grupo` | Solo el creador y el admin editan, y **el sorteo no cambia** |
| `06_invitaciones` | Contactos en los dos sentidos, códigos reutilizables y renovables, tabla ilegible y sin contactos con desconocidos |
| `07_correos` ⭐ | Nadie ve los códigos secretos, la confirmación es de un solo uso y caduca, y se respetan los límites anti-abuso |
| `08_chat` | Solo los miembros leen y escriben, y nadie escribe en nombre de otro ni edita o borra mensajes |

Las funciones auxiliares de los tests (crear usuarios falsos, "actuar como"…) están en `dev/db/ayudantes.sql` y **solo existen en el Supabase local**.

**El cerrojo en GitHub**
- **Workflow:** `.github/workflows/tests.yml` tiene dos trabajos en paralelo en cada *pull request* y en cada *push* a `main`:
  - **`Calidad (tipos, lint y tests)`:** `npm run check`.
  - **`Seguridad base de datos (pgTAP)`:** `npm run test:db`, con un Supabase local dentro del propio servidor de GitHub.

  Los dos tienen permisos de solo lectura, no usan secretos y no se conectan a tu Supabase.
- **Regla de protección** (*Settings → Rules → Rulesets → "Proteger main"*). Si montas el proyecto desde cero, créala **después** de que el check se haya ejecutado una vez, en la primera *pull request*:
  - **Enforcement:** *Active*.
  - **Bypass list:** vacía.
  - **Target:** *Include default branch*.
  - ✅ *Restrict deletions* · ✅ *Block force pushes*.
  - ✅ *Require a pull request before merging*, con **Required approvals: 0**. Si trabajas solo, con 1 te bloquearías.
  - ✅ *Require status checks to pass* → añadir **`Calidad (tipos, lint y tests)`** y **`Seguridad base de datos (pgTAP)`**, y marcar *Require branches to be up to date*.
- **Emergencia:** para saltarte la regla puntualmente, ponla en *Disabled* y vuelve a activarla después.

**Si un check falla**
1. En la *pull request* → **Details** junto al check (o pestaña **Actions**) → mira el paso en rojo.
2. Reprodúcelo en tu PC con `npm ci && npm run check`, que instala exactamente las mismas versiones que GitHub.
3. Corrige, haz *commit* y *push* a la misma rama: el check se repite solo.

**Añadir un test**
- **De la web:** crea `dev/tests/unit/<nombre>.test.js` (Vitest). Tienes `document` y `localStorage` simulados, y las utilidades `leer()`, `archivosJs()` y `montar()` en `dev/tests/utils.js`.
- **De la base de datos:** crea `supabase/tests/NN_<nombre>.test.sql`, copiando la estructura de uno existente (`begin;` … `select no_plan();` … `select * from finish(); rollback;`). Para comprobar como un usuario usa:
  - `tests.crear_usuario('ana')` y `tests.crear_grupo('ana', array['beto','carla'], 'Nombre')`;
  - `tests.ejecutar_como('ana', 'sentencia')`, que devuelve `'ok'` o `'CÓDIGO: error'`;
  - `tests.contar_como(...)` y `tests.valor_como(...)`.

  Con `null` actúas como visitante sin sesión, y con `'service_role'` como la Edge Function.
- **Si cambias `schema.sql`**, ejecuta `npm run test:db` antes de subirlo: si un cambio abre un agujero de seguridad, lo detecta.

### 12.2 Despliegue automático a Supabase

Al hacer *merge* a `main` (es decir, con todos los tests en verde), el *workflow* **"Despliegue"** (`.github/workflows/despliegue.yml`):

```
1. Vuelve a pasar TODOS los tests sobre el código ya fusionado
2. ¿Ha cambiado supabase/schema.sql? ¿Y supabase/functions/correos/?
3. Esquema  → verificacion_antes.sql + schema.sql + verificacion.sql en UNA transacción
              ❌ falla algo → se deshace TODO: la base de datos queda en la versión anterior
4. Función  → guarda la versión desplegada → despliega la nueva → prueba de salud
              ❌ falla algo → vuelve a desplegar la versión anterior y la comprueba
5. Resumen en la ejecución · si algo falla: avisos en el commit + correo de GitHub + issue "🚨 Despliegue fallido"
```

**Red de seguridad del esquema** (`dev/db/verificacion.sql`). Se ejecuta **antes de confirmar** los cambios y, si algo no cuadra, se deshace todo. Comprueba que:
- todas las tablas tienen RLS;
- sin sesión no se accede a ninguna tabla y solo funcionan las 4 funciones públicas;
- las funciones internas no están al alcance de la web;
- existen todas las funciones y el trigger de registro;
- nadie puede leer tokens ni la clave maestra, ni hacerse admin;
- **no se ha perdido ningún dato**.

`npm run test:db` también prueba que esta red funciona: pasa con el esquema correcto, detecta esquemas saboteados y deja la base de datos intacta.

**Prueba de salud de la función:** una llamada con una acción inventada debe responder `400 · "Acción no válida"`. Demuestra que arranca y responde, **sin enviar correos**.

**Reglas para `schema.sql`** (el test `despliegue` las comprueba en cada *pull request*):
- **Nunca destructivo:** nada de `drop table` / `column` / `schema` / `function`, `truncate`, `delete` sin `where`, ni renombrar tablas. Los cambios solo **añaden**, así una versión anterior de la Edge Function sigue funcionando con el esquema nuevo.
- **Idempotente:** `create table if not exists`, `create or replace function`, `add column if not exists`, `drop policy if exists` + `create policy`…
- **Si añades una función**, añádela también a la lista `necesarias` de `dev/db/verificacion.sql`; si no, el test lo indica.

**Configuración** (una vez). *Settings → Environments → **`produccion`***:
- **Deployment branches:** solo `main`.
- **Secretos:**

  | Secreto | Qué es |
  |---|---|
  | `SUPABASE_ACCESS_TOKEN` | Token de https://supabase.com/dashboard/account/tokens (para desplegar la función) |
  | `SUPABASE_DB_URL` | URI del **Session pooler** con la contraseña de la base de datos (*Connect → Direct → Session pooler*). La conexión directa no sirve: GitHub no tiene IPv6 |
  | `SUPABASE_PROJECT_REF` | El `<PROJECT_REF>` de la URL del proyecto |

- **Opcional:** *Required reviewers* → tú, para aprobar cada despliegue con un clic.

**Redesplegar todo a mano:** *Actions → Despliegue → Run workflow*.

**Si falla:** lee el resumen de la ejecución o la *issue*, que indican la línea, el error y si la vuelta atrás funcionó. Después corrige en una rama → *pull request* → *merge*.

---

## 13. Gestión del día a día

### Hacer super admin a alguien

- **Con fichero:** `python generar_admin.py crear <SU_USERNAME>` y le pasas el `.key` para que lo adjunte al registrarse.
- **Directamente en la base de datos**, si ya tiene cuenta: **Table Editor → profiles** → `is_admin = true`, o en el SQL Editor:
  ```sql
  update public.profiles set is_admin = true where username = '<SU_USERNAME>';
  ```

  Para quitarlo, lo mismo con `false`.

### Contactos e invitaciones

- Cada usuario tiene un **enlace de invitación** reutilizable (*✉️ Invitar amigos*). Lo puede renovar cuando quiera.
- Registrarse con un enlace, o aceptarlo si ya se tiene cuenta, hace a los dos **contactos el uno del otro**.
- También se puede agregar como contacto a quien comparta grupo contigo.

### Correo y contraseñas

- El correo solo sirve para **recuperar la contraseña**. Lo ve su dueño y el super admin.
- La recuperación solo se envía a correos **confirmados**. Quien no tenga uno debe pedir ayuda al admin.
- **Límites anti-abuso:** 1 correo de confirmación por minuto y 1 de recuperación cada 5 minutos por usuario.
- Los correos enviados se ven en la bandeja *Enviados* de `<CUENTA_GMAIL_APP>` y en Apps Script → **Ejecuciones**.

### Proyecto pausado

Si el proyecto de Supabase pasa **7 días sin uso**, se pausa y la web dará error de conexión. Para reactivarlo: panel de Supabase → **Restore project**. Los datos no se pierden.

### Límites del plan gratuito

- **Supabase:** 500 MB de base de datos, 50.000 usuarios activos al mes y 500.000 ejecuciones de Edge Functions al mes.
- **Google Apps Script:** 100 correos al día.

---

## 14. Problemas frecuentes

| Problema                                                | Solución                                                                        |
| ------------------------------------------------------- | -------------------------------------------------------------------------------- |
| La página se queda en *"Cargando…"* o en blanco        | ¿Se ha abierto con doble clic (`file://`)? Usa Live Server o GitHub Pages. Si no, mira la consola (F12) |
| Consola: *"Failed to load module script"* o *"does not provide an export named…"* | Mezcla de archivos viejos y nuevos en la caché: recarga con `Ctrl + F5` |
| Error sobre el **email interno** al registrarse   | Cambia `EMAIL_DOMAIN` en `config.js` (por ejemplo, `"amigoinvisible.app"`) |
| *"Supabase pide confirmar el email"*                  | Desactiva **Confirm email** (paso 5.1)                                     |
| *"No hay conexión con el servidor"*                  | Proyecto pausado (*Restore project*) o URL mal puesta en `config.js`         |
| *"El sistema de super admin no está inicializado"*   | Falta pegar el SQL de la clave maestra (paso 8.2)                                |
| *"Fichero de admin no válido / caducado / ya usado"* | Genera otro con `crear` y usa exactamente el mismo username                    |
| El chat no llega en tiempo real                         | Vuelve a ejecutar `schema.sql` (la última sección activa el tiempo real)     |
| *"No se pudo contactar con el servicio de correo"*    | La Edge Function `correos` no existe o tiene otro nombre (paso 9.5)            |
| *"No se pudo enviar el correo"*                       | Mira **Edge Functions → correos → Logs** (tabla siguiente)               |
| *"Espera un minuto antes de pedir otro correo"*       | Límite anti-abuso: espera 60 segundos                                           |
| *"¿Has olvidado tu contraseña?"* da error 401       | **Verify JWT** está activado en la Edge Function (paso 9.5.5)             |
| El enlace del correo lleva a una página que no carga   | Falta la URL en **Redirect URLs** (paso 5.2)                               |
| La web publicada no muestra los últimos cambios        | Espera 2 minutos y pulsa `Ctrl + F5`                                           |

**Mensajes en los Logs de la Edge Function**

| Log                                                     | Causa → Solución                                                                    |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `APPS_SCRIPT_URL ⚠️ ... (debería acabar en /exec)` | URL incorrecta → usa la de **aplicación web** (paso 9.3.5)                    |
| `Apps Script: No autorizado`                          | `TOKEN` ≠ `APPS_SCRIPT_TOKEN` → iguálalos y **vuelve a desplegar**       |
| `Apps Script no devolvió JSON (HTTP 401/403)`        | El acceso no es *Cualquier usuario* → **Gestionar implementaciones → ✏️** |
| `Apps Script no devolvió JSON (HTTP 404)`            | URL mal copiada → cópiala de nuevo, actualiza el secreto y vuelve a desplegar       |
| `Service invoked too many times`                      | Límite de 100 correos al día → espera al día siguiente                            |
| `...authorization...`                                 | Falta el permiso del Apps Script → repite el paso 9.3.4                              |

---

## 🔒 Seguridad: qué es secreto y dónde vive

| Dato                                                          | ¿Secreto?                       | Dónde debe estar                                                                  |
| ------------------------------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------- |
| Project URL y Publishable key                                 | No (públicos por diseño)       | `config.js`                                                                      |
| Código de la web, `schema.sql`, Edge Function, Apps Script | No                               | Repositorio                                                                        |
| **Secret key / service_role** de Supabase               | **Sí**                    | Solo en el panel de Supabase (la Edge Function la recibe de serie)                 |
| **Contraseña de la base de datos**                     | **Sí**                    | Gestor de contraseñas                                                             |
| **Clave maestra de admin** (`clave_maestra.txt`)      | **Sí**                    | `amigo_invisible_admin\`, fuera del repositorio                                  |
| **Ficheros `admin_*.key`**                            | **Sí** (un solo uso)      | `amigo_invisible_admin\` y entregados en mano                                    |
| **`<APPS_SCRIPT_TOKEN>`**                             | **Sí**                    | Propiedad `TOKEN` del Apps Script + secreto de Supabase + gestor de contraseñas |
| `<APPS_SCRIPT_URL>`                                         | Semi (no da acceso sin el token) | Secreto de Supabase                                                                |
| Contraseña de `<CUENTA_GMAIL_APP>`                         | **Sí**                    | Gestor de contraseñas                                                             |
| `.env` (notas locales)                                      | **Sí**                    | Solo en tu PC, excluido por `.gitignore`                                         |

**Reglas de oro**

- Antes de cada `git commit`, revisa `git status`: nunca deben aparecer `.env`, `*.key` ni `clave_maestra.txt`.
- La seguridad de los datos la imponen las **reglas RLS** del servidor. Cada usuario solo puede leer:
  - **su propia** asignación del sorteo;
  - los grupos y el chat de los grupos a los que pertenece;
  - su propio correo.
- Las contraseñas de los usuarios las guarda Supabase cifradas (bcrypt) en `auth.users`. Nadie, ni el admin, puede verlas.
- Si se filtra algún secreto:
  - **`APPS_SCRIPT_TOKEN`**: genera otro y actualízalo en el Apps Script y en Supabase.
  - **Clave maestra de admin**: `python generar_admin.py init --forzar`.
  - **Secret key de Supabase**: *Project Settings → API Keys → Roll*.
