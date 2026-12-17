const express = require('express');

const path = require('path');

const pool = require('./config/db');

const sessionMiddleware = require('./config/session');

const authRoutes = require('./routes/auth.routes');
const clubRoutes = require('./routes/club.routes');
const adminRoutes = require('./routes/admin.routes');
const eventoRoutes = require ('./routes/evento.routes');

const {
    requireAuth,
    requireAdmin,
    requireGuest
} = require('./middleware/auth.middleware');


const app = express();

const PORT = process.env.PORT || 3000;


// =========================
// MIDDLEWARE
// =========================

app.use(express.json());

app.use(express.urlencoded({ extended: true }));

app.use(sessionMiddleware);


// =========================
// PÁGINAS PÚBLICAS
// =========================

app.get(['/', '/index.html'], requireGuest, (req, res) => {

    res.sendFile(

        path.join(
            __dirname,
            '../frontend/public/index.html'
        )

    );

});


app.get('/login.html', requireGuest, (req, res) => {

    res.sendFile(

        path.join(
            __dirname,
            '../frontend/public/login.html'
        )

    );

});


// REGISTRO PÚBLICO POR CLUB

app.get('/registro/:slug', requireGuest, (req, res) => {

    res.sendFile(

        path.join(
            __dirname,
            '../frontend/public/registro.html'
        )

    );

});


// EVITAR REGISTRO SIN CLUB

app.get('/registro.html', (req, res) => {

    res.redirect('/');

});


// =========================
// ARCHIVOS ESTÁTICOS
// =========================

app.use(

    express.static(

        path.join(
            __dirname,
            '../frontend/public'
        )

    )

);


// =========================
// RUTAS DE LA API
// =========================

app.use('/api/auth', authRoutes);
app.use('/api/clubs', clubRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/eventos', eventoRoutes);


// =========================
// DASHBOARD
// =========================

app.get('/dashboard', requireAuth, (req, res) => {

    res.set('Cache-Control', 'no-store');

    res.sendFile(

        path.join(
            __dirname,
            '../frontend/private/dashboard.html'
        )

    );

});


// =========================
// CALENDARIO
// =========================

app.get('/calendario', requireAuth, (req, res) => {

    res.set('Cache-Control', 'no-store');

    res.sendFile(

        path.join(
            __dirname,
            '../frontend/private/calendario.html'
        )

    );

});

// =========================
// FICHA INDIVIDUAL DEL EVENTO
// =========================

app.get('/calendario/evento/:id', requireAuth, (req, res) => {

    res.set('Cache-Control', 'no-store');

    const id = Number(req.params.id);

    if (

        !/^[1-9]\d*$/.test(req.params.id) ||

        !Number.isInteger(id) ||

        id > 2147483647

    ) {

        return res.status(400).send(
            'El identificador del evento no es válido.'
        );

    }

    res.sendFile(

        path.join(
            __dirname,
            '../frontend/private/evento.html'
        )

    );

});

// =========================
// RANKING
// =========================

app.get('/ranking', requireAuth, (req, res) => {

    res.set('Cache-Control', 'no-store');

    res.sendFile(

        path.join(
            __dirname,
            '../frontend/private/ranking.html'
        )

    );

});


// =========================
// ADMINISTRACIÓN
// =========================

app.get('/admin', requireAuth, requireAdmin, (req, res) => {

    res.set('Cache-Control', 'no-store');

    res.sendFile(

        path.join(
            __dirname,
            '../frontend/private/admin.html'
        )

    );

});


// =========================
// ESTADO DE LA APLICACIÓN
// =========================

app.get('/api/status', (req, res) => {

    res.json({

        app: 'Padel Roster',

        status: 'online'

    });

});


// =========================
// ESTADO DE POSTGRESQL
// =========================

app.get('/api/db-status', async (req, res) => {

    try {

        await pool.query('SELECT 1');

        res.json({

            database: 'padel_roster',

            status: 'connected'

        });

    } catch (error) {

        console.error(error);

        res.status(500).json({

            status: 'error',

            message: 'Error de conexión con la base de datos'

        });

    }

});


// =========================
// INICIAR SERVIDOR
// =========================

app.listen(PORT, () => {

    console.log(

        `Padel Roster iniciado en http://localhost:${PORT}`

    );

});