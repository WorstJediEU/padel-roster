const pool = require('../config/db');


// =========================================
// CONFIGURACIÓN DEL CALENDARIO
// =========================================

const ZONA_HORARIA_CALENDARIO = 'Europe/Madrid';


// =========================================
// FUNCIONES AUXILIARES
// =========================================

function idValido(id) {

    return (
        Number.isInteger(id) &&
        id > 0 &&
        id <= 2147483647
    );

}


function errorEvento(status, message) {

    const error = new Error(message);

    error.statusEvento = status;

    return error;

}


// =========================================
// VALIDAR DATOS DEL EVENTO
// =========================================

function validarDatosEvento(body) {

    const datos = body || {};

    const tipo = datos.tipo;

    const titulo =
        typeof datos.titulo === 'string'
            ? datos.titulo.trim()
            : '';

    const ubicacion =
        typeof datos.ubicacion === 'string'
            ? datos.ubicacion.trim()
            : '';

    const observaciones =
        typeof datos.observaciones === 'string'
            ? datos.observaciones.trim()
            : '';

    const equipos = datos.equipos;

    const maxParticipantes = datos.max_participantes;

    const fechaHora = datos.fecha_hora;


    if (tipo !== 'entrenamiento') {

        return {
            error: 'Actualmente solo se pueden crear entrenamientos.'
        };

    }


    if (titulo.length > 150) {

        return {
            error: 'El título no puede superar los 150 caracteres.'
        };

    }


    if (
        !Array.isArray(equipos) ||
        equipos.length === 0 ||
        !equipos.every(idValido)
    ) {

        return {
            error: 'Debes seleccionar al menos un equipo válido.'
        };

    }


    if (new Set(equipos).size !== equipos.length) {

        return {
            error: 'No puedes seleccionar equipos duplicados.'
        };

    }


    if (!ubicacion || ubicacion.length > 255) {

        return {
            error: 'Debes introducir una ubicación válida.'
        };

    }


    if (
        typeof fechaHora !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(fechaHora)
    ) {

        return {
            error: 'La fecha y hora deben incluir una zona horaria válida.'
        };

    }


    const fecha = new Date(fechaHora);

    if (Number.isNaN(fecha.getTime())) {

        return {
            error: 'La fecha y hora no son válidas.'
        };

    }


    if (fecha.getTime() <= Date.now()) {

        return {
            error: 'La fecha y hora deben ser posteriores al momento actual.'
        };

    }


    if (!idValido(maxParticipantes)) {

        return {
            error: 'El número de participantes debe ser un entero positivo.'
        };

    }


    if (observaciones.length > 2000) {

        return {
            error: 'Las observaciones no pueden superar los 2000 caracteres.'
        };

    }


    return {

        datos: {

            tipo,

            titulo: titulo || null,

            equipos: [...equipos].sort((a, b) => a - b),

            ubicacion,

            fecha_hora: fecha.toISOString(),

            max_participantes: maxParticipantes,

            observaciones: observaciones || null

        }

    };

}


// =========================================
// VALIDAR FECHAS DE FILTRO
// =========================================

function fechaFiltroValida(valor) {

    if (
        typeof valor !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(valor) ||
        valor.startsWith('0000')
    ) {

        return false;

    }

    const fecha = new Date(
        `${valor}T00:00:00.000Z`
    );

    return (
        !Number.isNaN(fecha.getTime()) &&
        fecha.toISOString().slice(0, 10) === valor
    );

}


// =========================================
// OBTENER FECHAS POR DEFECTO
// =========================================

function obtenerFechasPorDefecto() {

    const partes = new Intl.DateTimeFormat(
        'es-ES',
        {
            timeZone: ZONA_HORARIA_CALENDARIO,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }
    ).formatToParts(new Date());

    const obtenerParte = tipo =>
        partes.find(p => p.type === tipo).value;

    const hoy = [

        obtenerParte('year'),
        obtenerParte('month'),
        obtenerParte('day')

    ].join('-');

    const fechaHasta = new Date(
        `${hoy}T00:00:00.000Z`
    );

    fechaHasta.setUTCDate(
        fechaHasta.getUTCDate() + 15
    );

    return {

        desde: hoy,

        hasta: fechaHasta
            .toISOString()
            .slice(0, 10)

    };

}


// =========================================
// VALIDAR FILTROS DEL CALENDARIO
// =========================================

function validarFiltrosEventos(query, usuario) {

    const fechas = obtenerFechasPorDefecto();

    const tipo = query.tipo ?? 'todos';

    const desde = query.desde ?? fechas.desde;

    const hasta = query.hasta ?? fechas.hasta;

    const ambito = query.ambito ?? (
        usuario.rol === 'admin'
            ? 'todo_club'
            : 'mis_eventos'
    );

    const tiposValidos = [

        'todos',
        'entrenamiento',
        'partido',
        'social'

    ];

    const ambitosValidos = [

        'mis_eventos',
        'todo_club'

    ];

    if (!ambitosValidos.includes(ambito)) {

        return {
            error: 'El ámbito de eventos no es válido.'
        };

    }

    if (!tiposValidos.includes(tipo)) {

        return {
            error: 'El tipo de evento no es válido.'
        };

    }

    if (
        !fechaFiltroValida(desde) ||
        !fechaFiltroValida(hasta)
    ) {

        return {
            error: 'Las fechas deben tener el formato YYYY-MM-DD y ser válidas.'
        };

    }

    if (desde > hasta) {

        return {
            error: 'La fecha desde no puede ser posterior a la fecha hasta.'
        };

    }

    return {

        filtros: {

            ambito,
            tipo,
            desde,
            hasta

        }

    };

}

// =========================================
// CONSULTA BASE DE EVENTOS
// =========================================

