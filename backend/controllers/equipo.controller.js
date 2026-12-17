const pool = require('../config/db');

// Validaciones comunes

function idValido(id) {
    return Number.isInteger(id) &&
        id > 0 &&
        id <= 2147483647;
}

function validarDatosEquipo(body) {
    const {
        nombre,
        tipo,
        horario_local,
        max_jugadores,
        max_capitanes = 2
    } = body || {};

    if (
        typeof nombre !== 'string' ||
        !nombre.trim() ||
        nombre.trim().length > 100
    ) {
        return {
            error: 'Introduce un nombre válido para el equipo.'
        };
    }

    if (!['masculino', 'femenino', 'mixto'].includes(tipo)) {
        return {
            error: 'Selecciona un tipo de equipo válido.'
        };
    }

    if (
        horario_local !== undefined &&
        horario_local !== null &&
        (
            typeof horario_local !== 'string' ||
            horario_local.trim().length > 100
        )
    ) {
        return {
            error: 'El horario como local no es válido.'
        };
    }

    if (!idValido(max_jugadores)) {
        return {
            error: 'El máximo de jugadores debe ser un entero mayor que cero.'
        };
    }

    if (
        !Number.isInteger(max_capitanes) ||
        max_capitanes < 0 ||
        max_capitanes > max_jugadores
    ) {
        return {
            error: 'El máximo de capitanes debe estar entre cero y el máximo de jugadores.'
        };
    }

    return {
        datos: {
            nombre: nombre.trim(),
            tipo,
            horario_local: horario_local?.trim() || null,
            max_jugadores,
            max_capitanes
        }
    };
}

function gestionarError(res, error) {
    console.error('Error en gestión de equipos:', error);

    if (
        error.code === '23505' &&
        error.constraint === 'equipos_club_nombre_unique'
    ) {
        return res.status(409).json({
            message: 'Ya existe un equipo con ese nombre en tu club.'
        });
    }

    if (['23503', '40P01', '40001'].includes(error.code)) {
        return res.status(409).json({
            message: 'Los datos han cambiado o existen registros asociados. Actualiza la información.'
        });
    }

    return res.status(500).json({
        message: 'No se ha podido completar la operación.'
    });
}

// GET /api/admin/equipos

async function obtenerEquipos(req, res) {
    res.set('Cache-Control', 'no-store');

    try {
        const result = await pool.query(`
            SELECT
                e.id,
                e.nombre,
                e.tipo,
                e.horario_local,
                e.max_jugadores,
                e.max_capitanes,
                COUNT(ue.usuario_id)::integer
                    AS total_jugadores,
                COUNT(ue.usuario_id) FILTER (
                    WHERE ue.es_capitan = TRUE
                )::integer AS total_capitanes,
                'pendiente' AS estado
            FROM equipos e
            LEFT JOIN usuario_equipos ue
                ON ue.equipo_id = e.id
            WHERE e.club_id = $1
            AND e.archivado = FALSE
            GROUP BY e.id
            ORDER BY LOWER(e.nombre), e.id
        `, [req.admin.club_id]);

        const equipos = result.rows;

        return res.status(200).json({
            contadores: {
                registrados: equipos.length,
                activos: equipos.filter(
                    e => e.estado === 'activo'
                ).length,
                pendientes: equipos.filter(
                    e => e.estado === 'pendiente'
                ).length
            },
            equipos
        });

    } catch (error) {
        return gestionarError(res, error);
    }
}

// GET /api/admin/equipos/:id

async function obtenerFichaEquipo(req, res) {
    res.set('Cache-Control', 'no-store');

    const equipoId = Number(req.params.id);

    if (!idValido(equipoId)) {
        return res.status(400).json({
            message: 'El identificador del equipo no es válido.'
        });
    }

    try {
        const result = await pool.query(`
            SELECT
                e.id,
                e.nombre,
                e.tipo,
                e.horario_local,
                e.max_jugadores,
                e.max_capitanes,
                'pendiente' AS estado,

                COUNT(u.id)::integer
                    AS total_jugadores,

                COUNT(u.id) FILTER (
                    WHERE ue.es_capitan = TRUE
                )::integer AS total_capitanes,

                (
                    SELECT COUNT(*)::integer
                    FROM evento_equipos ee
                    WHERE ee.equipo_id = e.id
                    AND ee.club_id = e.club_id
                ) AS total_eventos,

                (
                    SELECT COUNT(*)::integer
                    FROM evento_equipos ee
                    INNER JOIN eventos ev
                        ON ev.id = ee.evento_id
                        AND ev.club_id = ee.club_id
                    WHERE ee.equipo_id = e.id
                    AND ee.club_id = e.club_id
                    AND ev.fecha_hora > statement_timestamp()
                ) AS total_eventos_futuros,

                COALESCE(

                    JSON_AGG(
                        JSON_BUILD_OBJECT(
                            'id', u.id,
                            'nombre', u.nombre,
                            'apodo', u.apodo,
                            'genero', u.genero,
                            'es_capitan', ue.es_capitan
                        )
                        ORDER BY LOWER(u.nombre), u.id
                    ) FILTER (WHERE u.id IS NOT NULL),
                    '[]'::json
                ) AS jugadores

            FROM equipos e
            LEFT JOIN usuario_equipos ue
                ON ue.equipo_id = e.id
            LEFT JOIN usuarios u
                ON u.id = ue.usuario_id

            WHERE e.id = $1
              AND e.club_id = $2
              AND e.archivado = FALSE

            GROUP BY e.id
        `, [equipoId, req.admin.club_id]);

        if (result.rowCount === 0) {
            return res.status(404).json({
                message: 'Equipo no encontrado.'
            });
        }

        const { jugadores, ...equipo } = result.rows[0];

        let motivoNoEliminacion = null;

        if (equipo.total_jugadores > 0) {

            motivoNoEliminacion =
                'Debes desasignar todos los jugadores antes de eliminar el equipo.';

        } else if (equipo.total_eventos_futuros > 0) {

            motivoNoEliminacion =
                'No se puede eliminar un equipo con eventos futuros asociados.';
        }

        return res.status(200).json({
            equipo,
            jugadores,
            competiciones: [],
            permite_eliminacion:
                motivoNoEliminacion === null,
            motivo_no_eliminacion:
                motivoNoEliminacion
        });


    } catch (error) {
        return gestionarError(res, error);
    }
}

