const express = require('express')
const aH = require('express-async-handler')
const productController = require('../controllers/products.controller')
const valid = require('../middlewares/validations')
const { celebrate } = require('celebrate')

const router = express.Router();

router.route('/')
    .get(celebrate({ query: valid.catalogQuery }), aH(productController.getProducts))
    .post(celebrate({ body: valid.productBody }), aH(productController.createProduct))

router.route('/:sProductId')
    .get(celebrate({ params: valid.productParams }), aH(productController.getProduct))
    .put(celebrate({ body: valid.productUpdateBody, params: valid.productParams }), aH(productController.updateProduct))
    .delete(celebrate({ params: valid.productParams }), aH(productController.deleteProduct))

module.exports = router;
