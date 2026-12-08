exports.up = async function (knex) {
    await knex.schema.createTable('Payments', table => {
        table.uuid('sPaymentId').defaultTo(knex.raw('uuid_generate_v4()')).primary()
        table.uuid('sOrderId').notNullable().references('sOrderId').inTable('Orders').onDelete('CASCADE')
        table.string('eConcept').notNullable()
        table.decimal('dAmount', 12, 2).notNullable()
        table.string('eMethod')
        table.string('sComment').defaultTo('')
        table.uuid('sUserId').references('sUserId').inTable('Users')
        table.timestamps(true, true)
        table.index('sOrderId')
    })
    await knex.raw(`ALTER TABLE "Payments" ADD CONSTRAINT "payments_econcept_check"
        CHECK ("eConcept" IN ('Saldo inicial', 'Anticipo', 'Abono', 'Devolución', 'Corrección'))`)
    await knex.raw(`ALTER TABLE "Payments" ADD CONSTRAINT "payments_emethod_check"
        CHECK ("eMethod" IS NULL OR "eMethod" IN ('Efectivo', 'Tarjeta', 'Transferencia'))`)

    // Lo ya pagado en pedidos anteriores queda como un solo "Saldo inicial" (sin inventar historial)
    await knex.raw(`
        INSERT INTO "Payments" ("sOrderId", "eConcept", "dAmount", "eMethod", "sComment", "created_at", "updated_at")
        SELECT "sOrderId", 'Saldo inicial', "dPaid", NULL, 'Migrado del sistema anterior', "updated_at", "updated_at"
        FROM "Orders" WHERE "dPaid" > 0
    `)
}

exports.down = async function (knex) {
    await knex.schema.dropTable('Payments')
}