const CONSULTA_BASE_EVENTOS = `

    SELECT

        ev.id,
        ev.club_id,
        ev.creado_por,
        ev.tipo,
        ev.titulo,
        ev.ubicacion,
        ev.fecha_hora,
        ev.max_participantes,
        ev.observaciones,
        ev.token_publico,
        ev.creado_en,
        ev.actualizado_en,

        COALESCE(

            (

                SELECT jsonb_agg(

                    jsonb_build_object(

                        'id', e.id,
                        'nombre', e.nombre,
                        'tipo', e.tipo

                    )

                    ORDER BY LOWER(e.nombre), e.id

                )

                FROM evento_equipos ee

                INNER JOIN equipos e

                    ON e.id = ee.equipo_id

                    AND e.club_id = ee.club_id

                WHERE ee.evento_id = ev.id

                AND ee.club_id = ev.club_id

            ),

            '[]'::jsonb

        ) AS equipos,


        (

            SELECT COUNT(*)::integer

            FROM evento_inscripciones ei

            WHERE ei.evento_id = ev.id

            AND ei.club_id = ev.club_id

        ) AS total_inscritos,


        EXISTS (

            SELECT 1

            FROM evento_inscripciones ei

            WHERE ei.evento_id = ev.id

            AND ei.club_id = ev.club_id

            AND ei.usuario_id = $2

        ) AS inscrito,


        EXISTS (

            SELECT 1

            FROM evento_equipos ee

            INNER JOIN usuario_equipos ue

                ON ue.equipo_id = ee.equipo_id

                AND ue.club_id = ee.club_id

            WHERE ee.evento_id = ev.id

            AND ee.club_id = ev.club_id

            AND ue.usuario_id = $2

        ) AS pertenece_equipo,


        (

            $3::boolean

            OR (

                EXISTS (

                    SELECT 1

                    FROM evento_equipos ee

                    WHERE ee.evento_id = ev.id

                    AND ee.club_id = ev.club_id

                )

                AND NOT EXISTS (

                    SELECT 1

                    FROM evento_equipos ee

                    WHERE ee.evento_id = ev.id

                    AND ee.club_id = ev.club_id

                    AND NOT EXISTS (

                        SELECT 1

                        FROM usuario_equipos ue

                        WHERE ue.equipo_id = ee.equipo_id

                        AND ue.club_id = ee.club_id

                        AND ue.usuario_id = $2

                        AND ue.es_capitan = TRUE

                    )

                )

            )

        ) AS puede_gestionar,


        $3::boolean AS es_administrador,


        COALESCE(

            ev.creado_por = $2,

            FALSE

        ) AS es_creador,


        (

            ev.fecha_hora <= statement_timestamp()

        ) AS realizado

    FROM eventos ev

    WHERE ev.club_id = $1

`;

// =========================================
// PREPARAR RESPUESTA DE EVENTO
// =========================================

function prepararEvento(evento) {

    const {

        pertenece_equipo,
        realizado,
        es_administrador,
        es_creador,
        ...datos

    } = evento;


    const plazasDisponibles = Math.max(

        0,

        evento.max_participantes -
        evento.total_inscritos

    );


    let estado = 'pendiente';


    if (realizado) {

        estado = 'realizado';

    } else if (plazasDisponibles === 0) {

        estado = 'completo';

    }


    const esEntrenamiento =
        evento.tipo === 'entrenamiento';


    return {

        ...datos,

        pertenece_equipo,

        titulo_mostrado:

            evento.titulo ||

            (
                evento.tipo === 'entrenamiento'
                    ? 'Entrenamiento'
                    : evento.tipo === 'partido'
                        ? 'Partido'
                        : 'Evento social'
            ),

        plazas_disponibles: plazasDisponibles,

        estado,

        puede_inscribirse:

            esEntrenamiento &&
            pertenece_equipo &&
            !realizado &&
            !evento.inscrito &&
            plazasDisponibles > 0,

        puede_cancelar_inscripcion:

            esEntrenamiento &&
            pertenece_equipo &&
            !realizado &&
            evento.inscrito,

        puede_gestionar_inscripciones:

            esEntrenamiento &&
            !realizado &&
            evento.puede_gestionar,

        puede_editar:

            esEntrenamiento &&
            evento.puede_gestionar &&
            !realizado,

        puede_eliminar:

            esEntrenamiento &&
            evento.puede_gestionar,

        puede_compartir:

            esEntrenamiento &&
            !realizado

    };

}


// =========================================
// COMPROBAR PERMISOS SOBRE EQUIPOS
// =========================================

async function comprobarPermisosEquipos(
    client,
    usuario,
    equipos
) {

    if (usuario.rol === 'admin') {

        return;

    }

    const resultado = await client.query(

        `
        SELECT equipo_id

        FROM usuario_equipos

        WHERE usuario_id = $1

        AND club_id = $2

        AND equipo_id = ANY($3::integer[])

        AND es_capitan = TRUE
        `,

        [
            usuario.id,
            usuario.club_id,
            equipos
        ]

    );

    if (resultado.rowCount !== equipos.length) {

        throw errorEvento(

            403,

            'No tienes permisos para gestionar todos los equipos del evento.'

        );

    }

}


// =========================================
// OBTENER EQUIPOS AUTORIZADOS
// =========================================

async function obtenerEquiposAutorizados(req, res) {

    try {

        const usuario = req.usuarioAutenticado;

        const resultado = await pool.query(

            `
            SELECT
                e.id,
                e.nombre,
                e.tipo

            FROM equipos e

            WHERE e.club_id = $1

            AND e.archivado = FALSE

            AND (

                $2 = 'admin'

                OR EXISTS (

                    SELECT 1

                    FROM usuario_equipos ue

                    WHERE ue.equipo_id = e.id

                    AND ue.club_id = e.club_id

                    AND ue.usuario_id = $3

                    AND ue.es_capitan = TRUE

                )

            )

            ORDER BY LOWER(e.nombre), e.id
            `,

            [
                usuario.club_id,
                usuario.rol,
                usuario.id
            ]

        );


        return res.json({

            puede_crear_eventos:
                resultado.rowCount > 0,

            equipos: resultado.rows

        });

    } catch (error) {

        console.error(
            'Error al obtener equipos autorizados:',
            error
        );

        return res.status(500).json({

            message: 'No se han podido obtener los equipos.'

        });

    }

}


// =========================================
// CREAR ENTRENAMIENTO
// =========================================

