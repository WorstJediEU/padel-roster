const pool = require('../config/db');

const bcrypt = require('bcrypt');


// =========================
// OBTENER CLUB PARA REGISTRO
// =========================

async function obtenerClubRegistro(req, res) {
    try {
        res.set('Cache-Control', 'no-store');

        const rawSlug = req.params?.slug;
        if (typeof rawSlug !== 'string') {
            return res.status(400).json({
                message: 'Enlace de registro no válido'
            });
        }

        const slug = rawSlug.trim().toLowerCase();

        if (
            slug.length > 100 ||
            !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
        ) {
            return res.status(400).json({
                message: 'Enlace de registro no válido'
            });
        }

        const resultado = await pool.query(
            `
            SELECT
                nombre,
                slug,
                registro_activo,
                color_primario,
                color_secundario,
                logo_url
            FROM clubs
            WHERE slug = $1
            `,
            [slug]
        );

        if (resultado.rows.length === 0) {
            return res.status(404).json({
                message: 'El club no existe'
            });
        }

        const club = resultado.rows[0];
        const datosClub = {
            nombre: club.nombre,
            slug: club.slug,
            registro_activo: club.registro_activo,
            color_primario: club.color_primario,
            color_secundario: club.color_secundario,
            logo_url: club.logo_url
        };

        if (!club.registro_activo) {
            return res.status(403).json({
                message: 'El registro de este club está cerrado',
                club: datosClub
            });
        }

        return res.status(200).json({
            club: datosClub
        });
    } catch (error) {
        console.error('Error al obtener club:', error);
        return res.status(500).json({
            message: 'Error interno del servidor'
        });
    }
}

// =========================
// REGISTRAR JUGADOR
// =========================

