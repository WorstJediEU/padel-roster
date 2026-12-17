const pool = require('../config/db');


// ========================================
// OBTENER JUGADORES DEL CLUB
// ========================================

async function obtenerJugadores(req, res) {

    res.set('Cache-Control', 'no-store');

    try {

        // Club obtenido del middleware de seguridad.

        const clubId = req.admin?.club_id;

        if (!clubId) {

            return res.status(403).json({

                message: 'Club no disponible en el contexto administrativo'

            });

        }


        // ========================================
        // CONSULTAR JUGADORES Y EQUIPOS
        // ========================================

        const resultadoJugadores = await pool.query(`

            SELECT

                u.id,
                u.nombre,
                u.apodo,
                u.email,
                u.genero,
                u.posicion_preferida,
                u.rol,

                COALESCE(

                    jsonb_agg(

                        jsonb_build_object(

                            'id', e.id,

                            'nombre', e.nombre,

                            'es_capitan', ue.es_capitan

                        )

                        ORDER BY e.nombre, e.id

                    )

                    FILTER (
                        WHERE e.id IS NOT NULL
                    ),

                    '[]'::jsonb

                ) AS equipos

            FROM usuarios u

            LEFT JOIN usuario_equipos ue

                ON ue.usuario_id = u.id

                AND ue.club_id = u.club_id

            LEFT JOIN equipos e

                ON e.id = ue.equipo_id

                AND e.club_id = u.club_id

                AND e.archivado = FALSE

            WHERE u.club_id = $1

            GROUP BY u.id

            ORDER BY u.nombre, u.id

        `, [clubId]);


        // ========================================
        // CONSULTAR EQUIPOS DEL CLUB
        // ========================================

        const resultadoEquipos = await pool.query(`

            SELECT

                id,
                nombre

            FROM equipos

            WHERE club_id = $1
            AND archivado = FALSE

            ORDER BY nombre, id

        `, [clubId]);


        // ========================================
        // PREPARAR LISTADO DE JUGADORES
        // ========================================

        const jugadores = resultadoJugadores.rows.map(
            jugador => {

                const equipos = Array.isArray(jugador.equipos)
                    ? jugador.equipos
                    : [];

                const totalEquipos = equipos.length;

                const totalCapitanias = equipos.filter(
                    equipo => equipo.es_capitan === true
                ).length;


                return {

                    id: jugador.id,

                    nombre: jugador.nombre,

                    apodo: jugador.apodo,

                    email: jugador.email,

                    genero: jugador.genero,

                    posicion_preferida:
                        jugador.posicion_preferida,

                    rol: jugador.rol,

                    estado:
                        totalEquipos > 0
                            ? 'activo'
                            : 'pendiente',

                    es_capitan:
                        totalCapitanias > 0,

                    total_equipos:
                        totalEquipos,

                    total_capitanias:
                        totalCapitanias,

                    equipos

                };

            }
        );


        // ========================================
        // ORDENAR ALFABÉTICAMENTE
        // ========================================

        const comparador = new Intl.Collator(
            'es',
            {
                sensitivity: 'base'
            }
        );

        jugadores.sort((a, b) =>

            comparador.compare(a.nombre ?? '', b.nombre ?? '')
            || a.id - b.id

        );


        const equipos = resultadoEquipos.rows;

        equipos.sort((a, b) =>

            comparador.compare(a.nombre ?? '', b.nombre ?? '')
            || a.id - b.id

        );


        // ========================================
        // CALCULAR CONTADORES
        // ========================================

        const totalRegistrados = jugadores.length;

        const totalAsignados = jugadores.filter(

            jugador => jugador.estado === 'activo'

        ).length;

        const totalPendientes =
            totalRegistrados - totalAsignados;


        // ========================================
        // DEVOLVER RESPUESTA
        // ========================================

        return res.status(200).json({

            contadores: {

                registrados: totalRegistrados,

                asignados: totalAsignados,

                pendientes: totalPendientes

            },

            equipos,

            jugadores

        });


    } catch (error) {

        console.error(
            'Error al obtener jugadores:',
            error
        );

        return res.status(500).json({

            message:
                'No se ha podido obtener el listado de jugadores'

        });

    }

}

