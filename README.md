# elpostre-server

API del sistema de pedidos de temporada de El Postre (Express + Knex/Objection + PostgreSQL).
En producción corre en **Koyeb** y se publica solo con cada push a `main`.

La documentación general (arquitectura, base de datos, folios, pagos) está en `DOCUMENTACION.md`, en la carpeta que contiene los dos repos.

## Requisitos

- Node.js 16 o superior
- PostgreSQL 16 local (`brew install postgresql@16 && brew services start postgresql@16`)
- `psql` y `pg_dump` (vienen con PostgreSQL)

## Correr en local

### 1. Instalar dependencias

```bash
npm install
```

### 2. Crear la base de datos local con una copia de producción

```bash
# Respaldo de producción (solo lectura). La contraseña está en Koyeb → database → Connection details
PGPASSWORD='<contraseña>' PGSSLMODE=require pg_dump \
  -h ep-wandering-poetry-a4pw8q0g.us-east-1.pg.koyeb.app -U koyeb-adm -d koyebdb \
  --no-owner --no-privileges -f ../backups/respaldo.sql

createdb elpostre_local
psql -d elpostre_local -f ../backups/respaldo.sql
```

Si prefieres empezar desde cero en lugar de usar una copia:

```bash
createdb elpostre_local
npx knex migrate:latest --env development   # crea las tablas (ver variables abajo)
npx knex seed:run --env development   # categorías y productos
```

### 3. Variables de entorno

> ⚠️ **Cuidado:** el `.env` de producción tiene `NODE_ENV=production` y apunta a la base de datos **real** de Koyeb. Si corres el server con ese `.env`, vas a escribir en producción.

Para trabajar en local, copia `.env.example` a `.env.development.local` (está ignorado por git) y ajústalo:

```bash
cp .env.example .env.development.local
```

Las variables que ya existen en el ambiente tienen prioridad sobre las del `.env`. Por eso basta con cargar las de desarrollo antes de cada comando:

```bash
export $(grep -v '^#' .env.development.local | xargs)
```

### 4. Migraciones

```bash
npx knex migrate:latest --env development
```

### 5. Levantar el servidor

```bash
PORT=3001 npm run dev      # con nodemon (se reinicia al guardar)
# o
PORT=3001 npm start
```

La API queda en `http://127.0.0.1:3001/api/v1`. Con `NODE_ENV=development`, CORS acepta `http://localhost:8080` (el frontend local).

### Usuarios para entrar

Los usuarios se crean solos al arrancar a partir de `LOMAS_*` y `MISSISSIPPI_*`. Si usas una copia de producción, los usuarios reales ya existen. Para pruebas puedes crear uno solo en tu base local:

```bash
HASH=$(node -e "console.log(require('bcryptjs').hashSync(process.argv[1],10))" 'mi-clave-local')
psql -d elpostre_local -c "INSERT INTO \"Users\" (\"sName\",\"sLastname\",\"sEmail\",\"sPassword\") VALUES ('Prueba','Local','prueba@local.test','$HASH')"
```

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor con nodemon |
| `npm start` | Servidor (lo que usa Koyeb) |
| `npx knex migrate:latest --env <env>` | Aplica migraciones pendientes |
| `npx knex migrate:rollback --env <env>` | Revierte el último lote de migraciones |
| `npx knex seed:run --env development` | Carga categorías y productos. ⚠️ **Borra** esas tablas antes; nunca en producción |

## Estructura

```
app.js / server.js        Express, CORS, rutas, arranque
knexfile.js               Conexión (development usa DB_*_DEV, production usa CLEARDB_*)
routes/ controllers/      Endpoints (/api/v1/...)
models/                   Modelos Objection (Orders, Payments, Clients, Products...)
middlewares/validations.js  Validaciones (celebrate/Joi) con mensajes en español
services/season.js        Temporada y formato de folio (#001)
db/migrations/ db/seeds/  Esquema y datos iniciales
```

## Publicar a producción

1. Hacer un respaldo con `pg_dump` (ver arriba).
2. Si hay migraciones nuevas, correrlas contra producción **antes** de publicar el código:
   ```bash
   # con las variables CLEARDB_* de producción cargadas
   npx knex migrate:latest --env production
   ```
3. Merge o push a `main`: Koyeb hace el build (Buildpack) y publica solo.
4. Revisar en Koyeb → elpostre-server → Console que arrancó bien.

### Escrituras durante el cambio de versión

Entre el paso 2 y el 4 sigue corriendo la versión anterior del servidor. Lo ideal es publicar cuando nadie esté capturando pedidos. Si aun así alguien captura o edita un pedido en ese intervalo, no se pierde nada:

- Al arrancar, el servidor nuevo corre una **reconciliación** (`services/reconcile.js`): asigna folio a los pedidos que no tienen y, si el `dPaid` de un pedido no coincide con su historial, registra la diferencia como movimiento («Saldo inicial» o «Corrección», con comentario «Ajuste automático»). Si no hay nada que reparar, no hace nada.
- Registrar un pago también revisa primero que el historial cuadre, así que un pago nunca borra un monto capturado por la versión anterior.
- Koyeb puede tener las dos versiones vivas unos segundos durante el cambio. Para cubrir eso, después de que el deploy quede «Healthy» corre la reconciliación una vez más:
  ```bash
  # con las variables CLEARDB_* de producción cargadas
  NODE_ENV=production npm run reconcile
  ```

## Catálogo (categorías y productos)

La sección **Catálogo** del cliente usa estos endpoints (todos requieren sesión):

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/categories` · `/products` | Solo activos (los usan los formularios de pedido). `?all=true` incluye inactivos. `/products?sCategoryId=` filtra por categoría |
| POST | `/categories` · `/products` | Crear (`{sName}` · `{sName, sCategoryId, dPrice}`) |
| PUT | `/categories/:id` · `/products/:id` | Editar cualquier campo, incluido `bActive` para reactivar |
| DELETE | `/categories/:id` · `/products/:id` | **Borrado lógico** (`bActive = false`) |

Nunca se borra una fila: las llaves foráneas tienen `ON DELETE CASCADE` y un borrado real eliminaría el producto de los pedidos existentes. Cambiar un precio no afecta pedidos ya registrados, porque cada línea guarda su propio `dPrice`. Un producto de una categoría inactiva no aparece al crear pedidos.
