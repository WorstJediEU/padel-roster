const pageMessage = document.getElementById('pageMessage');

const pageContent = document.getElementById('pageContent');

const paginaActiva = document.body.dataset.page;


// =========================
// CARGAR PÁGINA PRIVADA
// =========================

async function cargarPaginaPrivada() {

    try {

        // CONSULTAR USUARIO CONECTADO

        const response = await fetch('/api/auth/me', {

            credentials: 'same-origin',
            cache: 'no-store'

        });


        // COMPROBAR AUTENTICACIÓN

        if (response.status === 401) {

            window.location.replace('/login.html');

            return;

        }


        // COMPROBAR RESPUESTA

        if (!response.ok) {

            throw new Error(
                'Error al obtener los datos del usuario'
            );

        }


        // OBTENER DATOS

        const data = await response.json();

        const usuario = data.usuario;


        // COMPROBACIÓN ADICIONAL DE ADMINISTRACIÓN

        if (
            paginaActiva === 'admin' &&
            usuario.rol !== 'admin'
        ) {

            window.location.replace('/dashboard');

            return;

        }


        // INICIALIZAR LAYOUT

        inicializarLayout(usuario, paginaActiva);


        // MOSTRAR CONTENIDO

        pageMessage.hidden = true;

        pageContent.hidden = false;


    } catch (error) {

        console.error(error);

        pageMessage.textContent =
            'No se ha podido cargar la página';

        pageMessage.classList.add('error');

    }

}


// =========================
// INICIALIZAR
// =========================

cargarPaginaPrivada();