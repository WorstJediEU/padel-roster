const bcrypt = require('bcrypt');

const pool = require('../config/db');


// =========================
// CREAR USUARIO DE PRUEBA
// =========================

async function crearUsuarioPrueba() {

    try {

        // DATOS DEL USUARIO

        const nombre = 'Jugador de prueba';

        const apodo = 'Test';

        const email = 'prueba@example.com';

        const password = 'Prueba123!';

        const genero = 'masculino';

        const posicionPreferida = 'derecha';

        const rol = 'jugador';


        // BUSCAR CLUB PENWINS

        const resultadoClub = await pool.query(

            `SELECT id
             FROM clubs
             WHERE slug = $1`,

            ['penwins']

        );


        // COMPROBAR SI EXISTE EL CLUB

        if (resultadoClub.rows.length === 0) {

            console.error('El club Penwins no existe');

            return;

        }

        const clubId = resultadoClub.rows[0].id;


        // COMPROBAR SI EXISTE EL USUARIO

        const resultadoUsuario = await pool.query(

            `SELECT id
             FROM usuarios
             WHERE email = $1`,

            [email]

        );

        if (resultadoUsuario.rows.length > 0) {

            console.log('El usuario de prueba ya existe');

            return;

        }


        // GENERAR HASH DE LA CONTRASEÑA

        const passwordHash = await bcrypt.hash(
            password,
            12
        );


        // CREAR USUARIO EN POSTGRESQL

        const resultado = await pool.query(

            `INSERT INTO usuarios (
                nombre,
                apodo,
                email,
                password,
                club_id,
                rol,
                posicion_preferida,
                genero
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING
                id,
                nombre,
                apodo,
                email,
                club_id,
                rol,
                posicion_preferida,
                genero`,

            [
                nombre,
                apodo,
                email,
                passwordHash,
                clubId,
                rol,
                posicionPreferida,
                genero
            ]

        );


        // MOSTRAR RESULTADO

        console.log('Usuario de prueba creado correctamente');

        console.log(resultado.rows[0]);


    } catch (error) {

        console.error(
            'Error al crear el usuario de prueba:',
            error
        );

        process.exitCode = 1;


    } finally {

        // CERRAR CONEXIÓN CON POSTGRESQL

        await pool.end();

    }

}


// =========================
// EJECUTAR SCRIPT
// =========================

crearUsuarioPrueba();