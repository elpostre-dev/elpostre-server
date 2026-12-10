const { Model, raw } = require('objection')
const { db } = require('../config/db.config')
const path = require('path')
const i_services = require('../services/index_services')


Model.knex(db);

module.exports = class Category extends Model {
    static get tableName() {
        return 'Categories';
    }

    static get idColumn() {
        return 'sCategoryId'
    }

    name() {
        return this.sName
    }

    static get relationMappings() {
        return {
            Products: {
                relation: Model.HasManyRelation,
                modelClass: path.join(__dirname, 'products.model'),
                join: {
                    from: 'Categories.sCategoryId', to: 'Products.sCategoryId'
                }
            }
        }
    }
    $beforeInsert() {
        this.sCategoryId = i_services.insertUUID()
    }

    static modifiers = {
        // Por defecto solo categorías activas; includeInactive para el Catálogo.
        getCategories(query, { includeInactive } = {}) {
            query.select('sCategoryId', 'sName', 'bActive')
            if (!includeInactive) query.where('bActive', true)
            query.orderBy('sName', 'asc')
        },
        getCategory(query, { sCategoryId }) {
            query.findById(sCategoryId)
            query.select('sName', 'sCategoryId', 'bActive')
        },
        createCategory(query, { sName }) {
            query.insertAndFetch({
                sName
            })
        },
        updateCategoryById(query, { sCategoryId, sName, bActive }) {
            const patch = { updated_at: new Date() }
            if (sName !== undefined) patch.sName = sName
            if (bActive !== undefined) patch.bActive = bActive
            query.patchAndFetchById(sCategoryId, patch)
        },
    }
}
