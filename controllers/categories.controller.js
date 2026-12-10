const Categories = require('../models/categories.model')
const MyError = require('../utils/myError')

// GET /categories?all=true
exports.getCats = async function (req, res, next) {
    const cats = await Categories.query().modify('getCategories', {
        includeInactive: req.query.all === 'true'
    })

    res.status(200).json({
        status: 'success',
        data: cats
    })
}

exports.getCat = async function (req, res, next) {
    const { sCategoryId } = req.params
    const cat = await Categories.query().modify('getCategory', { sCategoryId })
    if (!cat) throw new MyError(404, 'Categoría no encontrada')

    res.status(200).json({
        status: 'success',
        data: cat
    })
}

exports.createCat = async function (req, res, next) {
    const { sName } = req.body

    const newCat = await Categories.query().modify('createCategory', {
        sName: sName.trim()
    })

    res.status(201).json({
        status: 'success',
        data: newCat
    })
}

exports.updateCat = async function (req, res, next) {
    const { sCategoryId } = req.params
    const { sName, bActive } = req.body

    const cat = await Categories.query().modify('updateCategoryById', {
        sCategoryId,
        sName: sName !== undefined ? sName.trim() : undefined,
        bActive
    })
    if (!cat) throw new MyError(404, 'Categoría no encontrada')

    res.status(200).json({
        status: 'success',
        data: cat
    })
}

// Borrado lógico: sus productos dejan de mostrarse en los pedidos nuevos,
// pero no se modifican y los pedidos existentes no se tocan.
exports.deleteCat = async function (req, res, next) {
    const { sCategoryId } = req.params

    const cat = await Categories.query().modify('updateCategoryById', { sCategoryId, bActive: false })
    if (!cat) throw new MyError(404, 'Categoría no encontrada')

    res.status(200).json({
        status: 'success',
        data: cat
    })
}
