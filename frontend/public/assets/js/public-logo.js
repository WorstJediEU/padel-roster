// ========================================
// PADEL ROSTER - LOGOTIPO PÚBLICO
// ========================================

(function () {

    'use strict';


    const LOGO_URL =
        '/assets/img/LogoPadelRoster.png';


    // LOCALIZAR CONTENEDORES DEL LOGOTIPO

    const contenedores =
        document.querySelectorAll('.public-logo');


    // CARGAR LOGOTIPO

    for (const contenedor of contenedores) {

        const imagen = new Image();

        imagen.alt = 'Padel Roster';

        imagen.className = 'public-logo-image';


        // IMAGEN DISPONIBLE

        imagen.addEventListener('load', () => {

            contenedor.replaceChildren(imagen);

        }, { once: true });


        // IMAGEN NO DISPONIBLE

        imagen.addEventListener('error', () => {

            // Se conserva el logotipo de texto
            // que ya existe en el HTML.

        }, { once: true });


        // INICIAR CARGA

        imagen.src = LOGO_URL;

    }

})();