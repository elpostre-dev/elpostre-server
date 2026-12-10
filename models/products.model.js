const { Model, raw } = require('objection')
const { db } = require('../config/db.config')
const path = require('path')
const i_services = require('../services/index_services')


Model.knex(db);

module.exports = class Product extends Model {
    static get tableName() {
        return 'Products';
    }

    static get idColumn() {
        return 'sProductId'
    }

    $beforeInsert() {
        this.sProductId = i_services.insertUUID()
    }

    static get relationMappings() {
        return {
            Category: {
                relation: Model.BelongsToOneRelation,
                modelClass: path.join(__dirname, 'categories.model'),
                join: {
                    from: 'Products.sCategoryId', to: 'Categories.sCategoryId'
                }
            },
            OrderProducts: {
                relation: Model.BelongsToOneRelation,
                modelClass: path.join(__dirname, 'orderProducts.model'),
                join: {
                    from: 'Products.sProductId', to: 'OrderProducts.sProductId'
                }
            },
        }
    }

    static modifiers = {
        // Por defecto solo productos activos de categorías activas (formularios de pedido).
        // includeInactive: todos, para la sección de Catálogo.
        getProducts(query, { sCategoryId, includeInactive } = {}) {
            query.select('Products.sProductId', 'Products.sName', 'Products.dPrice', 'Products.sCategoryId', 'Products.bActive')
            if (!includeInactive) {
                query.joinRelated('Category')
                query.where('Products.bActive', true)
                query.where('Category.bActive', true)
            }
            if (sCategoryId) query.where('Products.sCategoryId', sCategoryId)
            query.orderBy('Products.sName', 'asc')
        },
        getProduct(query, sProductId) {
            query.findById(sProductId)
            query.select('sName', 'sProductId', 'dPrice', 'sCategoryId', 'bActive')
            query.where('bActive', true)
        },
        createProduct(query, { sName, dPrice, sCategoryId }) {
            query.insertAndFetch({
                sName,
                dPrice,
                sCategoryId
            })
        },
        updateProduct(query, { sProductId, sCategoryId, sName, dPrice, bActive }) {
            const patch = { updated_at: new Date() }
            if (sCategoryId !== undefined) patch.sCategoryId = sCategoryId
            if (sName !== undefined) patch.sName = sName
            if (dPrice !== undefined) patch.dPrice = dPrice
            if (bActive !== undefined) patch.bActive = bActive
            query.patchAndFetchById(sProductId, patch)
        }
    }
}
