const Order = require('../models/orders.model')
const Clients = require('../models/clients.model')
const OrderProducts = require('../models/orderProducts.model')
const Products = require('../models/products.model')
const Payment = require('../models/payments.model')
const MyError = require('../utils/myError');
const i_services = require('../services/index_services')
const { seasonSql } = require('../services/season')

// Sucursal única desde que cerró Lomas
const DEFAULT_ESTABLISHMENT = 'Mississippi'

const currentSeason = async (trx) => {
    const { rows } = await (trx || Order.knex()).raw(`SELECT ${seasonSql('now()')} AS "iSeason"`)
    return rows[0].iSeason
}

// Siguiente folio de la temporada actual. Atómico: nunca se repite ni se reutiliza.
const nextFolio = async (trx) => {
    const { rows } = await trx.raw(`
        INSERT INTO "FolioCounters" ("iSeason", "iLast")
        VALUES (${seasonSql('now()')}, 1)
        ON CONFLICT ("iSeason") DO UPDATE SET "iLast" = "FolioCounters"."iLast" + 1
        RETURNING "iSeason", "iLast"
    `)
    return { iSeason: rows[0].iSeason, iFolio: rows[0].iLast }
}

// Si dPaid no coincide con el historial (p. ej. lo editó la versión anterior del
// sistema), registra la diferencia como movimiento para no perder ese dinero
// al recalcular.
const syncPaymentHistory = async (sOrderId, trx) => {
    const { rows } = await trx.raw(`
        SELECT o."dPaid", COALESCE(SUM(p."dAmount"), 0)::int AS "dSum", COUNT(p.*)::int AS "n"
        FROM "Orders" o LEFT JOIN "Payments" p ON p."sOrderId" = o."sOrderId"
        WHERE o."sOrderId" = ?
        GROUP BY o."dPaid"
    `, [sOrderId])
    if (!rows.length) return
    const { dPaid, dSum, n } = rows[0]
    const diff = (dPaid || 0) - dSum
    if (diff === 0) return
    await Payment.query(trx).insert({
        sOrderId,
        eConcept: n === 0 ? 'Saldo inicial' : 'Corrección',
        dAmount: diff,
        eMethod: null,
        sComment: 'Ajuste automático: monto pagado registrado fuera del historial',
    })
}
exports.syncPaymentHistory = syncPaymentHistory

// Recalcula Orders.dPaid como la suma de su historial de pagos
const recalcPaid = async (sOrderId, trx) => {
    await trx.raw(`
        UPDATE "Orders" SET "dPaid" = COALESCE(
            (SELECT ROUND(SUM("dAmount")) FROM "Payments" WHERE "sOrderId" = ?), 0
        ), "updated_at" = now()
        WHERE "sOrderId" = ?
    `, [sOrderId, sOrderId])
}

const findOrCreateClient = async ({ sName, sLastname, sPhone }, trx) => {
    let client = await Clients.query(trx).modify('checkClient', { sName, sLastname, sPhone })
    if (!client) {
        client = await Clients.query(trx).modify('createClient', { sName, sLastname, sPhone })
    }
    return client
}

// allowInactive: IDs de productos que ya estaban en el pedido. Al editar se
// conservan aunque se hayan desactivado en el Catálogo; los productos nuevos
// (y todos los de un pedido nuevo) deben estar activos.
const insertProducts = async (sOrderId, aProducts, trx, allowInactive = new Set()) => {
    for (const prod of aProducts) {
        const product = allowInactive.has(prod.sProductId)
            ? await Products.query(trx).findById(prod.sProductId)
            : await Products.query(trx).modify('getProduct', prod.sProductId)
        if (!product) throw new MyError(404, 'Producto no encontrado o inactivo: ' + prod.sName)
        await OrderProducts.query(trx).modify('newOrderProduct', {
            sOrderId,
            sProductId: prod.sProductId,
            dPrice: prod.dPrice,
            dQuantity: prod.dQuantity
        })
    }
}

exports.getOrders = async function (req, res, next) {
    let { fromDate, toDate } = req.query
    if (toDate) {
        toDate = new Date(toDate)
        toDate.setDate(toDate.getDate() + 1)
    }

    const orders = await Order.query().modify(queryBuilder => {
        queryBuilder
            .skipUndefined()
            .modify('getOrders', { fromDate, toDate });
    });

    const iSeason = await currentSeason()
    const { count } = await Order.query()
        .where({ iSeason, bActive: true })
        .count('* as count')
        .first()

    res.status(200).json({
        status: 'success',
        data: orders,
        meta: { iSeason, totalSeason: Number(count) }
    })
}

exports.markDelivered = async function (req, res, next) {
    const { sOrderId } = req.params
    const { bDelivered } = req.body

    // verify order
    const order = await Order.query().modify('getOrder', sOrderId)
    if (!order) return next(new MyError(404, "Orden no encontrada."))

    // update order
    const orderDelivered = await Order.query().modify('markDelivered', { sOrderId, bDelivered })

    res.status(200).json({
        status: 'success',
        data: orderDelivered
    })
}

