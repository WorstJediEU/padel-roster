const bcrypt = require('bcrypt');

const pool = require('../config/db');


// =========================
// LOGIN
// =========================

async function login(req, res) {

    try {

        const { email, password } = req.body;

        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !email.trim() ||
            !password
        ) {

            return res.status(400).json({
                message: 'Debes introducir el email y la contraseña'
            });

        }

        const emailNormalizado = email.trim().toLowerCase();

        const resultado = await pool.query(

            `SELECT
                id,
                nombre,
                apodo,
                email,
                password,
                club_id,
                rol
             FROM usuarios
             WHERE email = $1`,

            [emailNormalizado]

        );

        if (resultado.rows.length === 0) {

            return res.status(401).json({
                message: 'Email o contraseña incorrectos'
            });

        }

        const usuario = resultado.rows[0];

        const passwordCorrecta = await bcrypt.compare(
            password,
            usuario.password
        );

        if (!passwordCorrecta) {

            return res.status(401).json({
                message: 'Email o contraseña incorrectos'
            });

        }


        // REGENERAR SESIÓN

        await new Promise((resolve, reject) => {

            req.session.regenerate((error) => {

                if (error) {
                    return reject(error);
                }

                resolve();

            });

        });


        // GUARDAR DATOS DE SESIÓN

        req.session.usuario = {

            id: usuario.id,

            club_id: usuario.club_id,

            rol: usuario.rol

        };

        await new Promise((resolve, reject) => {

            req.session.save((error) => {

                if (error) {
                    return reject(error);
                }

                resolve();

            });

        });

        return res.status(200).json({

            message: 'Sesión iniciada correctamente',

            usuario: {

                id: usuario.id,

                nombre: usuario.nombre,

                apodo: usuario.apodo,

                email: usuario.email,

                club_id: usuario.club_id,

                rol: usuario.rol

            }

        });

    } catch (error) {

        console.error('Error en el login:', error);

        return res.status(500).json({
            message: 'Error interno del servidor'
        });

    }

}


// =========================
// OBTENER USUARIO ACTUAL
// =========================

async function me(req, res) {

    try {

        res.set('Cache-Control', 'no-store');

        const usuarioId = req.session?.usuario?.id;

        if (!usuarioId) {

            return res.status(401).json({

                message: 'Sesión no disponible'

            });

        }

        const resultado = await pool.query(`

            SELECT

                u.id,
                u.nombre,
                u.apodo,
                u.email,
                u.rol,
                u.genero,
                u.posicion_preferida,
                u.club_id,

                c.nombre AS club_nombre,
                c.slug AS club_slug,
                c.registro_activo,

                c.color_primario,
                c.color_secundario,
                c.logo_url,

                (
                    SELECT COUNT(*)::INTEGER
                    FROM usuario_equipos ue
                    WHERE ue.usuario_id = u.id
                    AND ue.club_id = u.club_id
                ) AS total_equipos,

                (
                    SELECT COUNT(*)::INTEGER
                    FROM usuario_equipos ue
                    WHERE ue.usuario_id = u.id
                    AND ue.club_id = u.club_id
                    AND ue.es_capitan = TRUE
                ) AS total_capitanias,

                COALESCE(
                    (
                        SELECT jsonb_agg(
                            jsonb_build_object(
                                'id', e.id,
                                'nombre', e.nombre,
                                'es_capitan', ue.es_capitan
                            )
                            ORDER BY LOWER(e.nombre), e.id
                        )

                        FROM usuario_equipos ue

                        INNER JOIN equipos e
                            ON e.id = ue.equipo_id
                            AND e.club_id = ue.club_id

                        WHERE ue.usuario_id = u.id
                        AND ue.club_id = u.club_id
                        AND e.archivado = FALSE
                    ),

                    '[]'::jsonb

                ) AS equipos

            FROM usuarios u

            INNER JOIN clubs c
                ON c.id = u.club_id

            WHERE u.id = $1

        `, [usuarioId]);


        if (resultado.rows.length === 0) {

            return res.status(401).json({

                message: 'Usuario no disponible'

            });

        }


        const usuario = resultado.rows[0];


        // Estado del jugador

        usuario.estado =
            usuario.total_equipos > 0
                ? 'activo'
                : 'pendiente';


        // Capitanías

        usuario.es_capitan =
            usuario.total_capitanias > 0;


        // Perfil del usuario

        if (usuario.rol === 'admin') {

            usuario.perfil = 'admin';

        } else if (usuario.es_capitan) {

            usuario.perfil = 'capitan';

        } else {

            usuario.perfil = 'jugador';

        }


        return res.status(200).json({

            usuario

        });


    } catch (error) {

        console.error(
            'Error al obtener usuario:',
            error
        );

        return res.status(500).json({

            message: 'Error interno del servidor'

        });

    }

}

// =========================
// CERRAR SESIÓN
// =========================

async function logout(req, res) {

    try {

        if (req.session) {

            await new Promise((resolve, reject) => {

                req.session.destroy((error) => {

                    if (error) {
                        return reject(error);
                    }

                    resolve();

                });

            });

        }

        res.clearCookie('padel_roster.sid', {

            path: '/',

            httpOnly: true,

            secure: process.env.NODE_ENV === 'production',

            sameSite: 'lax'

        });

        res.set('Cache-Control', 'no-store');

        return res.status(200).json({
            message: 'Sesión cerrada correctamente'
        });

    } catch (error) {

        console.error('Error en el logout:', error);

        return res.status(500).json({
            message: 'No se ha podido cerrar la sesión'
        });

    }

}


module.exports = {

    login,

    me,

    logout

};