async function crearEvento(req, res) {

    const validacion = validarDatosEvento(req.body);

    if (validacion.error) {

        return res.status(400).json({

            message: validacion.error

        });

    }

    const datos = validacion.datos;

    const usuarioAutenticado = req.usuarioAutenticado;

    let client;

    try {

        client = await pool.connect();

        await client.query('BEGIN');

        // Coordinar las operaciones relacionadas del club.
        await client.query(
            'SELECT pg_advisory_xact_lock(173, $1::integer)',
            [usuarioAutenticado.club_id]
        );

        // Comprobar usuario actual

        const resultadoUsuario = await client.query(

            `
            SELECT
                id,
                club_id,
                rol

            FROM usuarios

            WHERE id = $1

            AND club_id = $2

            FOR UPDATE
            `,

            [
                usuarioAutenticado.id,
                usuarioAutenticado.club_id
            ]

        );

        if (resultadoUsuario.rowCount === 0) {

            throw errorEvento(

                401,

                'La sesión ya no es válida.'

            );

        }

        const usuario = resultadoUsuario.rows[0];


        // Comprobar equipos seleccionados

        const resultadoEquipos = await client.query(

            `
            SELECT
                id,
                nombre,
                tipo

            FROM equipos

            WHERE club_id = $1

            AND id = ANY($2::integer[])

            AND archivado = FALSE

            ORDER BY id

            FOR SHARE
            `,

            [
                usuario.club_id,
                datos.equipos
            ]

        );

        if (
            resultadoEquipos.rowCount !==
            datos.equipos.length
        ) {

            throw errorEvento(

                403,

                'Uno o varios equipos no están disponibles.'

            );

        }


        // Comprobar permisos de creación

        await comprobarPermisosEquipos(

            client,

            usuario,

            datos.equipos

        );


        // Crear evento

        const resultadoEvento = await client.query(

            `
            INSERT INTO eventos (

                club_id,
                creado_por,
                tipo,
                titulo,
                ubicacion,
                fecha_hora,
                max_participantes,
                observaciones

            )

            SELECT

                $1,
                $2,
                $3,
                $4,
                $5,
                $6::timestamptz,
                $7,
                $8

            WHERE $6::timestamptz > clock_timestamp()

            RETURNING id
            `,

            [
                usuario.club_id,
                usuario.id,
                datos.tipo,
                datos.titulo,
                datos.ubicacion,
                datos.fecha_hora,
                datos.max_participantes,
                datos.observaciones
            ]

        );

        if (resultadoEvento.rowCount === 0) {

            throw errorEvento(

                400,

                'La fecha del entrenamiento debe ser futura.'

            );

        }

        const eventoId = resultadoEvento.rows[0].id;


        // Asociar equipos

        await client.query(

            `
            INSERT INTO evento_equipos (

                evento_id,
                equipo_id,
                club_id

            )

            SELECT

                $1,
                equipo_id,
                $2

            FROM unnest($3::integer[]) AS t(equipo_id)
            `,

            [
                eventoId,
                usuario.club_id,
                datos.equipos
            ]

        );


        // Recuperar evento creado

        const resultadoFinal = await client.query(

            CONSULTA_BASE_EVENTOS + `

                AND ev.id = $4

            `,

            [
                usuario.club_id,
                usuario.id,
                usuario.rol === 'admin',
                eventoId
            ]

        );

        if (resultadoFinal.rowCount === 0) {

            throw errorEvento(

                409,

                'No se ha podido recuperar el evento creado.'

            );

        }

        const evento = prepararEvento(
            resultadoFinal.rows[0]
        );


        await client.query('COMMIT');


        return res.status(201).json({

            message: 'Entrenamiento creado correctamente.',

            evento

        });


    } catch (error) {

        if (client) {

            await client.query('ROLLBACK').catch(
                rollbackError => console.error(rollbackError)
            );

        }


        if (error.statusEvento) {

            return res.status(
                error.statusEvento
            ).json({

                message: error.message

            });

        }


        console.error(
            'Error al crear evento:',
            error
        );


        if (
            error.code === '23503' ||
            error.code === '40P01' ||
            error.code === '40001'
        ) {

            return res.status(409).json({

                message: 'Los datos han cambiado durante la operación. Inténtalo nuevamente.'

            });

        }


        return res.status(500).json({

            message: 'No se ha podido crear el entrenamiento.'

        });

    } finally {

        if (client) {

            client.release();

        }

    }

}

// =========================================
// OBTENER EVENTOS DEL DASHBOARD
// =========================================

async function obtenerEventosDashboard(req, res) {

    const usuario = req.usuarioAutenticado;

    try {

        res.set('Cache-Control', 'no-store');

        const esAdmin = usuario.rol === 'admin';

        const resultado = await pool.query(

            `
            WITH eventos_dashboard AS (

                ${CONSULTA_BASE_EVENTOS}

                AND ev.fecha_hora > statement_timestamp()

            )

            SELECT

                ed.*,

                (
                    $3::boolean

                    OR EXISTS (

                        SELECT 1

                        FROM evento_equipos ee

                        INNER JOIN usuario_equipos ue
                            ON ue.equipo_id = ee.equipo_id
                            AND ue.club_id = ee.club_id

                        WHERE ee.evento_id = ed.id

                        AND ee.club_id = ed.club_id

                        AND ue.usuario_id = $2

                        AND ue.es_capitan = TRUE

                    )

                ) AS visible_gestion_dashboard

            FROM eventos_dashboard ed

            ORDER BY ed.fecha_hora ASC, ed.id ASC
            `,

            [
                usuario.club_id,
                usuario.id,
                esAdmin
            ]

        );


        // =================================
        // PREPARAR LISTADOS
        // =================================

        const accionesPendientes = [];

        const gestionEventos = [];

        const proximosEventos = [];

        const tiposIncluidos = new Set();


        for (const fila of resultado.rows) {

            const {
                visible_gestion_dashboard,
                ...datosEvento
            } = fila;

            const evento = prepararEvento(datosEvento);


            // Excluir eventos realizados.

            if (evento.estado === 'realizado') {

                continue;

            }


            // =================================
            // ACCIONES PENDIENTES
            // =================================

            if (evento.puede_inscribirse) {

                accionesPendientes.push(evento);

            }


            // =================================
            // GESTIÓN DE EVENTOS
            // =================================

            if (
                visible_gestion_dashboard &&
                (
                    evento.estado === 'pendiente' ||
                    evento.estado === 'completo'
                )
            ) {

                gestionEventos.push(evento);

            }


            // =================================
            // PRÓXIMOS EVENTOS PERSONALES
            // =================================

            if (
                evento.inscrito &&
                !tiposIncluidos.has(evento.tipo)
            ) {

                proximosEventos.push(evento);

                tiposIncluidos.add(evento.tipo);

            }

        }


        // =================================
        // RESPUESTA
        // =================================

        return res.status(200).json({

            acciones_pendientes: accionesPendientes,

            gestion_eventos: gestionEventos,

            proximos_eventos: proximosEventos

        });


    } catch (error) {

        console.error(
            'Error al obtener eventos del dashboard:',
            error
        );

        return res.status(500).json({

            message: 'No se han podido obtener los eventos del dashboard.'

        });

    }

}