// POST /api/admin/equipos

async function crearEquipo(req, res) {
    res.set('Cache-Control', 'no-store');

    const { datos, error } = validarDatosEquipo(req.body);

    if (error) {
        return res.status(400).json({
            message: error
        });
    }

    try {
        const result = await pool.query(`
            INSERT INTO equipos (
                nombre,
                club_id,
                tipo,
                horario_local,
                max_jugadores,
                max_capitanes
            )
            SELECT
                $1, u.club_id, $2, $3, $4, $5
            FROM usuarios u
            WHERE u.id = $6
              AND u.rol = 'admin'
              AND u.club_id = $7

            RETURNING
                id,
                nombre,
                tipo,
                horario_local,
                max_jugadores,
                max_capitanes
        `, [
            datos.nombre,
            datos.tipo,
            datos.horario_local,
            datos.max_jugadores,
            datos.max_capitanes,
            req.admin.id,
            req.admin.club_id
        ]);

        if (result.rowCount === 0) {
            return res.status(403).json({
                message: 'No tienes permisos para crear equipos.'
            });
        }

        return res.status(201).json({
            message: 'El equipo se ha creado correctamente.',
            equipo: {
                ...result.rows[0],
                total_jugadores: 0,
                total_capitanes: 0,
                estado: 'pendiente'
            }
        });

    } catch (error) {
        return gestionarError(res, error);
    }
}

// Operaciones transaccionales de edición y eliminación