exports.editOrder = async function (req, res, next) {
    const { sName, sLastname, sPhone, dTotal, sSalesAgent, aProducts, sComment, eChannel } = req.body
    let { tHour, tDay } = req.body
    const { sOrderId } = req.params

    const existing = await Order.query().modify('getOrder', sOrderId)
    if (!existing || !existing.bActive) return next(new MyError(404, 'Orden no encontrada.'))

    tDay = tDay.split('T')[0]
    tHour = i_services.convertTime12to24(tHour)

    // Folio, temporada, sucursal y pagos no se tocan al editar
    const updatedOrder = await Order.transaction(async trx => {
        const client = await findOrCreateClient({ sName, sLastname, sPhone }, trx)
        const order = await Order.query(trx).modify('editOrder', sOrderId, {
            sClientId: client.sClientId, dTotal, tDay, tHour, sSalesAgent, sComment, eChannel
        })
        const previous = await OrderProducts.query(trx).select('sProductId').where('sOrderId', sOrderId)
        await OrderProducts.query(trx).modify('deleteProducts', sOrderId)
        await insertProducts(sOrderId, aProducts, trx, new Set(previous.map(p => p.sProductId)))
        return order
    })

    res.status(200).json({
        status: 'success',
        message: 'Pedido actualizado exitosamente.',
        data: updatedOrder,
    })
}

exports.deleteOrder = async function (req, res, next) {
    const { sOrderId } = req.params;
    // verify order
    const order = await Order.query().modify('deleteOrder', sOrderId)
    if (!order) return next(new MyError(404, "Orden no encontrada."))

    res.status(200).json({
        status: 'success',
        message: 'Pedido borrado exitosamente.',
        data: order,
    })
}

exports.createOrder = async function (req, res, next) {
    const { sClientName, sClientLastname, sClientPhone, dTotal, tDay, tHour, sSalesAgent, aProducts, sComment, eChannel, oInitialPayment } = req.body

    if (oInitialPayment && oInitialPayment.dAmount > dTotal) {
        return next(new MyError(400, 'El anticipo no puede ser mayor al total del pedido.'))
    }

    const order = await Order.transaction(async trx => {
        const client = await findOrCreateClient({ sName: sClientName, sLastname: sClientLastname, sPhone: sClientPhone }, trx)
        const { iSeason, iFolio } = await nextFolio(trx)

        const newOrder = await Order.query(trx).modify('createOrder', {
            sClientId: client.sClientId,
            eEstablishment: DEFAULT_ESTABLISHMENT,
            dTotal, dPaid: 0, tDay, tHour, sSalesAgent,
            bDelivery: false,
            sComment, eChannel, iSeason, iFolio
        })
        await insertProducts(newOrder.sOrderId, aProducts, trx)

        if (oInitialPayment && oInitialPayment.dAmount > 0) {
            await Payment.query(trx).insert({
                sOrderId: newOrder.sOrderId,
                eConcept: 'Anticipo',
                dAmount: oInitialPayment.dAmount,
                eMethod: oInitialPayment.eMethod,
                sComment: '',
                sUserId: req.user && req.user.sUserId
            })
            await recalcPaid(newOrder.sOrderId, trx)
        }
        // Devolver el pedido ya con dPaid actualizado (incluye el anticipo)
        return Order.query(trx).findById(newOrder.sOrderId)
    })

    res.status(201).json({
        status: 'success',
        message: 'Pedido creado exitosamente.',
        data: order,
    })
}

// ——— Pagos ———

exports.getPayments = async function (req, res, next) {
    const { sOrderId } = req.params
    const payments = await Payment.query().modify('byOrder', sOrderId)
    res.status(200).json({ status: 'success', data: payments })
}

exports.createPayment = async function (req, res, next) {
    const { sOrderId } = req.params
    const { eConcept, eMethod, sComment } = req.body
    const amount = Number(req.body.dAmount)

    const result = await Order.transaction(async trx => {
        // Bloquea el pedido para que dos pagos simultáneos no se pisen
        const order = await Order.query(trx).findById(sOrderId).forUpdate()
        if (!order || !order.bActive) throw new MyError(404, 'Orden no encontrada.')
        await syncPaymentHistory(sOrderId, trx)

        const balance = order.dTotal - order.dPaid
        let signed = amount
        if (eConcept === 'Anticipo' || eConcept === 'Abono') {
            if (amount > balance) {
                throw new MyError(400, `El pago ($${amount}) es mayor al saldo pendiente ($${balance}).`)
            }
        } else if (eConcept === 'Devolución') {
            if (amount > order.dPaid) {
                throw new MyError(400, `La devolución ($${amount}) es mayor a lo pagado ($${order.dPaid}).`)
            }
            signed = -amount
        } else if (eConcept === 'Corrección') {
            const newPaid = order.dPaid + amount
            if (newPaid < 0 || newPaid > order.dTotal) {
                throw new MyError(400, 'La corrección dejaría el total pagado fuera del rango del pedido.')
            }
        }

        await Payment.query(trx).insert({
            sOrderId,
            eConcept,
            dAmount: signed,
            eMethod: eMethod || null,
            sComment: sComment || '',
            sUserId: req.user && req.user.sUserId
        })
        await recalcPaid(sOrderId, trx)

        const updated = await Order.query(trx).findById(sOrderId)
        const payments = await Payment.query(trx).modify('byOrder', sOrderId)
        return { order: updated, payments }
    })

    res.status(201).json({
        status: 'success',
        message: 'Pago registrado.',
        data: result
    })
}