// =========================================
// OBTENER LISTADO DE EVENTOS
// =========================================

async function obtenerEventos(req, res) {

    const usuario = req.usuarioAutenticado;

    const validacion = validarFiltrosEventos(

        req.query,

        usuario

    );

    if (validacion.error) {

        return res.status(400).json({

            message: validacion.error

        });

    }

    const filtros = validacion.filtros;

    try {

        const resultado = await pool.query(

            `

            WITH eventos_club AS (

                ${CONSULTA_BASE_EVENTOS}

            )

            SELECT *

            FROM eventos_club

            WHERE (

                $8::text = 'todo_club'

                OR pertenece_equipo = TRUE

            )

            AND (

                $4::text = 'todos'

                OR tipo = $4::text

            )

            AND fecha_hora >= (

                $5::date::timestamp

                AT TIME ZONE $7::text

            )

            AND fecha_hora < (

                ($6::date + 1)::timestamp

                AT TIME ZONE $7::text

            )

            ORDER BY fecha_hora ASC, id ASC

            `,

            [

                usuario.club_id,

                usuario.id,

                usuario.rol === 'admin',

                filtros.tipo,

                filtros.desde,

                filtros.hasta,

                ZONA_HORARIA_CALENDARIO,

                filtros.ambito

            ]

        );

        const eventos = resultado.rows.map(
            prepararEvento
        );

        return res.json({

            filtros,

            total_eventos: eventos.length,

            eventos

        });

    } catch (error) {

        console.error(
            'Error al obtener eventos:',
            error
        );

        return res.status(500).json({

            message: 'No se han podido obtener los eventos.'

        });

    }

}

// =========================================
// OBTENER FICHA INDIVIDUAL
// =========================================

async function obtenerFichaEvento(req, res) {

    const id = Number(req.params.id);


    if (
        !/^[1-9]\d*$/.test(req.params.id) ||
        !idValido(id)
    ) {

        return res.status(400).json({

            message: 'El identificador del evento no es válido.'

        });

    }


    const usuario = req.usuarioAutenticado;


    try {

        const resultado = await pool.query(

            `

            WITH evento_visible AS (

                ${CONSULTA_BASE_EVENTOS}

                AND ev.id = $4

            )

            SELECT

                evento_visible.*,

                COALESCE(

                    (

                        SELECT jsonb_agg(

                            jsonb_build_object(

                                'id', u.id,

                                'nombre', u.nombre,

                                'apodo', u.apodo,

                                'fecha_inscripcion',
                                    ei.fecha_inscripcion

                            )

                            ORDER BY
                                ei.fecha_inscripcion,
                                u.id

                        )

                        FROM evento_inscripciones ei

                        INNER JOIN usuarios u

                            ON u.id = ei.usuario_id

                            AND u.club_id = ei.club_id

                        WHERE ei.evento_id =
                            evento_visible.id

                        AND ei.club_id =
                            evento_visible.club_id

                    ),

                    '[]'::jsonb

                ) AS jugadores_inscritos

            FROM evento_visible

            `,

            [

                usuario.club_id,

                usuario.id,

                usuario.rol === 'admin',

                id

            ]

        );


        if (resultado.rowCount === 0) {

            return res.status(404).json({

                message: 'El evento no existe o no está disponible.'

            });

        }


        const {

            jugadores_inscritos,
            ...datosEvento

        } = resultado.rows[0];


        const evento = prepararEvento(
            datosEvento
        );


        return res.json({

            evento,

            jugadores_inscritos

        });


    } catch (error) {

        console.error(
            'Error al obtener ficha del evento:',
            error
        );

        return res.status(500).json({

            message: 'No se ha podido obtener el evento.'

        });

    }

}


// =========================================
// MODIFICAR O ELIMINAR EVENTO
// =========================================

