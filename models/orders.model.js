const { Model, raw } = require('objection')
const { db } = require('../config/db.config')
const path = require('path')
const i_services = require('../services/index_services')
const { v4: uuidv4 } = require('uuid');
const { formatFolio } = require('../services/season')

Model.knex(db);

// Etiqueta de tamaño en el resumen del pedido, por ID de categoría (no por
// nombre) para que renombrar la categoría en el Catálogo no la quite.
// IDs de db/seeds/01_Categories.js, iguales en producción.
const SIZE_LABELS = {
    '475f3122-0d05-4604-97f8-8dce04081127': 'Mediano alto', // Pastel mediano alto
    'ee4eaa15-92ee-4c48-ad23-e6648ae8a4f2': 'Mediano bajo', // Pastel mediano bajo
}

module.exports = class Order extends Model {
    static get tableName() {
        return 'Orders';
    }

    static get idColumn() {
        return 'sOrderId'
    }

    static get virtualAttributes() {
        return ['porPagar']
    }

    porPagar() {
        return this.dTotal - this.dPaid
    }

    static get relationMappings() {
        return {
            OrderProducts: {
                relation: Model.HasManyRelation,
                modelClass: path.join(__dirname, 'orderProducts.model'),
                join: {
                    from: 'Orders.sOrderId', to: 'OrderProducts.sOrderId'
                }
            },
            Payments: {
                relation: Model.HasManyRelation,
                modelClass: path.join(__dirname, 'payments.model'),
                join: {
                    from: 'Orders.sOrderId', to: 'Payments.sOrderId'
                }
            },
            Client: {
                relation: Model.BelongsToOneRelation,
                modelClass: path.join(__dirname, 'clients.model'),
                join: {
                    from: 'Orders.sClientId',
                    to: 'Clients.sClientId'
                }
            }
        }
    }

    $beforeInsert() {
        const uuid = uuidv4()
        this.sOrderId = uuid
        this.tHour = i_services.convertTime12to24(this.tHour)
    }

    $afterFind() {
        this.sFolio = formatFolio(this.iFolio)
        if (this.dTotal != null && this.dPaid != null) {
            this.dBalance = this.dTotal - this.dPaid
            if (this.dPaid <= 0) this.ePaymentStatus = 'Sin pagar'
            else if (this.dPaid >= this.dTotal) this.ePaymentStatus = 'Liquidado'
            else this.ePaymentStatus = 'Pago parcial'
        }
        if (!this.tDay) return
        const options = { dateStyle: "medium" }
        this.tDayDisplay = this.tDay.toLocaleDateString('es-MX', options)
        if (this.Client) {
            this.clientFullName = this.Client.sName + ' ' + this.Client.sLastname
        }
        if (this.Payments) {
            this.Payments.sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
        }
        if (this.OrderProducts) {
            this.prodsStr = ''
            this.OrderProducts.forEach(e => {
                const size = SIZE_LABELS[e.Product.sCategoryId]
                this.prodsStr += `${String(e.dQuantity)} ${e.Product.sName}${size ? ' ' + size : ''}\r`
            })
            if (this.prodsStr.length > 0) {
                this.prodsStr = this.prodsStr.substring(0, this.prodsStr.length - 1);
            }
        }
        if (this.tHour) this.tHour = i_services.convertTime24to12(this.tHour)
        if (this.bDelivery) {
            this.bDelivery = 'Si'
        }
        else {
            this.bDelivery = 'No'
        }
    }

    static modifiers = {
        getOrders(query, { fromDate, toDate }) {
            query.select('*')
            query.join('Clients', 'Clients.sClientId', 'Orders.sClientId')
            query.select(db.raw(`to_char("tHour", 'HH:MI') as time`))
            query.withGraphJoined('Client')
            query.withGraphFetched('[OrderProducts, Payments]')
            query.modifyGraph('OrderProducts', graph => {
                graph.withGraphFetched('Product')
                graph.modifyGraph('Product', build => {
                    build.withGraphFetched('Category')
                })
            })
            query.orderBy('tDay')
            query.orderBy('tHour')
            query.orderBy('Clients.sName')
            query.where('bDelivered', false)
            if (fromDate) query.where('tDay', '>=', fromDate)
            if (toDate) query.where('tDay', '<', toDate)
            query.where('Orders.bActive', true)
        },
        getOrder(query, sOrderId) {
            query.findById(sOrderId)
        },
        createOrder(query, {
            sClientId, eEstablishment, dTotal, dPaid, tDay, tHour, sSalesAgent, bDelivery, sComment, eChannel, iSeason, iFolio
        }) {
            query.insert({
                sClientId, eEstablishment, dTotal, dPaid, tDay, tHour, sSalesAgent, bDelivery, sComment, eChannel, iSeason, iFolio
            })
        },
        editOrder(query, sOrderId, {
            sClientId, dTotal, tDay, tHour, sSalesAgent, sComment, eChannel
        }) {
            query.patchAndFetchById(sOrderId, {
                sClientId, dTotal, tDay, tHour, sSalesAgent, sComment, eChannel
            })
        },
        markDelivered(query, { sOrderId, bDelivered }) {
            query.patchAndFetchById(sOrderId, {
                bDelivered
            })
        },
        deleteOrder(query, sOrderId) {
            query.patchAndFetchById(sOrderId, {
                bActive: false
            })
        }
    }
}