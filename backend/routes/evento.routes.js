const express = require('express');

const router = express.Router();


// =========================================
// MIDDLEWARE DE AUTENTICACIÓN
// =========================================

const {
    requireApiAuth
} = require('../middleware/auth.middleware');


// =========================================
// CONTROLADOR DE EVENTOS
// =========================================

const {
    obtenerEquiposAutorizados,
    crearEvento,
    obtenerEventos,
    obtenerEventosDashboard,
    obtenerFichaEvento,
    editarEvento,
    eliminarEvento,
    inscribirEvento,
    cancelarInscripcionEvento,
    eliminarInscripcionJugador
} = require('../controllers/evento.controller');


// =========================================
// PROTEGER TODAS LAS RUTAS
// =========================================

router.use(requireApiAuth);


// =========================================
// EQUIPOS AUTORIZADOS
// =========================================

router.get(
    '/equipos',
    obtenerEquiposAutorizados
);


// =========================================
// LISTADO DE EVENTOS
// =========================================

router.get(
    '/',
    obtenerEventos
);

// =========================================
// EVENTOS DEL DASHBOARD
// =========================================

router.get(
    '/dashboard',
    obtenerEventosDashboard
);

// =========================================
// FICHA INDIVIDUAL
// =========================================

router.get(
    '/:id',
    obtenerFichaEvento
);


// =========================================
// CREAR EVENTO
// =========================================

router.post(
    '/',
    crearEvento
);


// =========================================
// EDITAR EVENTO
// =========================================

router.put(
    '/:id',
    editarEvento
);


// =========================================
// ELIMINAR EVENTO
// =========================================

router.delete(
    '/:id',
    eliminarEvento
);

// =========================================
// INSCRIPCIONES
// =========================================

// Inscribirse en un evento.

router.post(
    '/:id/inscripciones',
    inscribirEvento
);


// Cancelar inscripción propia.

router.delete(
    '/:id/inscripciones',
    cancelarInscripcionEvento
);


// Eliminar inscripción de otro jugador.

router.delete(
    '/:id/inscripciones/:usuarioId',
    eliminarInscripcionJugador
);

// =========================================
// EXPORTAR ROUTER
// =========================================

module.exports = router;