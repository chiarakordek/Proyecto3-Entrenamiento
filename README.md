# Proyecto 3 – MVP de entrenamiento físico

[![Ver la app](https://img.shields.io/badge/Ver_la_app-Render-46E3B7?style=for-the-badge&logo=render&logoColor=white)](https://proyecto3-entrenamiento.onrender.com)

**App en línea:** https://proyecto3-entrenamiento.onrender.com · Entrá con `martina@entrenamiento.test` (entrenadora) o `lucia@entrenamiento.test` (alumna), contraseña `entrenar123`.

> La primera carga puede tardar alrededor de un minuto: en el plan gratis, Render duerme la app cuando no se usa.

El entrenador arma planes de 3 días y los asigna; el alumno registra cada serie y cierra con su esfuerzo y comentarios; el entrenador compara lo prescrito con lo real.

```
front/   React 19 + TypeScript + Vite + Tailwind   (la app)
back/    NestJS 11 + TypeORM + MySQL               (la API: /api)
```

## Cómo levantarlo

Necesitás Node 20 o más y un MySQL corriendo.

**1. Back**

```powershell
cd back
npm install
npm run configurar
```

`npm run configurar` te pregunta el usuario y la contraseña de **tu** MySQL, prueba la conexión, crea la base `proyecto3_entrenamiento` y escribe `back/.env`. Ese archivo es de cada una (cada máquina tiene su MySQL), por eso no se sube al repo: cada integrante corre este comando una vez.

**Con XAMPP sin tocar:** su MySQL viene con usuario `root` sin contraseña, que es justo lo que trae `back/.env.example`. Alcanza con copiarlo (`copy .env.example .env`) y que el MySQL de XAMPP esté prendido. Si le pusiste contraseña, cambiá `DB_PASSWORD` (o usá `npm run configurar`).

Después levantá el back. La primera vez crea las 12 tablas del DER ([`docs/DER.md`](docs/DER.md)), la tabla de auditoría de logros y carga los datos de prueba:

```powershell
npm run start:dev
```

Queda en http://localhost:3010/api.

**2. Front** (en otra terminal)

```powershell
cd front
npm install
npm run dev
```

Abrí http://localhost:5174. En desarrollo, el front le pasa las llamadas a `/api` al back (proxy de Vite).

### Sin MySQL

Para probar rápido, en `back/.env` poné `DB_TIPO=sqljs`: la base vive en memoria y se pierde al cerrar el back.

## Usuarios de prueba

Todos con la contraseña `entrenar123` (se cambia con `SEMILLA_PASSWORD` en `back/.env`):

| Email | Quién |
|---|---|
| martina@entrenamiento.test | Entrenadora |
| lucia@entrenamiento.test | Alumna con plan e historial |
| tomas@entrenamiento.test | Alumno que quiere bajar de peso |
| valentina@entrenamiento.test | Alumna con plan |
| joaquin@entrenamiento.test | Alumno nuevo, sin objetivo ni plan |
| sofia@entrenamiento.test | Alumna con cuenta pero sin entrenador (para probar "vincular") |

Para volver a los datos de prueba: `cd back` y `npm run seed` (borra todo y los carga de nuevo).

## Desplegar gratis (Render + TiDB Cloud)

Todo va en un solo servicio: el back sirve también el front, así queda una sola URL. Ninguno de los dos pide tarjeta.

**1. Base de datos: [TiDB Cloud](https://tidbcloud.com)** (compatible con MySQL)

1. Creá una cuenta y un cluster **Starter** (gratis).
2. En **Connect**, generá la contraseña y anotá host, puerto (4000), usuario (empieza con un prefijo, por ejemplo `xxxx.root`) y contraseña.

**2. App: [Render](https://render.com)**

1. **New → Web Service**, conectá GitHub y elegí este repo (rama `main`).
2. Runtime **Node**, plan **Free**, *Build Command* `npm run build`, *Start Command* `npm start`.
3. En **Environment** cargá: `DB_HOST`, `DB_PORT=4000`, `DB_USERNAME`, `DB_PASSWORD` (los de TiDB), `DB_SSL=true` y `JWT_SECRET` (un texto largo cualquiera).
4. **Create Web Service**. La primera vez crea las tablas y carga los usuarios de prueba. La URL queda arriba (`https://….onrender.com`).

En el plan gratis, Render duerme la app tras 15 minutos sin uso: la primera visita después tarda alrededor de un minuto en despertar. Los datos no se pierden porque están en TiDB. Cada push a `main` se vuelve a desplegar solo.

## Tests

```powershell
cd back;  npm test     # reglas del dominio + API completa (base en memoria)
cd front; npm test     # reglas, métricas, capa HTTP y flujos de pantallas
```

Más detalle en [back/README.md](back/README.md) y [front/README.md](front/README.md).
