const Products = require('../models/products.model')
const Categories = require('../models/categories.model')
const MyError = require('../utils/myError')

const assertCategory = async (sCategoryId) => {
    const cat = await Categories.query().findById(sCategoryId)
    if (!cat) throw new MyError(404, 'Categoría no encontrada')
}

// GET /products?sCategoryId=&all=true
exports.getProducts = async function (req, res, next) {
    const { sCategoryId, all } = req.query

    const products = await Products.query().modify('getProducts', {
        sCategoryId,
        includeInactive: all === 'true'
    })

    res.status(200).json({
        status: 'success',
        data: products
    })
}

exports.getProduct = async function (req, res, next) {
    const { sProductId } = req.params

    const product = await Products.query().modify('getProduct', sProductId)
    if (!product) throw new MyError(404, 'Producto no encontrado')

    res.status(200).json({
        status: 'success',
        data: product
    })
}

exports.createProduct = async function (req, res, next) {
    const { sCategoryId, sName, dPrice } = req.body
    await assertCategory(sCategoryId)

    const product = await Products.query().modify('createProduct', {
        sCategoryId,
        sName: sName.trim(),
        dPrice
    })

    res.status(201).json({
        status: 'success',
        data: product
    })
}

exports.updateProduct = async function (req, res, next) {
    const { sProductId } = req.params
    const { sCategoryId, sName, dPrice, bActive } = req.body
    if (sCategoryId !== undefined) await assertCategory(sCategoryId)

    const product = await Products.query().modify('updateProduct', {
        sProductId,
        sCategoryId,
        sName: sName !== undefined ? sName.trim() : undefined,
        dPrice,
        bActive
    })
    if (!product) throw new MyError(404, 'Producto no encontrado')

    res.status(200).json({
        status: 'success',
        data: product
    })
}

// Borrado lógico: los pedidos existentes conservan el producto.
exports.deleteProduct = async function (req, res, next) {
    const { sProductId } = req.params

    const product = await Products.query().modify('updateProduct', { sProductId, bActive: false })
    if (!product) throw new MyError(404, 'Producto no encontrado')

    res.status(200).json({
        status: 'success',
        data: product
    })
}