// ========================================
// OBTENER FICHA INDIVIDUAL DE UN JUGADOR
// ========================================

async function obtenerFichaJugador(req, res) {

    res.set('Cache-Control', 'no-store');

    const clubId = req.admin.club_id;
    const idRecibido = req.params.id;

    // 1. Validar el identificador del jugador

    if (!/^[1-9][0-9]*$/.test(idRecibido)) {
        return res.status(400).json({
            message: 'El identificador del jugador no es válido.'
        });
    }

    const jugadorId = Number(idRecibido);

    if (
        !Number.isSafeInteger(jugadorId) ||
        jugadorId > 2147483647
    ) {
        return res.status(400).json({
            message: 'El identificador del jugador no es válido.'
        });
    }

    try {

        // 2. Obtener el jugador y sus equipos compatibles

        const resultado = await pool.query(`

            SELECT
                u.id,
                u.nombre,
                u.apodo,
                u.email,
                u.genero,
                u.posicion_preferida,
                u.rol,

                c.nombre AS club_nombre,

                resumen_jugador.total_equipos,
                resumen_jugador.total_capitanias,

                equipos_club.equipos

            FROM usuarios u

            INNER JOIN clubs c
                ON c.id = u.club_id

            CROSS JOIN LATERAL (

                SELECT
                    COUNT(*)::INTEGER AS total_equipos,

                    COUNT(*) FILTER (
                        WHERE es_capitan = TRUE
                    )::INTEGER AS total_capitanias

                FROM usuario_equipos

                WHERE usuario_id = u.id
                AND club_id = u.club_id

            ) resumen_jugador

            CROSS JOIN LATERAL (

                SELECT COALESCE(

                    jsonb_agg(

                        jsonb_build_object(

                            'id', e.id,

                            'nombre', e.nombre,

                            'tipo', e.tipo,

                            'max_jugadores',
                            e.max_jugadores,

                            'total_jugadores',
                            ocupacion.total_jugadores,

                            'max_capitanes',
                            e.max_capitanes,

                            'total_capitanes',
                            ocupacion.total_capitanes,

                            'asignado',
                            (ue.usuario_id IS NOT NULL),

                            'es_capitan',
                            COALESCE(ue.es_capitan, FALSE)

                        )

                        ORDER BY e.nombre, e.id

                    ),

                    '[]'::jsonb

                ) AS equipos

                FROM equipos e

                LEFT JOIN usuario_equipos ue
                    ON ue.equipo_id = e.id
                    AND ue.usuario_id = u.id
                    AND ue.club_id = e.club_id

                CROSS JOIN LATERAL (

                    SELECT

                        COUNT(*)::INTEGER
                            AS total_jugadores,

                        COUNT(*) FILTER (
                            WHERE es_capitan = TRUE
                        )::INTEGER
                            AS total_capitanes

                    FROM usuario_equipos

                    WHERE equipo_id = e.id
                    AND club_id = e.club_id

                ) ocupacion

                WHERE e.club_id = u.club_id
                AND e.archivado = FALSE

                AND (
                    e.tipo = u.genero
                    OR e.tipo = 'mixto'
                )

            ) equipos_club

            WHERE u.id = $1
            AND u.club_id = $2

        `, [jugadorId, clubId]);


        // 3. Comprobar que el jugador existe

        if (resultado.rows.length === 0) {

            return res.status(404).json({
                message: 'Jugador no encontrado.'
            });

        }

        const datos = resultado.rows[0];


        // 4. Calcular el estado real del jugador

        const totalEquipos = datos.total_equipos;
        const totalCapitanias = datos.total_capitanias;

        const estado = totalEquipos > 0
            ? 'activo'
            : 'pendiente';


        // 5. Preparar los datos personales

        const jugador = {

            id: datos.id,
            nombre: datos.nombre,
            apodo: datos.apodo,
            email: datos.email,
            genero: datos.genero,

            posicion_preferida:
                datos.posicion_preferida,

            rol: datos.rol,
            club_nombre: datos.club_nombre,

            estado: estado,

            total_equipos: totalEquipos,

            total_capitanias: totalCapitanias,

            es_capitan: totalCapitanias > 0

        };


        // 6. Calcular las plazas disponibles

        const equiposDisponibles = datos.equipos.map(
            equipo => {

                const plazasDisponibles = Math.max(
                    0,
                    equipo.max_jugadores -
                    equipo.total_jugadores
                );

                const plazasCapitanDisponibles = Math.max(
                    0,
                    equipo.max_capitanes -
                    equipo.total_capitanes
                );

                const completo =
                    plazasDisponibles === 0;

                const capitaniasCompletas =
                    plazasCapitanDisponibles === 0;


                // 7. Determinar si permite asignación

                const permiteAsignacion =
                    equipo.asignado ||
                    plazasDisponibles > 0;


                // 8. Determinar si permite capitanía

                const permiteCapitania =
                    permiteAsignacion &&
                    (
                        equipo.es_capitan ||
                        plazasCapitanDisponibles > 0
                    );


                // 9. Preparar los datos del equipo

                return {

                    id: equipo.id,

                    nombre: equipo.nombre,

                    tipo: equipo.tipo,

                    max_jugadores:
                        equipo.max_jugadores,

                    total_jugadores:
                        equipo.total_jugadores,

                    plazas_disponibles:
                        plazasDisponibles,

                    completo: completo,

                    max_capitanes:
                        equipo.max_capitanes,

                    total_capitanes:
                        equipo.total_capitanes,

                    plazas_capitan_disponibles:
                        plazasCapitanDisponibles,

                    capitanias_completas:
                        capitaniasCompletas,

                    asignado: equipo.asignado,

                    es_capitan: equipo.es_capitan,

                    permite_asignacion:
                        permiteAsignacion,

                    permite_capitania:
                        permiteCapitania

                };

            }
        );


        // 10. Devolver la respuesta

        return res.status(200).json({

            jugador: jugador,

            equipos: equiposDisponibles

        });

    } catch (error) {

        console.error(
            'Error al obtener la ficha del jugador:',
            error
        );

        return res.status(500).json({

            message:
                'No se ha podido obtener la ficha del jugador.'

        });

    }

}