async function registrarJugador(req, res) {

    let cliente;

    let transaccionActiva = false;

    try {

        res.set('Cache-Control', 'no-store');


        // OBTENER SLUG DEL CLUB

        const slug = req.params.slug
            .trim()
            .toLowerCase();


        // VALIDAR SLUG

        if (
            slug.length > 100 ||
            !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
        ) {

            return res.status(400).json({

                message: 'Enlace de registro no válido'

            });

        }


        // OBTENER DATOS DEL FORMULARIO

        const {
            nombre,
            apodo,
            email,
            genero,
            posicion_preferida,
            password,
            confirmar_password
        } = req.body || {};


        // VALIDAR CAMPOS OBLIGATORIOS

        if (
            typeof nombre !== 'string' ||
            typeof email !== 'string' ||
            typeof genero !== 'string' ||
            typeof posicion_preferida !== 'string' ||
            typeof password !== 'string' ||
            typeof confirmar_password !== 'string' ||
            !nombre.trim() ||
            !email.trim() ||
            !genero ||
            !posicion_preferida ||
            !password ||
            !confirmar_password
        ) {

            return res.status(400).json({

                message: 'Debes completar todos los campos obligatorios'

            });

        }


        // VALIDAR TIPO DE APODO

        if (
            apodo !== undefined &&
            apodo !== null &&
            typeof apodo !== 'string'
        ) {

            return res.status(400).json({

                message: 'El apodo no es válido'

            });

        }


        // NORMALIZAR DATOS

        const nombreNormalizado = nombre.trim();

        const apodoNormalizado = apodo
            ? apodo.trim() || null
            : null;

        const emailNormalizado = email.trim().toLowerCase();

        const generoNormalizado = genero.trim().toLowerCase();

        const posicionNormalizada =
            posicion_preferida.trim().toLowerCase();


        // VALIDAR NOMBRE

        if (nombreNormalizado.length > 100) {

            return res.status(400).json({

                message: 'El nombre no puede superar los 100 caracteres'

            });

        }


        // VALIDAR APODO

        if (
            apodoNormalizado &&
            apodoNormalizado.length > 50
        ) {

            return res.status(400).json({

                message: 'El apodo no puede superar los 50 caracteres'

            });

        }


        // VALIDAR EMAIL

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (
            emailNormalizado.length > 255 ||
            !emailRegex.test(emailNormalizado)
        ) {

            return res.status(400).json({

                message: 'El correo electrónico no es válido'

            });

        }


        // VALIDAR GÉNERO

        if (
            !['masculino', 'femenino'].includes(
                generoNormalizado
            )
        ) {

            return res.status(400).json({

                message: 'Debes seleccionar un género válido'

            });

        }


        // VALIDAR POSICIÓN PREFERIDA

        if (
            !['derecha', 'reves'].includes(
                posicionNormalizada
            )
        ) {

            return res.status(400).json({

                message: 'Debes seleccionar una posición válida'

            });

        }


        // VALIDAR LONGITUD DE CONTRASEÑA

        if (password.length < 8) {

            return res.status(400).json({

                message: 'La contraseña debe tener al menos 8 caracteres'

            });

        }

        if (Buffer.byteLength(password, 'utf8') > 72) {

            return res.status(400).json({

                message: 'La contraseña no puede superar los 72 bytes'

            });

        }


        // COMPROBAR CONTRASEÑAS

        if (password !== confirmar_password) {

            return res.status(400).json({

                message: 'Las contraseñas no coinciden'

            });

        }


        // COMPROBAR CLUB

        const resultadoClub = await pool.query(

            `SELECT id, registro_activo
             FROM clubs
             WHERE slug = $1`,

            [slug]

        );

        if (resultadoClub.rows.length === 0) {

            return res.status(404).json({

                message: 'El club no existe'

            });

        }

        if (!resultadoClub.rows[0].registro_activo) {

            return res.status(403).json({

                message: 'El registro de este club está cerrado'

            });

        }


        // COMPROBAR EMAIL DUPLICADO

        const resultadoEmail = await pool.query(

            `SELECT id
             FROM usuarios
             WHERE email = $1`,

            [emailNormalizado]

        );

        if (resultadoEmail.rows.length > 0) {

            return res.status(409).json({

                message: 'Ya existe un usuario con este correo electrónico'

            });

        }


        // GENERAR HASH DE LA CONTRASEÑA

        const passwordHash = await bcrypt.hash(
            password,
            12
        );


        // INICIAR TRANSACCIÓN

        cliente = await pool.connect();

        await cliente.query('BEGIN');

        transaccionActiva = true;


        // VOLVER A COMPROBAR Y BLOQUEAR EL CLUB

        const resultadoClubFinal = await cliente.query(

            `SELECT
                id,
                nombre,
                registro_activo
             FROM clubs
             WHERE slug = $1
             FOR SHARE`,

            [slug]

        );

        if (resultadoClubFinal.rows.length === 0) {

            await cliente.query('ROLLBACK');

            transaccionActiva = false;

            return res.status(404).json({

                message: 'El club no existe'

            });

        }

        const club = resultadoClubFinal.rows[0];

        if (!club.registro_activo) {

            await cliente.query('ROLLBACK');

            transaccionActiva = false;

            return res.status(403).json({

                message: 'El registro de este club está cerrado'

            });

        }


        // CREAR USUARIO

        const resultadoUsuario = await cliente.query(

            `INSERT INTO usuarios (
                nombre,
                apodo,
                email,
                password,
                club_id,
                rol,
                genero,
                posicion_preferida
            )
            VALUES (
                $1, $2, $3, $4, $5,
                'jugador', $6, $7
            )
            RETURNING
                id,
                nombre,
                apodo,
                email,
                club_id,
                rol,
                genero,
                posicion_preferida`,

            [
                nombreNormalizado,
                apodoNormalizado,
                emailNormalizado,
                passwordHash,
                club.id,
                generoNormalizado,
                posicionNormalizada
            ]

        );


        // CONFIRMAR TRANSACCIÓN

        await cliente.query('COMMIT');

        transaccionActiva = false;


        // PREPARAR RESPUESTA

        const usuario = resultadoUsuario.rows[0];

        usuario.estado = 'pendiente';

        usuario.club_nombre = club.nombre;


        // CONFIRMAR REGISTRO

        return res.status(201).json({

            message: 'Registro completado correctamente',

            usuario

        });


    } catch (error) {

        if (cliente && transaccionActiva) {

            try {

                await cliente.query('ROLLBACK');

            } catch (rollbackError) {

                console.error(
                    'Error al revertir registro:',
                    rollbackError
                );

            }

        }


        // CONTROLAR EMAIL DUPLICADO EN POSTGRESQL

        if (
            error.code === '23505' &&
            error.constraint === 'usuarios_email_key'
        ) {

            return res.status(409).json({

                message: 'Ya existe un usuario con este correo electrónico'

            });

        }


        console.error('Error al registrar jugador:', error);

        return res.status(500).json({

            message: 'Error interno del servidor'

        });


    } finally {

        if (cliente) {

            cliente.release();

        }

    }

}


// =========================
// EXPORTAR FUNCIONES
// =========================

module.exports = {

    obtenerClubRegistro,
    registrarJugador

};