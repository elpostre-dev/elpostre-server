const { Model } = require('objection')
const { db } = require('../config/db.config')
const path = require('path')
const i_services = require('../services/index_services')

Model.knex(db);

module.exports = class Payment extends Model {
    static get tableName() {
        return 'Payments';
    }

    static get idColumn() {
        return 'sPaymentId'
    }

    static get relationMappings() {
        return {
            Order: {
                relation: Model.BelongsToOneRelation,
                modelClass: path.join(__dirname, 'orders.model'),
                join: { from: 'Payments.sOrderId', to: 'Orders.sOrderId' }
            },
            User: {
                relation: Model.BelongsToOneRelation,
                modelClass: path.join(__dirname, 'users.model'),
                join: { from: 'Payments.sUserId', to: 'Users.sUserId' }
            }
        }
    }

    $beforeInsert() {
        this.sPaymentId = i_services.insertUUID()
    }

    $afterFind() {
        // numeric de Postgres llega como string
        if (this.dAmount != null) this.dAmount = Number(this.dAmount)
    }

    static modifiers = {
        byOrder(query, sOrderId) {
            query.where('sOrderId', sOrderId)
            query.orderBy('created_at', 'asc')
        }
    }
}