async function eliminarJugador(req, res) {
    res.set('Cache-Control', 'no-store');

    const idParam = req.params.id;

    // 1. Validar el identificador recibido
    if (
        typeof idParam !== 'string' ||
        !/^[1-9]\d*$/.test(idParam)
    ) {
        return res.status(400).json({
            message: 'El identificador del jugador no es válido.'
        });
    }

    const jugadorId = Number(idParam);

    if (
        !Number.isSafeInteger(jugadorId) ||
        jugadorId > 2147483647
    ) {
        return res.status(400).json({
            message: 'El identificador del jugador no es válido.'
        });
    }

    // 2. Comprobar la información del administrador
    if (!req.admin || !req.admin.id) {
        return res.status(403).json({
            message: 'No tienes permisos para eliminar jugadores.'
        });
    }

    const administradorId = req.admin.id;

    let client;
    let transaccionActiva = false;
    let descartarCliente = false;

    try {
        // 3. Obtener una conexión e iniciar la transacción
        client = await pool.connect();

        await client.query('BEGIN');

        transaccionActiva = true;

        // Coordinar las operaciones relacionadas del club.
        await client.query(
            'SELECT pg_advisory_xact_lock(173, $1::integer)',
            [req.admin.club_id]
        );

        // 4. Comprobar los permisos actuales del administrador
        const resultadoAdmin = await client.query(
            `
            SELECT
                id,
                club_id,
                rol
            FROM usuarios
            WHERE id = $1
            FOR SHARE
            `,
            [administradorId]
        );

        if (resultadoAdmin.rowCount === 0) {
            await client.query('ROLLBACK');
            transaccionActiva = false;

            return res.status(401).json({
                message: 'Tu sesión ya no es válida.'
            });
        }

        const administrador = resultadoAdmin.rows[0];

        if (administrador.rol !== 'admin') {
            await client.query('ROLLBACK');
            transaccionActiva = false;

            return res.status(403).json({
                message: 'No tienes permisos para eliminar jugadores.'
            });
        }

        // 5. Impedir que el administrador se elimine a sí mismo
        if (jugadorId === administradorId) {
            await client.query('ROLLBACK');
            transaccionActiva = false;

            return res.status(409).json({
                message: 'No está permitida la eliminación de administradores.'
            });
        }

        // 6. Localizar y bloquear al jugador
        const resultadoJugador = await client.query(
            `
            SELECT
                id,
                nombre,
                rol
            FROM usuarios
            WHERE id = $1
            AND club_id = $2
            FOR UPDATE
            `,
            [jugadorId, administrador.club_id]
        );

        if (resultadoJugador.rowCount === 0) {
            await client.query('ROLLBACK');
            transaccionActiva = false;

            return res.status(404).json({
                message: 'No se ha encontrado el jugador.'
            });
        }

        const jugador = resultadoJugador.rows[0];

        // 7. Impedir la eliminación de administradores
        if (jugador.rol !== 'jugador') {
            await client.query('ROLLBACK');
            transaccionActiva = false;

            return res.status(409).json({
                message: 'No está permitida la eliminación de administradores.'
            });
        }

        // 8. Comprobar si tiene equipos asignados
        const resultadoEquipos = await client.query(
            `
            SELECT EXISTS (
                SELECT 1
                FROM usuario_equipos
                WHERE usuario_id = $1
            ) AS tiene_equipos
            `,
            [jugadorId]
        );

        if (resultadoEquipos.rows[0].tiene_equipos) {
            await client.query('ROLLBACK');
            transaccionActiva = false;

            return res.status(409).json({
                message: 'Para eliminar este jugador, primero debes desasignarlo de todos sus equipos.'
            });
        }

        // 9. Eliminar todas las sesiones del jugador
        await client.query(
            `
            DELETE FROM public.session
            WHERE sess -> 'usuario' ->> 'id' = $1
            `,
            [String(jugadorId)]
        );

        // 10. Eliminar al jugador
        const resultadoEliminacion = await client.query(
            `
            DELETE FROM usuarios
            WHERE id = $1
            AND club_id = $2
            AND rol = 'jugador'
            RETURNING id
            `,
            [jugadorId, administrador.club_id]
        );

        if (resultadoEliminacion.rowCount !== 1) {
            throw new Error(
                'No se ha podido confirmar la eliminación del jugador.'
            );
        }

        // 11. Confirmar la transacción
        await client.query('COMMIT');

        transaccionActiva = false;

        // 12. Devolver una respuesta satisfactoria
        return res.status(200).json({
            message: 'El jugador se ha eliminado correctamente.',
            jugador_id: jugadorId
        });

    } catch (error) {
        // 13. Revertir los cambios si se produce un error
        if (client && transaccionActiva) {
            try {
                await client.query('ROLLBACK');
                transaccionActiva = false;
            } catch (rollbackError) {
                descartarCliente = true;

                console.error(
                    'Error al revertir la eliminación:',
                    rollbackError
                );
            }
        }

        console.error(
            'Error al eliminar jugador:',
            error
        );

        // Conflicto con una clave foránea
        if (error.code === '23503') {
            return res.status(409).json({
                message: 'No se puede eliminar el jugador porque tiene información relacionada.'
            });
        }

        // Conflicto entre transacciones concurrentes
        if (
            error.code === '40P01' ||
            error.code === '40001'
        ) {
            return res.status(409).json({
                message: 'Se ha producido un conflicto con otra operación. Vuelve a intentarlo.'
            });
        }

        return res.status(500).json({
            message: 'No se ha podido eliminar el jugador.'
        });

    } finally {
        // 14. Liberar la conexión
        if (client) {
            client.release(descartarCliente);
        }
    }
}

