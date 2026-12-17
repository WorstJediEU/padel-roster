const express = require('express');

const router = express.Router();

const clubController = require('../controllers/club.controller');


// =========================
// CONSULTAR CLUB PARA REGISTRO
// =========================

router.get(

    '/:slug/registro',

    clubController.obtenerClubRegistro

);


// =========================
// REGISTRAR JUGADOR
// =========================

router.post(

    '/:slug/registro',

    clubController.registrarJugador

);


// =========================
// EXPORTAR RUTAS
// =========================

module.exports = router;