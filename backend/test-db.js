const pool = require('./config/db');

async function testConnection() {
    try {
        const result = await pool.query('SELECT NOW()');

        console.log('Conexión correcta con Padel Roster');
        console.log('Fecha y hora de PostgreSQL:', result.rows[0].now);

    } catch (error) {
        console.error('Error al conectar con PostgreSQL:', error.message);

    } finally {
        await pool.end();
    }
}

testConnection();