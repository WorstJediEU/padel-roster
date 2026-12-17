const express = require('express');

const adminController = require('../controllers/admin.controller');
const equipoController = require('../controllers/equipo.controller');

const {
    requireApiAdmin
} = require('../middleware/auth.middleware');

const router = express.Router();

router.use(requireApiAdmin);

// Gestión de jugadores

router.get(
    '/jugadores',
    adminController.obtenerJugadores
);

router.get(
    '/jugadores/:id',
    adminController.obtenerFichaJugador
);

router.put(
    '/jugadores/:id/equipos',
    adminController.guardarEquiposJugador
);

router.delete(
    '/jugadores/:id',
    adminController.eliminarJugador
);

// Gestión de equipos

router.get(
    '/equipos',
    equipoController.obtenerEquipos
);

router.get(
    '/equipos/:id',
    equipoController.obtenerFichaEquipo
);

router.post(
    '/equipos',
    equipoController.crearEquipo
);

router.put(
    '/equipos/:id',
    equipoController.actualizarEquipo
);

router.delete(
    '/equipos/:id',
    equipoController.eliminarEquipo
);

module.exports = router;