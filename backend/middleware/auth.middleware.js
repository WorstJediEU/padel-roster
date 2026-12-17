const pool = require('../config/db');

// Obtener los datos actuales del usuario autenticado
async function obtenerUsuarioAutenticado(req) {
    // Comprobar si existe una sesión de usuario
    if (!req.session || !req.session.usuario) {
        return null;
    }

    const usuarioId = req.session.usuario.id;

    // Validar el identificador almacenado en la sesión
    if (
        !Number.isInteger(usuarioId) ||
        usuarioId <= 0 ||
        usuarioId > 2147483647
    ) {
        return null;
    }

    // Evitar consultas duplicadas durante una misma petición
    if (
        req.usuarioAutenticado &&
        req.usuarioAutenticado.id === usuarioId
    ) {
        return req.usuarioAutenticado;
    }

    // Consultar los datos actuales en PostgreSQL
    const resultado = await pool.query(
        `
        SELECT
            id,
            club_id,
            rol
        FROM usuarios
        WHERE id = $1
        `,
        [usuarioId]
    );

    // El usuario ya no existe
    if (resultado.rowCount === 0) {
        return null;
    }

    const usuario = resultado.rows[0];

    // Actualizar los datos de autenticación de la petición
    req.usuarioAutenticado = usuario;

    // Mantener sincronizados los datos de la sesión
    if (
        req.session.usuario.club_id !== usuario.club_id ||
        req.session.usuario.rol !== usuario.rol
    ) {
        req.session.usuario = {
            id: usuario.id,
            club_id: usuario.club_id,
            rol: usuario.rol
        };
    }

    return usuario;
}

// Invalidar una sesión que ya no es válida
async function invalidarSesion(req, res) {
    try {
        if (req.session) {
            await new Promise((resolve, reject) => {
                req.session.destroy((error) => {
                    if (error) {
                        reject(error);
                    } else {
                        resolve();
                    }
                });
            });
        }
    } finally {
        res.clearCookie('padel_roster.sid', {
            path: '/',
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax'
        });
    }
}

// Proteger páginas privadas
async function requireAuth(req, res, next) {
    res.set('Cache-Control', 'no-store');

    try {
        const usuario = await obtenerUsuarioAutenticado(req);

        if (!usuario) {
            if (req.session && req.session.usuario) {
                await invalidarSesion(req, res);
            }

            return res.redirect('/login.html');
        }

        return next();

    } catch (error) {
        console.error('Error al comprobar autenticación:', error);

        return res.status(500).send(
            'No se ha podido comprobar la autenticación.'
        );
    }
}

// Proteger endpoints privados
async function requireApiAuth(req, res, next) {
    res.set('Cache-Control', 'no-store');

    try {
        const usuario = await obtenerUsuarioAutenticado(req);

        if (!usuario) {
            if (req.session && req.session.usuario) {
                await invalidarSesion(req, res);
            }

            return res.status(401).json({
                message: 'Debes iniciar sesión.'
            });
        }

        return next();

    } catch (error) {
        console.error('Error al comprobar autenticación API:', error);

        return res.status(500).json({
            message: 'No se ha podido comprobar la autenticación.'
        });
    }
}

// Proteger páginas de Administración
async function requireAdmin(req, res, next) {
    res.set('Cache-Control', 'no-store');

    try {
        const usuario = await obtenerUsuarioAutenticado(req);

        if (!usuario) {
            if (req.session && req.session.usuario) {
                await invalidarSesion(req, res);
            }

            return res.redirect('/login.html');
        }

        if (usuario.rol !== 'admin') {
            return res.status(403).send(
                'No tienes permisos para acceder a esta página.'
            );
        }

        req.admin = usuario;

        return next();

    } catch (error) {
        console.error('Error al comprobar permisos:', error);

        return res.status(500).send(
            'No se han podido comprobar los permisos.'
        );
    }
}

// Proteger endpoints de Administración
async function requireApiAdmin(req, res, next) {
    res.set('Cache-Control', 'no-store');

    try {
        const usuario = await obtenerUsuarioAutenticado(req);

        if (!usuario) {
            if (req.session && req.session.usuario) {
                await invalidarSesion(req, res);
            }

            return res.status(401).json({
                message: 'Debes iniciar sesión.'
            });
        }

        if (usuario.rol !== 'admin') {
            return res.status(403).json({
                message: 'No tienes permisos de administrador.'
            });
        }

        req.admin = usuario;

        return next();

    } catch (error) {
        console.error('Error al comprobar permisos API:', error);

        return res.status(500).json({
            message: 'No se han podido comprobar los permisos.'
        });
    }
}

// Impedir el acceso a páginas públicas de autenticación
// cuando el usuario ya tiene una sesión válida
async function requireGuest(req, res, next) {
    res.set('Cache-Control', 'no-store');

    try {
        if (!req.session || !req.session.usuario) {
            return next();
        }

        const usuario = await obtenerUsuarioAutenticado(req);

        if (usuario) {
            return res.redirect('/dashboard');
        }

        // La sesión existe, pero el usuario ya no existe
        await invalidarSesion(req, res);

        return next();

    } catch (error) {
        console.error('Error al comprobar sesión existente:', error);

        return res.status(500).send(
            'No se ha podido comprobar la sesión.'
        );
    }
}

module.exports = {
    requireAuth,
    requireApiAuth,
    requireAdmin,
    requireApiAdmin,
    requireGuest
};