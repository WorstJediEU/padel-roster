const BRANDING_DEFAULT = Object.freeze({
    color_primario: '#FFD600',
    color_secundario: '#101010'
});

function validarColorHex(color) {
    return typeof color === 'string'
        && /^#[0-9A-Fa-f]{6}$/.test(color);
}

function hexToRgb(hex) {
    return {
        r: parseInt(hex.slice(1, 3), 16),
        g: parseInt(hex.slice(3, 5), 16),
        b: parseInt(hex.slice(5, 7), 16)
    };
}

function calcularLuminancia(hex) {
    const { r, g, b } = hexToRgb(hex);

    const valores = [r, g, b].map(valor => {
        const canal = valor / 255;

        return canal <= 0.04045
            ? canal / 12.92
            : Math.pow((canal + 0.055) / 1.055, 2.4);
    });

    return (
        0.2126 * valores[0] +
        0.7152 * valores[1] +
        0.0722 * valores[2]
    );
}

function calcularContraste(color1, color2) {
    const luminancia1 = calcularLuminancia(color1);
    const luminancia2 = calcularLuminancia(color2);

    const clara = Math.max(luminancia1, luminancia2);
    const oscura = Math.min(luminancia1, luminancia2);

    return (clara + 0.05) / (oscura + 0.05);
}

function obtenerColorTexto(fondo) {
    const contrasteBlanco = calcularContraste(fondo, '#FFFFFF');
    const contrasteNegro = calcularContraste(fondo, '#000000');

    return contrasteBlanco >= contrasteNegro
        ? '#FFFFFF'
        : '#000000';
}

function mezclarColores(color1, color2, proporcion) {
    const rgb1 = hexToRgb(color1);
    const rgb2 = hexToRgb(color2);

    const canales = ['r', 'g', 'b'].map(canal => {
        const valor = Math.round(
            rgb1[canal] * (1 - proporcion) +
            rgb2[canal] * proporcion
        );

        return valor.toString(16).padStart(2, '0');
    });

    return '#' + canales.join('').toUpperCase();
}

function adaptarColorContraste(color, fondo, contrasteMinimo = 4.5) {
    const base = validarColorHex(color) ? color.toUpperCase() : BRANDING_DEFAULT.color_primario;
    const fondoNormalizado = validarColorHex(fondo) ? fondo.toUpperCase() : BRANDING_DEFAULT.color_secundario;

    if (calcularContraste(base, fondoNormalizado) >= contrasteMinimo) {
        return base;
    }

    const destino = obtenerColorTexto(fondoNormalizado);

    for (let paso = 1; paso <= 20; paso++) {
        const colorAdaptado = mezclarColores(base, destino, paso / 20);

        if (calcularContraste(colorAdaptado, fondoNormalizado) >= contrasteMinimo) {
            return colorAdaptado;
        }
    }

    return destino;
}

function aplicarIdentidadCorporativa(club) {
    const primario = validarColorHex(club?.color_primario)
        ? club.color_primario.toUpperCase()
        : BRANDING_DEFAULT.color_primario;

    const secundario = validarColorHex(club?.color_secundario)
        ? club.color_secundario.toUpperCase()
        : BRANDING_DEFAULT.color_secundario;

    const textoPrimario = obtenerColorTexto(primario);
    const textoSecundario = obtenerColorTexto(secundario);

    const colorActivo = adaptarColorContraste(primario, secundario);
    const colorContenido = adaptarColorContraste(primario, '#101010');
    const colorTarjeta = adaptarColorContraste(primario, '#1C1C1C');

    const root = document.documentElement;

    root.style.setProperty('--brand-primary', primario);
    root.style.setProperty('--brand-secondary', secundario);
    root.style.setProperty('--brand-on-primary', textoPrimario);
    root.style.setProperty('--brand-on-secondary', textoSecundario);
    root.style.setProperty('--brand-active', colorActivo);
    root.style.setProperty('--brand-content', colorContenido);
    root.style.setProperty('--brand-card-accent', colorTarjeta);
    root.style.setProperty(
        '--brand-muted',
        mezclarColores(textoSecundario, secundario, 0.65)
    );

    root.classList.add('club-branded');
}

function obtenerInicialesClub(nombre) {
    if (typeof nombre !== 'string' || !nombre.trim()) {
        return 'PR';
    }

    const palabras = nombre
        .trim()
        .split(/\s+/)
        .filter(palabra =>
            !['de', 'del', 'la', 'el', 'los', 'las'].includes(palabra.toLowerCase())
        );

    if (palabras.length === 0) {
        return nombre.trim().slice(0, 2).toUpperCase();
    }

    if (palabras.length === 1) {
        return palabras[0].slice(0, 2).toUpperCase();
    }

    return (palabras[0][0] + palabras[1][0]).toUpperCase();
}

function mostrarLogoClub(elemento, nombre, logoUrl) {

    if (!elemento) {

        return;

    }

    const iniciales = obtenerInicialesClub(nombre);

    // MOSTRAR INICIALES POR DEFECTO

    elemento.classList.remove('club-logo-loaded');

    elemento.textContent = iniciales;


    // COMPROBAR SI EXISTE UNA RUTA

    if (typeof logoUrl !== 'string' || !logoUrl.trim()) {

        return;

    }


    try {

        const url = new URL(
            logoUrl,
            window.location.origin
        );


        // VALIDAR RUTA DEL LOGOTIPO

        if (

            url.origin !== window.location.origin ||

            !url.pathname.startsWith('/assets/img/')

        ) {

            return;

        }


        // CREAR IMAGEN

        const imagen = document.createElement('img');

        imagen.alt = `Logo de ${nombre}`;

        imagen.className = 'club-brand-image';


        // IMAGEN CARGADA CORRECTAMENTE

        imagen.addEventListener('load', () => {

            elemento.replaceChildren(imagen);

            elemento.classList.add('club-logo-loaded');

        }, { once: true });


        // ERROR AL CARGAR LA IMAGEN

        imagen.addEventListener('error', () => {

            elemento.classList.remove('club-logo-loaded');

            elemento.textContent = iniciales;

        }, { once: true });


        // INICIAR CARGA

        imagen.src = url.href;


    } catch {

        elemento.classList.remove('club-logo-loaded');

        elemento.textContent = iniciales;

    }

}