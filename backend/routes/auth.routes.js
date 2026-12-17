const express = require('express');

const router = express.Router();

const authController = require('../controllers/auth.controller');

const {
    requireApiAuth
} = require('../middleware/auth.middleware');


// =========================
// INICIAR SESIÓN
// =========================

router.post(
    '/login',
    authController.login
);


// =========================
// USUARIO CONECTADO
// =========================

router.get(
    '/me',
    requireApiAuth,
    authController.me
);


// =========================
// CERRAR SESIÓN
// =========================

router.post(
    '/logout',
    authController.logout
);


// =========================
// EXPORTAR RUTAS
// =========================

module.exports = router;