async function guardarEquiposJugador(req, res) {
    res.set('Cache-Control', 'no-store');

    const jugadorId = Number(req.params.id);
    const { equipos } = req.body || {};

    // Validar el identificador del jugador.
    if (
        !Number.isInteger(jugadorId) ||
        jugadorId <= 0 ||
        jugadorId > 2147483647
    ) {
        return res.status(400).json({
            message: 'El identificador del jugador no es válido.'
        });
    }

    // Validar el formato de las asignaciones.
    if (!Array.isArray(equipos)) {
        return res.status(400).json({
            message: 'Debes proporcionar una lista de equipos.'
        });
    }

    const equiposSolicitados = new Map();

    for (const equipo of equipos) {
        if (
            !equipo ||
            !Number.isInteger(equipo.equipo_id) ||
            equipo.equipo_id <= 0 ||
            equipo.equipo_id > 2147483647 ||
            typeof equipo.es_capitan !== 'boolean'
        ) {
            return res.status(400).json({
                message: 'Los datos de los equipos no son válidos.'
            });
        }

        if (equiposSolicitados.has(equipo.equipo_id)) {
            return res.status(400).json({
                message: 'No puedes enviar equipos duplicados.'
            });
        }

        equiposSolicitados.set(
            equipo.equipo_id,
            equipo.es_capitan
        );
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

        // Comprobar nuevamente los permisos del administrador.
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

        // Obtener y bloquear el jugador.
        const jugadorResult = await client.query(`
            SELECT id, club_id, genero
            FROM usuarios
            WHERE id = $1
              AND club_id = $2
            FOR UPDATE
        `, [jugadorId, admin.club_id]);

        if (jugadorResult.rowCount === 0) {
            await client.query('ROLLBACK');

            return res.status(404).json({
                message: 'Jugador no encontrado.'
            });
        }

        const jugador = jugadorResult.rows[0];

        // Obtener las asignaciones actuales.
        const asignacionesResult = await client.query(`
            SELECT equipo_id, es_capitan
            FROM usuario_equipos
            WHERE usuario_id = $1
        `, [jugadorId]);

        const asignacionesActuales = new Map(
            asignacionesResult.rows.map(asignacion => [
                asignacion.equipo_id,
                asignacion.es_capitan
            ])
        );

        // Bloquear todos los equipos afectados.
        const equiposAfectados = [
            ...new Set([
                ...asignacionesActuales.keys(),
                ...equiposSolicitados.keys()
            ])
        ].sort((a, b) => a - b);

        const equiposResult = await client.query(`
            SELECT
                id,
                nombre,
                tipo,
                max_jugadores,
                max_capitanes
            FROM equipos
            WHERE club_id = $1
              AND id = ANY($2::integer[])
              AND archivado = FALSE
            ORDER BY id
            FOR UPDATE
        `, [admin.club_id, equiposAfectados]);

        if (
            equiposResult.rowCount !== equiposAfectados.length
        ) {
            await client.query('ROLLBACK');

            return res.status(400).json({
                message: 'Uno o varios equipos no son válidos.'
            });
        }

        // Validar las asignaciones solicitadas.
        for (const equipo of equiposResult.rows) {
            if (!equiposSolicitados.has(equipo.id)) {
                continue;
            }

            // Comprobar la compatibilidad de género.
            if (
                equipo.tipo !== 'mixto' &&
                equipo.tipo !== jugador.genero
            ) {
                await client.query('ROLLBACK');

                return res.status(409).json({
                    message:
                        `El jugador no es compatible con ${equipo.nombre}.`
                });
            }

            // Contar los demás jugadores y capitanes.
            const ocupacionResult = await client.query(`
                SELECT
                    COUNT(*)::integer AS total_jugadores,
                    COUNT(*) FILTER (
                        WHERE es_capitan = TRUE
                    )::integer AS total_capitanes
                FROM usuario_equipos
                WHERE equipo_id = $1
                  AND usuario_id <> $2
            `, [equipo.id, jugadorId]);

            const ocupacion = ocupacionResult.rows[0];

            // El jugador solicitado ocupa una plaza.
            const nuevosJugadores =
                ocupacion.total_jugadores + 1;

            const nuevosCapitanes =
                ocupacion.total_capitanes +
                (equiposSolicitados.get(equipo.id) ? 1 : 0);

            if (nuevosJugadores > equipo.max_jugadores) {
                await client.query('ROLLBACK');

                return res.status(409).json({
                    message:
                        `El equipo ${equipo.nombre} está completo.`
                });
            }

            if (nuevosCapitanes > equipo.max_capitanes) {
                await client.query('ROLLBACK');

                return res.status(409).json({
                    message:
                        `El equipo ${equipo.nombre} ha alcanzado el máximo de capitanes.`
                });
            }
        }

        // Eliminar las asignaciones que ya no están seleccionadas.
        await client.query(`
            DELETE FROM usuario_equipos
            WHERE usuario_id = $1
              AND NOT (
                  equipo_id = ANY($2::integer[])
              )
        `, [
            jugadorId,
            [...equiposSolicitados.keys()]
        ]);

        // Crear o actualizar las asignaciones seleccionadas.
        for (const [equipoId, esCapitan] of equiposSolicitados) {
            await client.query(`
                INSERT INTO usuario_equipos (
                    usuario_id,
                    equipo_id,
                    club_id,
                    es_capitan
                )
                VALUES ($1, $2, $3, $4)
                ON CONFLICT (usuario_id, equipo_id)
                DO UPDATE SET
                    es_capitan = EXCLUDED.es_capitan
            `, [
                jugadorId,
                equipoId,
                admin.club_id,
                esCapitan
            ]);
        }
        // Cancelar las inscripciones futuras para las
        // que el jugador ya no tiene acceso.

        const inscripcionesCanceladasResult =
            await client.query(`
                DELETE FROM evento_inscripciones ei
                USING eventos ev
                WHERE ei.evento_id = ev.id
                  AND ei.club_id = ev.club_id
                  AND ei.usuario_id = $1
                  AND ei.club_id = $2
                  AND ev.fecha_hora > statement_timestamp()
                  AND NOT EXISTS (
                      SELECT 1
                      FROM evento_equipos ee
                      INNER JOIN usuario_equipos ue
                          ON ue.equipo_id = ee.equipo_id
                          AND ue.club_id = ee.club_id
                      WHERE ee.evento_id = ev.id
                        AND ee.club_id = ev.club_id
                        AND ue.usuario_id = ei.usuario_id
                  )
                RETURNING ei.evento_id
            `, [jugadorId, admin.club_id]);

        const totalInscripcionesCanceladas =
            inscripcionesCanceladasResult.rowCount;

        await client.query('COMMIT');

        return res.status(200).json({
            message: 'Los cambios se han guardado correctamente.',
            jugador_id: jugadorId,
            estado: equiposSolicitados.size > 0
                ? 'activo'
                : 'pendiente',
            total_equipos: equiposSolicitados.size,
            total_capitanias: [
                ...equiposSolicitados.values()
            ].filter(Boolean).length,
            inscripciones_canceladas:
                totalInscripcionesCanceladas
        });

    } catch (error) {
        if (client) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                descartarCliente = true;
                console.error('Error en rollback:', rollbackError);
            }
        }

        console.error(
            'Error al guardar los equipos del jugador:',
            error
        );

        if (['23503', '23505', '40P01', '40001'].includes(error.code)) {
            return res.status(409).json({
                message:
                    'Los datos han cambiado. Actualiza la ficha e inténtalo nuevamente.'
            });
        }

        return res.status(500).json({
            message: 'No se han podido guardar los cambios.'
        });

    } finally {
        if (client) {
            client.release(descartarCliente);
        }
    }
}

// ========================================
// EXPORTACIONES
// ========================================

module.exports = {

    obtenerJugadores,
    obtenerFichaJugador,
    eliminarJugador,
    guardarEquiposJugador

};