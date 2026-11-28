# Amigo Invisible – Guía de instalación desde cero

Pasos para poner la app en marcha desde cero: Supabase como base de datos y GitHub Pages para publicar la web.
Tiempo estimado: 45–60 minutos la primera vez.

> ℹ️ Los paneles de Supabase y GitHub cambian de vez en cuando. Si algún menú no se llama exactamente igual, busca el más parecido.

**Índice**
1. [Requisitos](#1-requisitos)
2. [Crear el proyecto en Supabase](#2-crear-el-proyecto-en-supabase)
3. [Configurar el inicio de sesión](#3-configurar-el-inicio-de-sesión)
4. [Conectar la web con Supabase (config.js)](#4-conectar-la-web-con-supabase-configjs)
5. [Crear la base de datos](#5-crear-la-base-de-datos)
6. [Preparar el sistema de super admin](#6-preparar-el-sistema-de-super-admin)
7. [Probar en local](#7-probar-en-local)
8. [Subir el código a GitHub](#8-subir-el-código-a-github)
9. [Publicar con GitHub Pages](#9-publicar-con-github-pages)
10. [Actualizar la web más adelante](#10-actualizar-la-web-más-adelante)
11. [Gestión del día a día](#11-gestión-del-día-a-día)
12. [Problemas frecuentes](#12-problemas-frecuentes)

---

## 1. Requisitos

| Herramienta | Para qué | Cómo conseguirla |
|---|---|---|
| **Cuenta de GitHub** | Alojar la web y entrar en Supabase | https://github.com/signup |
| **Git** | Subir el código | https://git-scm.com/download/win (opciones por defecto) |
| **Python 3** | Script de super admin | https://www.python.org/downloads/ (marca *"Add python.exe to PATH"*) |
| **VS Code** | Editar y probar | https://code.visualstudio.com/ |
| **Extensión Live Server** | Probar la web en local | En VS Code: `Ctrl + Shift + X` → busca **Live Server** (Ritwick Dey) → **Install** |

Para comprobar que Git y Python funcionan, abre una terminal (en VS Code: menú **Terminal → New Terminal**) y ejecuta:
```
git --version
python --version
```
Las dos órdenes deben mostrar un número de versión.

**Estructura de carpetas esperada:**
```
Desktop\
├── amigo_invisible\          ← la web (se sube a GitHub)
│   ├── index.html, app.js, i18n.js, styles.css, config.js
│   ├── vendor\supabase.js
│   ├── supabase\schema.sql
│   └── .gitignore, .env, SETUP_SUPABASE.md
└── amigo_invisible_admin\    ← script de admin (NUNCA se sube)
    └── generar_admin.py
```

---

## 2. Crear el proyecto en Supabase

1. Entra en **https://supabase.com** → **Start your project** → **Continue with GitHub**. Es gratis y no pide tarjeta.
2. Si te pide crear una **organización**:

   | Campo | Valor |
   |---|---|
   | Name | El que quieras, por ejemplo `amigo-invisible-org` |
   | Type | `Personal` |
   | Plan | **Free – $0/month** |

3. Pulsa **New project**:

   | Campo | Valor |
   |---|---|
   | Project name | `amigo-invisible` |
   | Database password | Pulsa **Generate a password** y guárdala en un gestor de contraseñas, **no** en la carpeta del proyecto |
   | Region | **West EU (Paris)** o **Central EU (Frankfurt)** |

   Si aparecen opciones como *"Enable Data API"* o *"Enable automatic RLS"*, **déjalas activadas**.
4. Pulsa **Create new project** y espera 1–2 minutos.

---

## 3. Configurar el inicio de sesión

Los usuarios entran con **username**. Por debajo, la web lo convierte en un email interno que nunca se usa para enviar correos (`pepe@amigo-invisible.local`). Por eso hay que desactivar la confirmación por email.

1. En el menú lateral: **Authentication → Sign In / Providers** (o *Providers → Email*).
2. Configura:

   | Opción | Valor |
   |---|---|
   | **Email** (Enable Email provider) | ✅ Activado |
   | **Allow new users to sign up** | ✅ Activado |
   | **Confirm email** | ❌ **DESACTIVADO** |

3. Recomendado: en la misma pantalla o en **Authentication → Policies**, pon **Minimum password length = 8**.
4. Pulsa **Save**.

---

## 4. Conectar la web con Supabase (config.js)

1. En Supabase: **Project Settings** (engranaje) → **Data API** → copia la **Project URL**, del tipo `https://abcdefghijkl.supabase.co`, **sin** `/rest/v1/` al final.
2. **Project Settings → API Keys** → copia la **Publishable key** (`sb_publishable_...`). Si no aparece, usa la **anon / public** de *Legacy API Keys*.
3. Abre `config.js` y pon los dos valores:
   ```js
   window.APP_CONFIG = {
     SUPABASE_URL: "https://abcdefghijkl.supabase.co",
     SUPABASE_KEY: "sb_publishable_...",
     EMAIL_DOMAIN: "amigo-invisible.local",
   };
   ```

✅ Estos dos valores **son públicos por diseño**: los datos están protegidos por las reglas de seguridad (RLS) de la base de datos.

⛔ **NUNCA** pongas en `config.js`, ni en ningún archivo del proyecto, la **Secret key** (`sb_secret_...`), la **service_role key** ni la **contraseña de la base de datos**.

---

## 5. Crear la base de datos

1. Abre [supabase/schema.sql](supabase/schema.sql) en VS Code → `Ctrl + A` → `Ctrl + C`.
2. En Supabase: **SQL Editor** → **New query** → pega → **Run** (o `Ctrl + Enter`).
3. Debe salir **"Success. No rows returned"**. Si avisa de *operaciones destructivas*, confirma: es normal, porque el script quita permisos por defecto.
4. En **Table Editor** deben aparecer las tablas: `profiles`, `contacts`, `groups`, `group_members`, `assignments`, `messages`, `admin_secret` y `admin_tokens_usados`.
5. **Advisors → Security Advisor → Refresh**: no debe haber avisos en rojo (**Error**). Los amarillos (*leaked password protection*, *OTP expiry*…) se pueden ignorar.

> El archivo se puede volver a ejecutar entero sin perder datos (por ejemplo, si se actualiza).

---

## 6. Preparar el sistema de super admin

El script está en `C:\Users\javie\Desktop\amigo_invisible_admin\generar_admin.py`, **fuera** del proyecto.

1. En una terminal:
   ```
   cd C:\Users\javie\Desktop\amigo_invisible_admin
   python generar_admin.py init
   ```
   Se crea `clave_maestra.txt` y se muestra una línea SQL del tipo `insert into public.admin_secret ...`.
2. Copia esa línea → Supabase → **SQL Editor** → **New query** → pega → **Run**.
3. Genera tu fichero de admin con el username que vas a usar:
   ```
   python generar_admin.py crear TU_USERNAME
   ```
   Se crea `admin_TU_USERNAME.key`, válido **24 horas** y para **un solo uso**. Para darle más tiempo: `--horas 72`.

| Comando | Qué hace |
|---|---|
| `python generar_admin.py init` | Crea la clave maestra (solo la primera vez) |
| `python generar_admin.py sql` | Vuelve a mostrar el SQL de la clave maestra |
| `python generar_admin.py crear USERNAME` | Genera un fichero de admin para ese username |
| `python generar_admin.py init --forzar` | Crea una clave nueva: los ficheros antiguos dejan de valer y hay que volver a pegar el SQL |

---

## 7. Probar en local

1. En VS Code, clic derecho sobre `index.html` → **Open with Live Server**. Se abre el navegador.
2. Arriba a la derecha puedes elegir el idioma: 🇪🇸 / 🇬🇧 / 🇩🇪.
3. **Tu cuenta de admin:** pestaña **Registrarse** → **Super admin** → nombre, **el mismo username del fichero** y contraseña → adjunta el `.key` → **Crear cuenta**. En la barra superior debe aparecer la etiqueta **admin**.
4. **Usuarios de prueba:** abre una ventana de **incógnito** (`Ctrl + Shift + N`) y registra 2 o 3 usuarios normales. Para tener varias sesiones a la vez, usa otro navegador u otro perfil.
5. Como admin: **Panel admin → + Crear grupo** con esos usuarios.
6. Comprueba que:
   - [ ] cada usuario ve el grupo y **solo su** asignación (botón *Mostrar*);
   - [ ] el chat llega en tiempo real a la otra ventana;
   - [ ] un usuario puede **agregar a contactos** a otros participantes y crear su propio grupo con ellos;
   - [ ] como admin ves la tabla **quién regala a quién**, puedes añadir y quitar personas (se repite el sorteo), repetir el sorteo y eliminar usuarios.

---

## 8. Subir el código a GitHub

### 8.1 Configurar Git (solo la primera vez en este PC)
```
git config --global user.name "Tu nombre"
git config --global user.email "el-email-de-tu-cuenta-de-github"
```

### 8.2 Crear el repositorio en GitHub
1. Entra en https://github.com/new.
2. **Repository name:** `amigo-invisible`.
3. Visibilidad: **Public**. GitHub Pages es gratis solo con repositorios públicos.
4. **No** marques *Add a README*, *.gitignore* ni *license*.
5. Pulsa **Create repository**.

### 8.3 Subir los archivos
En una terminal, **dentro de la carpeta del proyecto**:
```
cd C:\Users\javie\Desktop\amigo_invisible
git init
git add .
git status
```

⚠️ **Revisa la lista de `git status` antes de seguir.**
- **NO** debe aparecer: `.env`, ningún `.key`, `clave_maestra.txt` ni `generar_admin.py`.
- **SÍ** deben aparecer: `index.html`, `app.js`, `i18n.js`, `styles.css`, `config.js`, `vendor/supabase.js`, `supabase/schema.sql`, `.gitignore` y `SETUP_SUPABASE.md`.

Si todo está bien:
```
git commit -m "Primera versión"
git branch -M main
git remote add origin https://github.com/gavisgg/amigo-invisible.git
git push -u origin main
```

La primera vez que hagas `push` se abrirá una ventana para **iniciar sesión en GitHub** (Git Credential Manager). Elige *Sign in with your browser* y autoriza. Ya no te lo volverá a pedir.

Al recargar la página del repositorio en GitHub deberías ver los archivos.

---

## 9. Publicar con GitHub Pages

1. En el repositorio de GitHub: **Settings → Pages**.
2. En **Build and deployment**:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main` y carpeta `/ (root)` → **Save**
3. Espera 1–2 minutos y recarga la página. Aparecerá: *"Your site is live at `https://gavisgg.github.io/amigo-invisible/`"*.
4. En Supabase: **Authentication → URL Configuration → Site URL** → pega esa URL → **Save**.
5. Abre la URL y entra con tu cuenta de admin. Los datos son los mismos que en local, porque la base de datos es la misma.

🎉 Ya puedes compartir el enlace con tus amigos.

---

## 10. Actualizar la web más adelante

Cada vez que cambies algún archivo de la web:
```
cd C:\Users\javie\Desktop\amigo_invisible
git add .
git status
git commit -m "Describe el cambio"
git push
```
GitHub Pages se actualiza solo en 1–2 minutos. Si no ves los cambios, recarga sin caché con `Ctrl + F5`.

Si cambia `supabase/schema.sql`, además hay que **volver a ejecutarlo** en el SQL Editor de Supabase (paso 5).

---

## 11. Gestión del día a día

### Hacer super admin a alguien
- **Con fichero:** `python generar_admin.py crear SU_USERNAME` y le pasas el `.key` para que lo adjunte al registrarse.
- **Directamente desde la base de datos**, si ya tiene cuenta. Elige una de estas dos formas:
  - Supabase → **Table Editor → profiles** → busca su fila → marca `is_admin` = `true` → **Save**.
  - O en el **SQL Editor**:
    ```sql
    update public.profiles set is_admin = true where username = 'su_username';
    ```
- **Quitar el admin:** lo mismo, pero con `false`.

El cambio se ve cuando esa persona recarga la página.

### Proyecto pausado
Si el proyecto pasa **7 días sin uso**, Supabase lo pausa y la web mostrará un error de conexión. Entra en el panel de Supabase → **Restore project**. Los datos no se pierden.

---

## 12. Problemas frecuentes

| Problema | Solución |
|---|---|
| Al registrarse sale un error sobre el **email interno** | Cambia `EMAIL_DOMAIN` en `config.js`, por ejemplo a `"amigoinvisible.app"`, y vuelve a probar |
| *"Cuenta creada, pero Supabase pide confirmar el email"* | Desactiva **Confirm email** (paso 3) |
| *"No hay conexión con el servidor"* | Proyecto pausado (ver sección 11) o URL mal puesta en `config.js` |
| *"El sistema de super admin no está inicializado"* | Falta pegar el SQL de la clave maestra (paso 6.2) |
| *"Fichero de admin no válido / caducado / ya usado"* | Genera uno nuevo con `crear` y usa exactamente el mismo username |
| La web en GitHub no muestra los últimos cambios | Espera 2 minutos y pulsa `Ctrl + F5` |
| Los mensajes del chat no llegan en tiempo real | Vuelve a ejecutar `schema.sql`: la última sección activa el tiempo real |
| Un usuario nuevo no puede crear grupos | Necesita contactos: el admin debe meterlo antes en un grupo con otras personas |

---

## ⚠️ Seguridad: qué NUNCA se sube a GitHub

| Dato | Dónde debe estar |
|---|---|
| Secret / service_role key | Solo en el panel de Supabase |
| Contraseña de la base de datos | Gestor de contraseñas |
| `.env` | Carpeta del proyecto, excluido por `.gitignore` |
| `generar_admin.py`, `clave_maestra.txt`, `*.key` | `amigo_invisible_admin\`, fuera del proyecto |

Lo que **sí** es público y no pasa nada: la Project URL, la Publishable key (en `config.js`) y todo el código de la web.

Límites del plan gratuito: 500 MB de base de datos y 50.000 usuarios activos al mes. Más que suficiente para esto.
