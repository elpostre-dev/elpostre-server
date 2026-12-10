const express = require('express')
const aH = require('express-async-handler')
const catController = require('../controllers/categories.controller')
const valid = require('../middlewares/validations')
const { celebrate } = require('celebrate')

const router = express.Router();

router.route('/')
    .get(celebrate({ query: valid.catalogQuery }), aH(catController.getCats))
    .post(celebrate({ body: valid.createCatBody }), aH(catController.createCat))

router.route('/:sCategoryId')
    .get(celebrate({ params: valid.catParams }), aH(catController.getCat))
    .put(celebrate({ params: valid.catParams, body: valid.updateCatBody }), aH(catController.updateCat))
    .delete(celebrate({ params: valid.catParams }), aH(catController.deleteCat))

module.exports = router;
