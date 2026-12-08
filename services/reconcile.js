// Repara datos escritos por la versión anterior del servidor durante el cambio
// de versión (entre correr las migraciones y publicar el código nuevo):
//  - pedidos sin folio -> se les asigna folio de su temporada, en orden de creación
//  - pedidos cuyo dPaid no coincide con su historial -> se registra el ajuste
// Es idempotente: si no hay nada que reparar, no hace nada.
// Corre al arrancar el servidor y también con `npm run reconcile`.
const Order = require('../models/orders.model')
const { seasonSql } = require('./season')

const reconcile = async () => {
    // syncPaymentHistory vive en el controller para reutilizar la misma lógica
    const { syncPaymentHistory } = require('../controllers/orders.controller')

    return Order.transaction(async trx => {
        // Evita que dos instancias reconcilien al mismo tiempo
        await trx.raw('SELECT pg_advisory_xact_lock(20262007)')

        const { rows: sinFolio } = await trx.raw(`
            SELECT "sOrderId" FROM "Orders" WHERE "iFolio" IS NULL ORDER BY "created_at", "sOrderId"
        `)
        for (const { sOrderId } of sinFolio) {
            await trx.raw(`
                WITH s AS (SELECT ${seasonSql('"created_at"')} AS "iSeason" FROM "Orders" WHERE "sOrderId" = ?),
                c AS (
                    INSERT INTO "FolioCounters" ("iSeason", "iLast")
                    SELECT "iSeason", 1 FROM s
                    ON CONFLICT ("iSeason") DO UPDATE SET "iLast" = "FolioCounters"."iLast" + 1
                    RETURNING "iSeason", "iLast"
                )
                UPDATE "Orders" SET "iSeason" = c."iSeason", "iFolio" = c."iLast" FROM c WHERE "sOrderId" = ?
            `, [sOrderId, sOrderId])
        }

        const { rows: descuadrados } = await trx.raw(`
            SELECT o."sOrderId" FROM "Orders" o
            LEFT JOIN "Payments" p ON p."sOrderId" = o."sOrderId"
            GROUP BY o."sOrderId", o."dPaid"
            HAVING COALESCE(o."dPaid", 0) <> COALESCE(SUM(p."dAmount"), 0)
        `)
        for (const { sOrderId } of descuadrados) {
            await syncPaymentHistory(sOrderId, trx)
        }

        return { folios: sinFolio.length, pagos: descuadrados.length }
    })
}

module.exports = { reconcile }

if (require.main === module) {
    reconcile()
        .then(r => { console.log('Reconciliación:', r); process.exit(0) })
        .catch(e => { console.error(e); process.exit(1) })
}
