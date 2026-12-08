const express = require('express');
const orderController = require('../controllers/orders.controller')
const valid = require('../middlewares/validations')
const { celebrate } = require('celebrate')
const aH = require('express-async-handler')

const router = express.Router();

router.route('/').get(celebrate({ query: valid.getOrdersQuery }), aH(orderController.getOrders)).post(celebrate({ body: valid.createOrderBody }), aH(orderController.createOrder))

router.route('/:sOrderId').patch(celebrate({ params: valid.orderParams, body: valid.markDeliveredOrder }), aH(orderController.markDelivered)).put(celebrate({ params: valid.orderParams, body: valid.editOrderBody }), aH(orderController.editOrder)).delete(celebrate({ params: valid.orderParams }), aH(orderController.deleteOrder))

router.route('/:sOrderId/payments')
    .get(celebrate({ params: valid.orderParams }), aH(orderController.getPayments))
    .post(celebrate({ params: valid.orderParams, body: valid.paymentBody }), aH(orderController.createPayment))

module.exports = router;