async function modificarEvento(
    req,
    res,
    eliminar = false
) {

    const id = Number(req.params.id);


    // Validar identificador

    if (
        !/^[1-9]\d*$/.test(req.params.id) ||
        !idValido(id)
    ) {

        return res.status(400).json({

            message: 'El identificador del evento no es válido.'

        });

    }


    // Validar datos de edición

    let datos = null;

    if (!eliminar) {

        const validacion = validarDatosEvento(
            req.body
        );

        if (validacion.error) {

            return res.status(400).json({

                message: validacion.error

            });

        }

        datos = validacion.datos;

    }


    const usuarioAutenticado =
        req.usuarioAutenticado;

    let client;

    try {

        client = await pool.connect();

        await client.query('BEGIN');

        // Coordinar las operaciones relacionadas del club.
        await client.query(
            'SELECT pg_advisory_xact_lock(173, $1::integer)',
            [usuarioAutenticado.club_id]
        );

        // =================================
        // COMPROBAR USUARIO ACTUAL
        // =================================

        const resultadoUsuario = await client.query(

            `
            SELECT
                id,
                club_id,
                rol

            FROM usuarios

            WHERE id = $1

            AND club_id = $2

            FOR UPDATE
            `,

            [
                usuarioAutenticado.id,
                usuarioAutenticado.club_id
            ]

        );

        if (resultadoUsuario.rowCount === 0) {

            throw errorEvento(

                401,

                'La sesión ya no es válida.'

            );

        }

        const usuario = resultadoUsuario.rows[0];


        // =================================
        // OBTENER Y BLOQUEAR EVENTO
        // =================================

        const resultadoEvento = await client.query(

            `
            SELECT *

            FROM eventos

            WHERE id = $1

            AND club_id = $2

            FOR UPDATE
            `,

            [
                id,
                usuario.club_id
            ]

        );

        if (resultadoEvento.rowCount === 0) {

            throw errorEvento(

                404,

                'El evento no existe o no está disponible.'

            );

        }

        const evento = resultadoEvento.rows[0];


        // =================================
        // OBTENER EQUIPOS ACTUALES
        // =================================

        const resultadoEquiposActuales =
            await client.query(

                `
                SELECT equipo_id

                FROM evento_equipos

                WHERE evento_id = $1

                AND club_id = $2

                ORDER BY equipo_id
                `,

                [
                    id,
                    usuario.club_id
                ]

            );

        const equiposActuales =
            resultadoEquiposActuales.rows.map(

                equipo => equipo.equipo_id

            );


        if (evento.tipo !== 'entrenamiento') {

            throw errorEvento(

                409,

                'Actualmente solo se pueden gestionar entrenamientos.'

            );

        }


        if (equiposActuales.length === 0) {

            throw errorEvento(

                409,

                'El evento no tiene equipos asociados.'

            );

        }


        // =================================
        // BLOQUEAR EQUIPOS AFECTADOS
        // =================================

        const equiposAfectados = [

            ...new Set([

                ...equiposActuales,

                ...(eliminar ? [] : datos.equipos)

            ])

        ].sort((a, b) => a - b);


        const resultadoEquipos = await client.query(

            `
            SELECT id

            FROM equipos

            WHERE club_id = $1

            AND id = ANY($2::integer[])

            AND ($3::boolean OR archivado = FALSE)

            ORDER BY id

            FOR UPDATE
            `,

            [
                usuario.club_id,
                equiposAfectados,
                eliminar
            ]

        );

        if (
            resultadoEquipos.rowCount !==
            equiposAfectados.length
        ) {

            throw errorEvento(

                403,

                'Uno o varios equipos no están disponibles.'

            );

        }


        // =================================
        // COMPROBAR PERMISOS DE GESTIÓN
        // =================================

        await comprobarPermisosEquipos(

            client,

            usuario,

            equiposActuales

        );


        // =================================
        // OBTENER NÚMERO DE INSCRITOS
        // =================================

        const resultadoInscritos =
            await client.query(

                `
                SELECT COUNT(*)::integer AS total

                FROM evento_inscripciones

                WHERE evento_id = $1

                AND club_id = $2
                `,

                [
                    id,
                    usuario.club_id
                ]

            );

        const totalInscritos =
            resultadoInscritos.rows[0].total;


        // =================================
        // ELIMINAR EVENTO
        // =================================

        if (eliminar) {

            await client.query(

                `
                DELETE FROM eventos

                WHERE id = $1

                AND club_id = $2
                `,

                [
                    id,
                    usuario.club_id
                ]

            );


            await client.query('COMMIT');


            return res.json({

                message: 'Entrenamiento eliminado correctamente.',

                evento_id: id,

                inscripciones_eliminadas:
                    totalInscritos

            });

        }


        // =================================
        // COMPROBAR FECHA DEL EVENTO
        // =================================

        const resultadoFecha = await client.query(

            `
            SELECT

                fecha_hora > clock_timestamp()

                AS permite_edicion

            FROM eventos

            WHERE id = $1

            AND club_id = $2
            `,

            [
                id,
                usuario.club_id
            ]

        );

        if (!resultadoFecha.rows[0].permite_edicion) {

            throw errorEvento(

                409,

                'No se puede modificar un entrenamiento realizado.'

            );

        }


        // =================================
        // COMPROBAR NUEVOS EQUIPOS
        // =================================

        await comprobarPermisosEquipos(

            client,

            usuario,

            datos.equipos

        );


        // =================================
        // COMPROBAR CAPACIDAD
        // =================================

        if (
            datos.max_participantes <
            totalInscritos
        ) {

            throw errorEvento(

                409,

                `No puedes reducir la capacidad por debajo de los ${totalInscritos} jugadores inscritos.`

            );

        }


        // =================================
        // COMPROBAR INSCRIPCIONES EXISTENTES
        // =================================

        const resultadoIncompatibles =
            await client.query(

                `
                SELECT COUNT(*)::integer AS total

                FROM evento_inscripciones ei

                WHERE ei.evento_id = $1

                AND ei.club_id = $2

                AND NOT EXISTS (

                    SELECT 1

                    FROM usuario_equipos ue

                    WHERE ue.usuario_id = ei.usuario_id

                    AND ue.club_id = ei.club_id

                    AND ue.equipo_id = ANY($3::integer[])

                )
                `,

                [
                    id,
                    usuario.club_id,
                    datos.equipos
                ]

            );

        if (resultadoIncompatibles.rows[0].total > 0) {

            throw errorEvento(

                409,

                'No puedes quitar equipos que ya tienen jugadores inscritos en el evento.'

            );

        }


        // =================================
        // ACTUALIZAR EVENTO
        // =================================

        const resultadoActualizado =
            await client.query(

                `
                UPDATE eventos

                SET

                    titulo = $3,
                    ubicacion = $4,
                    fecha_hora = $5::timestamptz,
                    max_participantes = $6,
                    observaciones = $7,
                    actualizado_en = CURRENT_TIMESTAMP

                WHERE id = $1

                AND club_id = $2

                AND fecha_hora > clock_timestamp()

                RETURNING id
                `,

                [
                    id,
                    usuario.club_id,
                    datos.titulo,
                    datos.ubicacion,
                    datos.fecha_hora,
                    datos.max_participantes,
                    datos.observaciones
                ]

            );

        if (resultadoActualizado.rowCount === 0) {

            throw errorEvento(

                409,

                'No se puede modificar un entrenamiento realizado.'

            );

        }


        // =================================
        // SINCRONIZAR EQUIPOS DEL EVENTO
        // =================================

        await client.query(

            `
            DELETE FROM evento_equipos

            WHERE evento_id = $1

            AND club_id = $2

            AND NOT (equipo_id = ANY($3::integer[]))
            `,

            [
                id,
                usuario.club_id,
                datos.equipos
            ]

        );

        await client.query(

            `
            INSERT INTO evento_equipos (

                evento_id,
                equipo_id,
                club_id

            )

            SELECT

                $1,
                equipo_id,
                $2

            FROM unnest($3::integer[]) AS t(equipo_id)

            ON CONFLICT (evento_id, equipo_id) DO NOTHING
            `,

            [
                id,
                usuario.club_id,
                datos.equipos
            ]

        );


        // =================================
        // RECUPERAR EVENTO ACTUALIZADO
        // =================================

        const resultadoFinal = await client.query(

            CONSULTA_BASE_EVENTOS + `

                AND ev.id = $4

            `,

            [
                usuario.club_id,
                usuario.id,
                usuario.rol === 'admin',
                id
            ]

        );

        if (resultadoFinal.rowCount === 0) {

            throw errorEvento(

                409,

                'No se ha podido recuperar el evento actualizado.'

            );

        }

        const eventoActualizado = prepararEvento(
            resultadoFinal.rows[0]
        );


        await client.query('COMMIT');


        return res.json({

            message: 'Entrenamiento actualizado correctamente.',

            evento: eventoActualizado

        });


    } catch (error) {

        if (client) {

            await client.query('ROLLBACK').catch(
                rollbackError => console.error(rollbackError)
            );

        }


        if (error.statusEvento) {

            return res.status(
                error.statusEvento
            ).json({

                message: error.message

            });

        }


        console.error(
            'Error al modificar evento:',
            error
        );


        if (
            error.code === '23503' ||
            error.code === '40P01' ||
            error.code === '40001'
        ) {

            return res.status(409).json({

                message: 'Los datos han cambiado durante la operación. Inténtalo nuevamente.'

            });

        }


        return res.status(500).json({

            message: eliminar
                ? 'No se ha podido eliminar el entrenamiento.'
                : 'No se ha podido actualizar el entrenamiento.'

        });

    } finally {

        if (client) {

            client.release();

        }

    }

}


