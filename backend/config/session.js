const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const pool = require('./db');

if (!process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET no está configurado');
}

const sessionMiddleware = session({

    store: new PgSession({
        pool: pool,
        tableName: 'session',
        createTableIfMissing: true
    }),

    name: 'padel_roster.sid',

    secret: process.env.SESSION_SECRET,

    resave: false,

    saveUninitialized: false,

    rolling: true,

    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 30 * 24 * 60 * 60 * 1000
    }

});

module.exports = sessionMiddleware;