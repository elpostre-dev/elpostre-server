const { seasonSql } = require('../../services/season')

exports.up = async function (knex) {
    await knex.schema.alterTable('Orders', table => {
        table.integer('iSeason')
        table.integer('iFolio')
        table.string('eChannel')
    })

    // Folios para pedidos existentes (incluye borrados para no reutilizar números)
    await knex.raw(`UPDATE "Orders" SET "iSeason" = ${seasonSql('"created_at"')}`)
    await knex.raw(`
        UPDATE "Orders" o SET "iFolio" = n.rn
        FROM (
            SELECT "sOrderId",
                   ROW_NUMBER() OVER (PARTITION BY "iSeason" ORDER BY "created_at", "sOrderId") AS rn
            FROM "Orders"
        ) n
        WHERE o."sOrderId" = n."sOrderId"
    `)

    await knex.raw(`ALTER TABLE "Orders" ADD CONSTRAINT "orders_season_folio_unique" UNIQUE ("iSeason", "iFolio")`)
    await knex.raw(`ALTER TABLE "Orders" ADD CONSTRAINT "orders_echannel_check"
        CHECK ("eChannel" IS NULL OR "eChannel" IN ('Mostrador', 'Teléfono', 'WhatsApp'))`)

    await knex.schema.createTable('FolioCounters', table => {
        table.integer('iSeason').primary()
        table.integer('iLast').notNullable().defaultTo(0)
    })
    await knex.raw(`
        INSERT INTO "FolioCounters" ("iSeason", "iLast")
        SELECT "iSeason", MAX("iFolio") FROM "Orders" GROUP BY "iSeason"
    `)
}

exports.down = async function (knex) {
    await knex.schema.dropTable('FolioCounters')
    await knex.raw(`ALTER TABLE "Orders" DROP CONSTRAINT IF EXISTS "orders_echannel_check"`)
    await knex.raw(`ALTER TABLE "Orders" DROP CONSTRAINT IF EXISTS "orders_season_folio_unique"`)
    await knex.schema.alterTable('Orders', table => {
        table.dropColumn('iSeason')
        table.dropColumn('iFolio')
        table.dropColumn('eChannel')
    })
}