async function editarEvento(req, res) {

    return modificarEvento(req, res, false);

}


async function eliminarEvento(req, res) {

    return modificarEvento(req, res, true);

}

// =========================================
// INSCRIBIRSE EN UN EVENTO
// =========================================

async function inscribirEvento(req, res) {

    const id = Number(req.params.id);

    // Validar identificador del evento.

    if (
        !/^[1-9]\d*$/.test(req.params.id) ||
        !idValido(id)
    ) {

        return res.status(400).json({

            message: 'El identificador del evento no es válido.'

        });

    }


    const usuarioAutenticado =
        req.usuarioAutenticado;

    let client;

    try {

        client = await pool.connect();

        await client.query('BEGIN');


        // =================================
        // BLOQUEAR OPERACIONES DEL CLUB
        // =================================

        await client.query(
            'SELECT pg_advisory_xact_lock(173, $1::integer)',
            [usuarioAutenticado.club_id]
        );


        // =================================
        // COMPROBAR USUARIO ACTUAL
        // =================================

        const resultadoUsuario = await client.query(

            `
            SELECT
                id,
                club_id,
                rol

            FROM usuarios

            WHERE id = $1

            AND club_id = $2

            FOR UPDATE
            `,

            [
                usuarioAutenticado.id,
                usuarioAutenticado.club_id
            ]

        );

        if (resultadoUsuario.rowCount === 0) {

            throw errorEvento(

                401,

                'La sesión ya no es válida.'

            );

        }

        const usuario = resultadoUsuario.rows[0];


        // =================================
        // OBTENER Y BLOQUEAR EVENTO
        // =================================

        const resultadoBloqueo = await client.query(

            `
            SELECT id

            FROM eventos

            WHERE id = $1

            AND club_id = $2

            FOR UPDATE
            `,

            [
                id,
                usuario.club_id
            ]

        );

        if (resultadoBloqueo.rowCount === 0) {

            throw errorEvento(

                404,

                'El evento no existe o no está disponible.'

            );

        }


        // =================================
        // COMPROBAR VISIBILIDAD DEL EVENTO
        // =================================

        const resultadoEvento = await client.query(

            CONSULTA_BASE_EVENTOS + `

                AND ev.id = $4

            `,

            [
                usuario.club_id,
                usuario.id,
                usuario.rol === 'admin',
                id
            ]

        );

        if (resultadoEvento.rowCount === 0) {

            throw errorEvento(

                404,

                'El evento no existe o no está disponible.'

            );

        }

        const evento = resultadoEvento.rows[0];


        // =================================
        // COMPROBAR TIPO DE EVENTO
        // =================================

        if (evento.tipo !== 'entrenamiento') {

            throw errorEvento(

                409,

                'Actualmente solo puedes inscribirte en entrenamientos.'

            );

        }


        // =================================
        // COMPROBAR PERTENENCIA A EQUIPOS
        // =================================

        if (!evento.pertenece_equipo) {

            throw errorEvento(

                403,

                'Debes pertenecer a alguno de los equipos asociados al entrenamiento.'

            );

        }


        // =================================
        // COMPROBAR FECHA DEL EVENTO
        // =================================

        if (evento.realizado) {

            throw errorEvento(

                409,

                'No puedes inscribirte en un entrenamiento que ya ha comenzado.'

            );

        }


        // =================================
        // COMPROBAR INSCRIPCIÓN EXISTENTE
        // =================================

        if (evento.inscrito) {

            throw errorEvento(

                409,

                'Ya estás inscrito en este entrenamiento.'

            );

        }


        // =================================
        // COMPROBAR PLAZAS DISPONIBLES
        // =================================

        if (
            evento.total_inscritos >=
            evento.max_participantes
        ) {

            throw errorEvento(

                409,

                'El entrenamiento está completo.'

            );

        }


        // =================================
        // CREAR INSCRIPCIÓN
        // =================================

        const resultadoInscripcion =
            await client.query(

                `
                INSERT INTO evento_inscripciones (

                    evento_id,
                    usuario_id,
                    club_id,
                    fecha_inscripcion

                )

                SELECT

                    ev.id,
                    $2,
                    ev.club_id,
                    clock_timestamp()

                FROM eventos ev

                WHERE ev.id = $1

                AND ev.club_id = $3

                AND ev.fecha_hora > clock_timestamp()

                RETURNING evento_id
                `,

                [
                    id,
                    usuario.id,
                    usuario.club_id
                ]

            );

        if (resultadoInscripcion.rowCount === 0) {

            throw errorEvento(

                409,

                'El entrenamiento ya ha comenzado.'

            );

        }


        // =================================
        // RECUPERAR EVENTO ACTUALIZADO
        // =================================

        const resultadoFinal = await client.query(

            CONSULTA_BASE_EVENTOS + `

                AND ev.id = $4

            `,

            [
                usuario.club_id,
                usuario.id,
                usuario.rol === 'admin',
                id
            ]

        );

        if (resultadoFinal.rowCount === 0) {

            throw errorEvento(

                409,

                'No se ha podido recuperar el entrenamiento actualizado.'

            );

        }

        const eventoActualizado = prepararEvento(
            resultadoFinal.rows[0]
        );


        await client.query('COMMIT');


        return res.status(201).json({

            message: 'Inscripción realizada correctamente.',

            evento: eventoActualizado

        });


    } catch (error) {

        if (client) {

            await client.query('ROLLBACK').catch(
                rollbackError => console.error(rollbackError)
            );

        }


        if (error.statusEvento) {

            return res.status(
                error.statusEvento
            ).json({

                message: error.message

            });

        }


        if (error.code === '23505') {

            return res.status(409).json({

                message: 'Ya estás inscrito en este entrenamiento.'

            });

        }


        if (
            error.code === '23503' ||
            error.code === '40P01' ||
            error.code === '40001'
        ) {

            return res.status(409).json({

                message: 'Los datos han cambiado durante la operación. Inténtalo nuevamente.'

            });

        }


        console.error(
            'Error al inscribirse en el evento:',
            error
        );


        return res.status(500).json({

            message: 'No se ha podido realizar la inscripción.'

        });

    } finally {

        if (client) {

            client.release();

        }

    }

}

