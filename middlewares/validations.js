const { Joi } = require('celebrate')
const messages = require('../utils/messages')

const mw = {}

const idOnlyParams = (key, error) =>
    Joi.object().keys({
        [key]: Joi.string().required().error(new Error(error)),
    });

const emailValidation = Joi.string()
    .required()
    .error(new Error(messages.auth.invalidEmail.sp));

const passwordValidation = Joi.string()
    .required()
    .error(new Error('Favor de enviar una contraseña correcta.'));

// AUTH
mw.loginBody = Joi.object().keys({
    email: emailValidation,
    password: passwordValidation,
});

// CATS
mw.createCatBody = Joi.object().keys({
    sName: Joi.string().trim().min(1)
        .required()
        .error(new Error('Favor de ingresar un nombre de categoría válido.')),
});

mw.updateCatBody = Joi.object().keys({
    sName: Joi.string().trim().min(1)
        .error(new Error('Favor de ingresar un nombre de categoría válido.')),
    bActive: Joi.boolean()
        .error(new Error('Favor de indicar si la categoría está activa.')),
}).min(1);

mw.catParams = Joi.object().keys({
    sCategoryId: Joi.string().guid().required()
        .error(new Error('Favor de ingresar un ID de categoría válido')),
});

// ?all=true devuelve también los elementos inactivos (Catálogo)
mw.catalogQuery = Joi.object().keys({
    all: Joi.string().valid('true', 'false'),
    sCategoryId: Joi.string().guid()
        .error(new Error('Favor de ingresar un ID de categoría válido.')),
});

// ORDER
const CHANNELS = ['Mostrador', 'Teléfono', 'WhatsApp']
const METHODS = ['Efectivo', 'Tarjeta', 'Transferencia']

mw.getOrdersQuery = Joi.object().keys({
    fromDate: Joi.date().error(new Error('Favor de ingresar una fecha de inicio válida')),
    toDate: Joi.date().error(new Error('Favor de ingresar una fecha de fin válida')),
});

mw.orderParams = idOnlyParams('sOrderId', 'Favor de ingresar un ID de órden válido')

const channelValidation = Joi.string().valid(...CHANNELS).required()
    .error(new Error('Favor de seleccionar el canal del pedido (Mostrador, Teléfono o WhatsApp).'))

mw.createOrderBody = Joi.object().keys({
    sClientName: Joi.string().required().error(new Error('Favor de ingresar un nombre de cliente válido')),
    sClientLastname: Joi.string().required().error(new Error('Favor de ingresar un apellido de cliente válido')),
    sClientPhone: Joi.string().required().error(new Error('Favor de ingresar un teléfono de cliente válido')),
    dTotal: Joi.number().integer().required().min(0).error(new Error('Favor de ingresar un valor de órden total válido')),
    tDay: Joi.string().required().error(new Error('Favor de ingresar un día de entrega válido')),
    tHour: Joi.string().required().error(new Error('Favor de ingresar un horario de entrega válido')),
    sSalesAgent: Joi.string().required().error(new Error('Favor de ingresar quién atendió')),
    aProducts: Joi.array().min(1).required().error(new Error('Favor de ingresar productos válidos')),
    sComment: Joi.string().allow('').error(new Error('Favor de ingresar un comentario de órden válido')),
    eChannel: channelValidation,
    oInitialPayment: Joi.object().keys({
        dAmount: Joi.number().integer().min(0).required(),
        eMethod: Joi.string().valid(...METHODS).required(),
    }).allow(null).error(new Error('Favor de ingresar un anticipo válido (monto entero y método de pago).')),
});

mw.editOrderBody = Joi.object().keys({
    sName: Joi.string().required().error(new Error('Favor de ingresar un nombre de cliente válido')),
    sLastname: Joi.string().required().error(new Error('Favor de ingresar un apellido de cliente válido')),
    sPhone: Joi.string().required().error(new Error('Favor de ingresar un teléfono de cliente válido')),
    dTotal: Joi.number().integer().required().min(0).error(new Error('Favor de ingresar un valor de órden total válido')),
    tDay: Joi.string().required().error(new Error('Favor de ingresar un día de entrega válido')),
    tHour: Joi.string().required().error(new Error('Favor de ingresar un horario de entrega válido')),
    sSalesAgent: Joi.string().required().error(new Error('Favor de ingresar quién atendió')),
    aProducts: Joi.array().min(1).required().error(new Error('Favor de ingresar productos válidos')),
    sComment: Joi.string().allow('').error(new Error('Favor de ingresar un comentario de órden válido')),
    eChannel: channelValidation,
});

mw.paymentBody = Joi.object().keys({
    eConcept: Joi.string().valid('Anticipo', 'Abono', 'Devolución', 'Corrección').required()
        .error(new Error('Favor de seleccionar un concepto de pago válido.')),
    dAmount: Joi.when('eConcept', {
        is: 'Corrección',
        then: Joi.number().integer().invalid(0).required(),
        otherwise: Joi.number().integer().min(1).required(),
    }).error(new Error('Favor de ingresar un monto válido (pesos enteros).')),
    eMethod: Joi.when('eConcept', {
        is: 'Corrección',
        then: Joi.string().valid(...METHODS).allow(null, ''),
        otherwise: Joi.string().valid(...METHODS).required(),
    }).error(new Error('Favor de seleccionar el método de pago.')),
    sComment: Joi.string().allow('').max(255).error(new Error('Comentario inválido.')),
});

mw.markDeliveredOrder = Joi.object().keys({
    bDelivered: Joi.boolean().required()
        .error(new Error("Favor de ingresar un buleano de pedido entregado.")),
});


// PRODUCTS
mw.productParams = Joi.object().keys({
    sProductId: Joi.string().guid().required()
        .error(new Error(messages.products.params.sp)),
});

// Precio en pesos enteros: dTotal y los pagos de los pedidos son enteros.
mw.productBody = Joi.object().keys({
    sName: Joi.string().trim().min(1)
        .required()
        .error(new Error('Favor de ingresar un nombre de producto válido.')),
    sCategoryId: Joi.string().guid()
        .required()
        .error(new Error('Favor de ingresar un ID de categoría válido.')),
    dPrice: Joi.number().integer().min(0)
        .required()
        .error(new Error('Favor de ingresar un precio de producto válido.')),
});

mw.productUpdateBody = Joi.object().keys({
    sName: Joi.string().trim().min(1)
        .error(new Error('Favor de ingresar un nombre de producto válido.')),
    sCategoryId: Joi.string().guid()
        .error(new Error('Favor de ingresar un ID de categoría válido.')),
    dPrice: Joi.number().integer().min(0)
        .error(new Error('Favor de ingresar un precio de producto válido.')),
    bActive: Joi.boolean()
        .error(new Error('Favor de indicar si el producto está activo.')),
}).min(1);

module.exports = mw;