async function modificarEquipo(req, res, eliminar = false) {
    res.set('Cache-Control', 'no-store');

    const equipoId = Number(req.params.id);

    if (!idValido(equipoId)) {
        return res.status(400).json({
            message: 'El identificador del equipo no es válido.'
        });
    }

    let datos;

    if (!eliminar) {
        const validacion = validarDatosEquipo(req.body);

        if (validacion.error) {
            return res.status(400).json({
                message: validacion.error
            });
        }

        datos = validacion.datos;
    }

    let client;
    let descartarCliente = false;

    try {
        client = await pool.connect();

        await client.query('BEGIN');

        // Coordinar las operaciones relacionadas del club.
        await client.query(
            'SELECT pg_advisory_xact_lock(173, $1::integer)',
            [req.admin.club_id]
        );

        // Comprobar los permisos actuales del administrador.

        const adminResult = await client.query(`
            SELECT id, club_id, rol
            FROM usuarios
            WHERE id = $1
            FOR SHARE
        `, [req.admin.id]);

        if (adminResult.rowCount === 0) {
            await client.query('ROLLBACK');

            return res.status(401).json({
                message: 'Debes iniciar sesión.'
            });
        }

        const admin = adminResult.rows[0];

        if (admin.rol !== 'admin') {
            await client.query('ROLLBACK');

            return res.status(403).json({
                message: 'No tienes permisos de administrador.'
            });
        }

        // Bloquear el equipo durante la operación.

        const equipoResult = await client.query(`
            SELECT id, nombre, tipo
            FROM equipos
            WHERE id = $1
              AND club_id = $2
              AND archivado = FALSE
            FOR UPDATE
        `, [equipoId, admin.club_id]);

        if (equipoResult.rowCount === 0) {
            await client.query('ROLLBACK');

            return res.status(404).json({
                message: 'Equipo no encontrado.'
            });
        }

        // Consultar la composición actual del equipo.

        const ocupacionResult = await client.query(`
            SELECT
                COUNT(*)::integer AS total_jugadores,

                COUNT(*) FILTER (
                    WHERE ue.es_capitan = TRUE
                )::integer AS total_capitanes,

                COUNT(*) FILTER (
                    WHERE u.genero = 'masculino'
                )::integer AS total_masculinos,

                COUNT(*) FILTER (
                    WHERE u.genero = 'femenino'
                )::integer AS total_femeninos

            FROM usuario_equipos ue
            INNER JOIN usuarios u
                ON u.id = ue.usuario_id
            WHERE ue.equipo_id = $1
        `, [equipoId]);

        const ocupacion = ocupacionResult.rows[0];

        // Eliminación del equipo.

        if (eliminar) {

            // Comprobar si tiene jugadores asignados.

            if (ocupacion.total_jugadores > 0) {

                await client.query('ROLLBACK');

                return res.status(409).json({
                    message: 'No puedes eliminar un equipo con jugadores asignados.'
                });
            }

            // Comprobar si tiene eventos futuros asociados.

            const eventosResult = await client.query(`
                SELECT COUNT(*)::integer AS total_eventos_futuros
                FROM evento_equipos ee
                INNER JOIN eventos ev
                    ON ev.id = ee.evento_id
                    AND ev.club_id = ee.club_id
                WHERE ee.equipo_id = $1
                AND ee.club_id = $2
                AND ev.fecha_hora > statement_timestamp()
            `, [equipoId, admin.club_id]);

            const totalEventosFuturos =
                eventosResult.rows[0].total_eventos_futuros;

            if (totalEventosFuturos > 0) {

                await client.query('ROLLBACK');

                return res.status(409).json({
                    message: 'No puedes eliminar un equipo con eventos futuros asociados.',
                    total_eventos_futuros: totalEventosFuturos
                });
            }

            // Pendiente: comprobar competiciones asociadas
            //cuando se implemente dicho módulo
            
            // Eliminar el equipo mediante archivado lógico.
            // Se conservan sus asociaciones históricas.

            const archivadoResult = await client.query(`
                UPDATE equipos
                SET archivado = TRUE
                WHERE id = $1
                AND club_id = $2
                AND archivado = FALSE
                RETURNING id
            `, [equipoId, admin.club_id]);

            if (archivadoResult.rowCount !== 1) {

                await client.query('ROLLBACK');

                return res.status(409).json({
                    message: 'No se ha podido eliminar el equipo.'
                });
            }

            await client.query('COMMIT');

            return res.status(200).json({
                message: 'El equipo se ha eliminado correctamente.',
                equipo_id: equipoId
            });
        }    

        // Validar la nueva capacidad.

        if (
            datos.max_jugadores <
            ocupacion.total_jugadores
        ) {
            await client.query('ROLLBACK');

            return res.status(409).json({
                message: `El equipo tiene ${ocupacion.total_jugadores} jugadores asignados. No puedes reducir su capacidad por debajo de ese número.`
            });
        }

        if (
            datos.max_capitanes <
            ocupacion.total_capitanes
        ) {
            await client.query('ROLLBACK');

            return res.status(409).json({
                message: `El equipo tiene ${ocupacion.total_capitanes} capitanes asignados. No puedes reducir el máximo por debajo de ese número.`
            });
        }

        // Validar el tipo de equipo.

        if (
            (
                datos.tipo === 'masculino' &&
                ocupacion.total_femeninos > 0
            ) ||
            (
                datos.tipo === 'femenino' &&
                ocupacion.total_masculinos > 0
            )
        ) {
            await client.query('ROLLBACK');

            return res.status(409).json({
                message: 'El nuevo tipo de equipo no es compatible con todos sus jugadores.'
            });
        }

        // Guardar los cambios.

        const result = await client.query(`
            UPDATE equipos
            SET
                nombre = $1,
                tipo = $2,
                horario_local = $3,
                max_jugadores = $4,
                max_capitanes = $5
            WHERE id = $6
              AND club_id = $7
              AND archivado = FALSE

            RETURNING
                id,
                nombre,
                tipo,
                horario_local,
                max_jugadores,
                max_capitanes
        `, [
            datos.nombre,
            datos.tipo,
            datos.horario_local,
            datos.max_jugadores,
            datos.max_capitanes,
            equipoId,
            admin.club_id
        ]);

        await client.query('COMMIT');

        return res.status(200).json({
            message: 'Los cambios se han guardado correctamente.',
            equipo: {
                ...result.rows[0],
                total_jugadores:
                    ocupacion.total_jugadores,
                total_capitanes:
                    ocupacion.total_capitanes,
                estado: 'pendiente'
            }
        });

    } catch (error) {
        if (client) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                descartarCliente = true;
                console.error(
                    'Error en rollback:',
                    rollbackError
                );
            }
        }

        return gestionarError(res, error);

    } finally {
        if (client) {
            client.release(descartarCliente);
        }
    }
}

// PUT /api/admin/equipos/:id

async function actualizarEquipo(req, res) {
    return modificarEquipo(req, res, false);
}

// DELETE /api/admin/equipos/:id

async function eliminarEquipo(req, res) {
    return modificarEquipo(req, res, true);
}

module.exports = {
    obtenerEquipos,
    obtenerFichaEquipo,
    crearEquipo,
    actualizarEquipo,
    eliminarEquipo
};