// =========================================
// CANCELAR INSCRIPCIÓN PROPIA
// =========================================

async function cancelarInscripcionEvento(req, res) {

    const id = Number(req.params.id);


    // Validar identificador del evento.

    if (
        !/^[1-9]\d*$/.test(req.params.id) ||
        !idValido(id)
    ) {

        return res.status(400).json({

            message: 'El identificador del evento no es válido.'

        });

    }


    const usuarioAutenticado =
        req.usuarioAutenticado;

    let client;

    try {

        client = await pool.connect();

        await client.query('BEGIN');


        // =================================
        // BLOQUEAR OPERACIONES DEL CLUB
        // =================================

        await client.query(
            'SELECT pg_advisory_xact_lock(173, $1::integer)',
            [usuarioAutenticado.club_id]
        );


        // =================================
        // COMPROBAR USUARIO ACTUAL
        // =================================

        const resultadoUsuario = await client.query(

            `
            SELECT
                id,
                club_id,
                rol

            FROM usuarios

            WHERE id = $1

            AND club_id = $2

            FOR UPDATE
            `,

            [
                usuarioAutenticado.id,
                usuarioAutenticado.club_id
            ]

        );

        if (resultadoUsuario.rowCount === 0) {

            throw errorEvento(

                401,

                'La sesión ya no es válida.'

            );

        }

        const usuario = resultadoUsuario.rows[0];


        // =================================
        // OBTENER Y BLOQUEAR EVENTO
        // =================================

        const resultadoBloqueo = await client.query(

            `
            SELECT id

            FROM eventos

            WHERE id = $1

            AND club_id = $2

            FOR UPDATE
            `,

            [
                id,
                usuario.club_id
            ]

        );

        if (resultadoBloqueo.rowCount === 0) {

            throw errorEvento(

                404,

                'El evento no existe o no está disponible.'

            );

        }


        // =================================
        // COMPROBAR VISIBILIDAD DEL EVENTO
        // =================================

        const resultadoEvento = await client.query(

            CONSULTA_BASE_EVENTOS + `

                AND ev.id = $4

            `,

            [
                usuario.club_id,
                usuario.id,
                usuario.rol === 'admin',
                id
            ]

        );

        if (resultadoEvento.rowCount === 0) {

            throw errorEvento(

                404,

                'El evento no existe o no está disponible.'

            );

        }

        const evento = resultadoEvento.rows[0];


        // =================================
        // COMPROBAR TIPO DE EVENTO
        // =================================

        if (evento.tipo !== 'entrenamiento') {

            throw errorEvento(

                409,

                'Actualmente solo puedes cancelar inscripciones en entrenamientos.'

            );

        }


        // =================================
        // COMPROBAR PERTENENCIA A EQUIPOS
        // =================================

        if (!evento.pertenece_equipo) {

            throw errorEvento(

                403,

                'Debes pertenecer a alguno de los equipos asociados al entrenamiento.'

            );

        }


        // =================================
        // COMPROBAR FECHA DEL EVENTO
        // =================================

        if (evento.realizado) {

            throw errorEvento(

                409,

                'No puedes cancelar tu inscripción en un entrenamiento que ya ha comenzado.'

            );

        }


        // =================================
        // COMPROBAR INSCRIPCIÓN EXISTENTE
        // =================================

        if (!evento.inscrito) {

            throw errorEvento(

                404,

                'No estás inscrito en este entrenamiento.'

            );

        }


        // =================================
        // ELIMINAR INSCRIPCIÓN PROPIA
        // =================================

        const resultadoCancelacion =
            await client.query(

                `
                DELETE FROM evento_inscripciones ei

                USING eventos ev

                WHERE ei.evento_id = ev.id

                AND ei.club_id = ev.club_id

                AND ei.evento_id = $1

                AND ei.usuario_id = $2

                AND ei.club_id = $3

                AND ev.fecha_hora > clock_timestamp()

                RETURNING ei.evento_id
                `,

                [
                    id,
                    usuario.id,
                    usuario.club_id
                ]

            );

        if (resultadoCancelacion.rowCount === 0) {

            throw errorEvento(

                409,

                'No se ha podido cancelar la inscripción. El entrenamiento puede haber comenzado.'

            );

        }


        // =================================
        // RECUPERAR EVENTO ACTUALIZADO
        // =================================

        const resultadoFinal = await client.query(

            CONSULTA_BASE_EVENTOS + `

                AND ev.id = $4

            `,

            [
                usuario.club_id,
                usuario.id,
                usuario.rol === 'admin',
                id
            ]

        );

        if (resultadoFinal.rowCount === 0) {

            throw errorEvento(

                409,

                'No se ha podido recuperar el entrenamiento actualizado.'

            );

        }

        const eventoActualizado = prepararEvento(
            resultadoFinal.rows[0]
        );


        await client.query('COMMIT');


        return res.status(200).json({

            message: 'Inscripción cancelada correctamente.',

            evento: eventoActualizado

        });


    } catch (error) {

        if (client) {

            await client.query('ROLLBACK').catch(
                rollbackError => console.error(rollbackError)
            );

        }


        if (error.statusEvento) {

            return res.status(
                error.statusEvento
            ).json({

                message: error.message

            });

        }


        if (
            error.code === '23503' ||
            error.code === '40P01' ||
            error.code === '40001'
        ) {

            return res.status(409).json({

                message: 'Los datos han cambiado durante la operación. Inténtalo nuevamente.'

            });

        }


        console.error(
            'Error al cancelar inscripción:',
            error
        );


        return res.status(500).json({

            message: 'No se ha podido cancelar la inscripción.'

        });

    } finally {

        if (client) {

            client.release();

        }

    }

}

// =========================================
// ELIMINAR INSCRIPCIÓN DE OTRO JUGADOR
// =========================================

async function eliminarInscripcionJugador(req, res) {

    const id = Number(req.params.id);

    const usuarioId = Number(req.params.usuarioId);


    // =================================
    // VALIDAR IDENTIFICADORES
    // =================================

    if (
        !/^[1-9]\d*$/.test(req.params.id) ||
        !idValido(id)
    ) {

        return res.status(400).json({

            message: 'El identificador del evento no es válido.'

        });

    }


    if (
        !/^[1-9]\d*$/.test(req.params.usuarioId) ||
        !idValido(usuarioId)
    ) {

        return res.status(400).json({

            message: 'El identificador del jugador no es válido.'

        });

    }


    const usuarioAutenticado =
        req.usuarioAutenticado;


    // La cancelación propia utiliza otro endpoint.

    if (usuarioId === usuarioAutenticado.id) {

        return res.status(400).json({

            message: 'Debes utilizar la opción de cancelar tu propia inscripción.'

        });

    }


    let client;

    try {

        client = await pool.connect();

        await client.query('BEGIN');


        // =================================
        // BLOQUEAR OPERACIONES DEL CLUB
        // =================================

        await client.query(
            'SELECT pg_advisory_xact_lock(173, $1::integer)',
            [usuarioAutenticado.club_id]
        );


        // =================================
        // COMPROBAR USUARIO ACTUAL
        // =================================

        const resultadoUsuario = await client.query(

            `
            SELECT
                id,
                club_id,
                rol

            FROM usuarios

            WHERE id = $1

            AND club_id = $2

            FOR UPDATE
            `,

            [
                usuarioAutenticado.id,
                usuarioAutenticado.club_id
            ]

        );

        if (resultadoUsuario.rowCount === 0) {

            throw errorEvento(

                401,

                'La sesión ya no es válida.'

            );

        }

        const usuario = resultadoUsuario.rows[0];


        // =================================
        // OBTENER Y BLOQUEAR EVENTO
        // =================================

        const resultadoBloqueo = await client.query(

            `
            SELECT id

            FROM eventos

            WHERE id = $1

            AND club_id = $2

            FOR UPDATE
            `,

            [
                id,
                usuario.club_id
            ]

        );

        if (resultadoBloqueo.rowCount === 0) {

            throw errorEvento(

                404,

                'El evento no existe o no está disponible.'

            );

        }


        // =================================
        // COMPROBAR VISIBILIDAD DEL EVENTO
        // =================================

        const resultadoEvento = await client.query(

            CONSULTA_BASE_EVENTOS + `

                AND ev.id = $4

            `,

            [
                usuario.club_id,
                usuario.id,
                usuario.rol === 'admin',
                id
            ]

        );

        if (resultadoEvento.rowCount === 0) {

            throw errorEvento(

                404,

                'El evento no existe o no está disponible.'

            );

        }

        const evento = resultadoEvento.rows[0];


        // =================================
        // COMPROBAR TIPO DE EVENTO
        // =================================

        if (evento.tipo !== 'entrenamiento') {

            throw errorEvento(

                409,

                'Actualmente solo se pueden gestionar inscripciones de entrenamientos.'

            );

        }


        // =================================
        // COMPROBAR PERMISOS DE GESTIÓN
        // =================================

        if (!evento.puede_gestionar) {

            throw errorEvento(

                403,

                'No tienes permisos para eliminar las inscripciones de otros jugadores.'

            );

        }


        // =================================
        // COMPROBAR FECHA DEL EVENTO
        // =================================

        if (evento.realizado) {

            throw errorEvento(

                409,

                'No puedes eliminar inscripciones de un entrenamiento que ya ha comenzado.'

            );

        }


        // =================================
        // COMPROBAR INSCRIPCIÓN DEL JUGADOR
        // =================================

        const resultadoInscripcion =
            await client.query(

                `
                SELECT usuario_id

                FROM evento_inscripciones

                WHERE evento_id = $1

                AND usuario_id = $2

                AND club_id = $3

                FOR UPDATE
                `,

                [
                    id,
                    usuarioId,
                    usuario.club_id
                ]

            );

        if (resultadoInscripcion.rowCount === 0) {

            throw errorEvento(

                404,

                'El jugador no está inscrito en este entrenamiento.'

            );

        }


        // =================================
        // ELIMINAR INSCRIPCIÓN DEL JUGADOR
        // =================================

        const resultadoEliminacion =
            await client.query(

                `
                DELETE FROM evento_inscripciones ei

                USING eventos ev

                WHERE ei.evento_id = ev.id

                AND ei.club_id = ev.club_id

                AND ei.evento_id = $1

                AND ei.usuario_id = $2

                AND ei.club_id = $3

                AND ev.fecha_hora > clock_timestamp()

                RETURNING ei.usuario_id
                `,

                [
                    id,
                    usuarioId,
                    usuario.club_id
                ]

            );

        if (resultadoEliminacion.rowCount === 0) {

            throw errorEvento(

                409,

                'No se ha podido eliminar la inscripción. El entrenamiento puede haber comenzado.'

            );

        }


        // =================================
        // RECUPERAR EVENTO ACTUALIZADO
        // =================================

        const resultadoFinal = await client.query(

            CONSULTA_BASE_EVENTOS + `

                AND ev.id = $4

            `,

            [
                usuario.club_id,
                usuario.id,
                usuario.rol === 'admin',
                id
            ]

        );

        if (resultadoFinal.rowCount === 0) {

            throw errorEvento(

                409,

                'No se ha podido recuperar el entrenamiento actualizado.'

            );

        }

        const eventoActualizado = prepararEvento(
            resultadoFinal.rows[0]
        );


        await client.query('COMMIT');


        return res.status(200).json({

            message: 'Inscripción del jugador eliminada correctamente.',

            usuario_id: usuarioId,

            evento: eventoActualizado

        });


    } catch (error) {

        if (client) {

            await client.query('ROLLBACK').catch(
                rollbackError => console.error(rollbackError)
            );

        }


        if (error.statusEvento) {

            return res.status(
                error.statusEvento
            ).json({

                message: error.message

            });

        }


        if (
            error.code === '23503' ||
            error.code === '40P01' ||
            error.code === '40001'
        ) {

            return res.status(409).json({

                message: 'Los datos han cambiado durante la operación. Inténtalo nuevamente.'

            });

        }


        console.error(
            'Error al eliminar inscripción de otro jugador:',
            error
        );


        return res.status(500).json({

            message: 'No se ha podido eliminar la inscripción del jugador.'

        });

    } finally {

        if (client) {

            client.release();

        }

    }

}

// =========================================
// EXPORTAR FUNCIONES
// =========================================

module.exports = {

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

};