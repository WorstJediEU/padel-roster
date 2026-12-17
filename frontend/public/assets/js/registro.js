// ========================================
// ELEMENTOS DEL FORMULARIO
// ========================================

const registroForm = document.getElementById('registroForm');
const registroButton = document.getElementById('registroButton');
const registroMessage = document.getElementById('registroMessage');

const clubName = document.getElementById('clubName');
const clubLogo = document.getElementById('clubLogo');
const clubMessage = document.getElementById('clubMessage');

const registroSuccess = document.getElementById('registroSuccess');
const successMessage = document.getElementById('successMessage');
const registrationLogin = document.getElementById('registrationLogin');

// ========================================
// OBTENER SLUG DEL CLUB
// ========================================

const slug = (
    window.location.pathname
        .split('/')
        .filter(Boolean)
        .pop() || ''
).trim().toLowerCase();

// ========================================
// UTILIDADES
// ========================================

function mostrarMensaje(elemento, mensaje, tipo = '') {
    if (!elemento) {
        return;
    }

    elemento.textContent = mensaje;
    elemento.classList.remove('error', 'success');

    if (tipo) {
        elemento.classList.add(tipo);
    }
}

async function leerJsonSeguro(response) {
    const texto = await response.text();

    if (!texto) {
        return {};
    }

    try {
        return JSON.parse(texto);
    } catch {
        return {};
    }
}

// ========================================
// OBTENER INFORMACIÓN DEL CLUB
// ========================================

async function cargarClub() {
    registroForm.hidden = true;
    registroButton.disabled = true;

    const slugNormalizado = (slug ?? '').trim().toLowerCase();

    if (
        slugNormalizado.length > 100 ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slugNormalizado)
    ) {
        clubName.textContent = 'Registro no disponible';
        mostrarMensaje(
            clubMessage,
            'El enlace de registro no es válido.',
            'error'
        );
        return;
    }

    try {
        const response = await fetch(
            `/api/clubs/${encodeURIComponent(slugNormalizado)}/registro`,
            {
                method: 'GET',
                credentials: 'same-origin',
                cache: 'no-store'
            }
        );

        let data = null;
        try {
            data = await response.json();
        } catch {
            data = null;
        }

        if (data?.club) {
            const club = data.club;
            aplicarIdentidadCorporativa(club);
            mostrarLogoClub(clubLogo, club.nombre, club.logo_url);
            clubName.textContent = club.nombre;
            document.title = `Registro | ${club.nombre} | Padel Roster`;
        }

        if (!response.ok) {
            if (!data?.club) {
                clubName.textContent = 'Registro no disponible';
            }
            mostrarMensaje(
                clubMessage,
                data?.message || 'No se ha podido obtener el club.',
                'error'
            );
            return;
        }

        if (!data?.club || !data.club.registro_activo) {
            mostrarMensaje(
                clubMessage,
                data?.message || 'El registro no está disponible.',
                'error'
            );
            return;
        }

        mostrarMensaje(clubMessage, '');
        registroForm.hidden = false;
        registroButton.disabled = false;
    } catch (error) {
        console.error('Error al cargar el club:', error);
        clubName.textContent = 'Registro no disponible';
        mostrarMensaje(
            clubMessage,
            'No se ha podido conectar con el servidor.',
            'error'
        );
    }
}

// ========================================
// MOSTRAR U OCULTAR CONTRASEÑAS
// ========================================

function configurarVisibilidadPassword(botonId, inputId) {
    const boton = document.getElementById(botonId);
    const input = document.getElementById(inputId);

    if (!boton || !input) {
        return;
    }

    boton.addEventListener('click', () => {
        const passwordOculta = input.type === 'password';

        input.type = passwordOculta ? 'text' : 'password';
        boton.textContent = passwordOculta ? 'Ocultar' : 'Mostrar';
        boton.setAttribute('aria-pressed', String(passwordOculta));
    });
}

configurarVisibilidadPassword('togglePassword', 'password');
configurarVisibilidadPassword('toggleConfirmPassword', 'confirmar_password');

// ========================================
// HABILITAR O DESHABILITAR FORMULARIO
// ========================================

function bloquearFormulario(bloqueado) {
    if (!registroForm) {
        return;
    }

    const elementos = registroForm.querySelectorAll(
        'input, select, button, textarea'
    );

    elementos.forEach(elemento => {
        elemento.disabled = bloqueado;
    });

    if (registroButton) {
        registroButton.textContent = bloqueado
            ? 'Registrando...'
            : 'Registrarme';
    }
}

// ========================================
// REGISTRAR JUGADOR
// ========================================

registroForm?.addEventListener('submit', async event => {
    event.preventDefault();

    mostrarMensaje(registroMessage, '');

    const formData = new FormData(registroForm);

    const nombre = String(formData.get('nombre') || '').trim();
    const apodo = String(formData.get('apodo') || '').trim();
    const email = String(formData.get('email') || '').trim().toLowerCase();
    const genero = String(formData.get('genero') || '');
    const posicion_preferida = String(formData.get('posicion_preferida') || '');
    const password = String(formData.get('password') || '');
    const confirmar_password = String(formData.get('confirmar_password') || '');

    if (
        !nombre ||
        !email ||
        !genero ||
        !posicion_preferida ||
        !password ||
        !confirmar_password
    ) {
        mostrarMensaje(
            registroMessage,
            'Debes completar todos los campos obligatorios.',
            'error'
        );
        return;
    }

    if (nombre.length > 100) {
        mostrarMensaje(
            registroMessage,
            'El nombre no puede superar los 100 caracteres.',
            'error'
        );
        return;
    }

    if (apodo.length > 50) {
        mostrarMensaje(
            registroMessage,
            'El apodo no puede superar los 50 caracteres.',
            'error'
        );
        return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (email.length > 255 || !emailRegex.test(email)) {
        mostrarMensaje(
            registroMessage,
            'El correo electrónico no es válido.',
            'error'
        );
        return;
    }

    if (!['masculino', 'femenino'].includes(genero)) {
        mostrarMensaje(
            registroMessage,
            'Debes seleccionar un género válido.',
            'error'
        );
        return;
    }

    if (!['derecha', 'reves'].includes(posicion_preferida)) {
        mostrarMensaje(
            registroMessage,
            'Debes seleccionar una posición válida.',
            'error'
        );
        return;
    }

    if (password.length < 8) {
        mostrarMensaje(
            registroMessage,
            'La contraseña debe tener al menos 8 caracteres.',
            'error'
        );
        return;
    }

    const passwordBytes = new TextEncoder().encode(password).length;

    if (passwordBytes > 72) {
        mostrarMensaje(
            registroMessage,
            'La contraseña no puede superar los 72 bytes.',
            'error'
        );
        return;
    }

    if (password !== confirmar_password) {
        mostrarMensaje(
            registroMessage,
            'Las contraseñas no coinciden.',
            'error'
        );
        return;
    }

    bloquearFormulario(true);

    let mantenerBloqueado = false;

    try {
        const response = await fetch(
            `/api/clubs/${encodeURIComponent(slug)}/registro`,
            {
                method: 'POST',
                credentials: 'same-origin',
                cache: 'no-store',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    nombre,
                    apodo,
                    email,
                    genero,
                    posicion_preferida,
                    password,
                    confirmar_password
                })
            }
        );

        const data = await leerJsonSeguro(response);

        if (!response.ok) {
            if (response.status === 403 || response.status === 404) {
                mantenerBloqueado = true;
                registroForm.hidden = true;

                mostrarMensaje(
                    clubMessage,
                    data.message || 'El registro ya no está disponible.',
                    'error'
                );
            } else {
                mostrarMensaje(
                    registroMessage,
                    data.message || 'No se ha podido completar el registro.',
                    'error'
                );
            }

            return;
        }

        mantenerBloqueado = true;

        registroForm.reset();
        registroForm.hidden = true;

        if (registrationLogin) {
            registrationLogin.hidden = true;
        }

        const nombreClubActual = clubName?.textContent || 'el club';

        if (successMessage) {
            successMessage.textContent =
                `¡Bienvenido/a a ${nombreClubActual}, ${nombre}!`;
        }

        if (registroSuccess) {
            registroSuccess.hidden = false;
            registroSuccess.tabIndex = -1;
            registroSuccess.focus();
        }
    } catch (error) {
        console.error('Error al registrar jugador:', error);

        mostrarMensaje(
            registroMessage,
            'No se ha podido conectar con el servidor.',
            'error'
        );
    } finally {
        if (!mantenerBloqueado) {
            bloquearFormulario(false);
        }
    }
});

// ========================================
// INICIALIZAR PÁGINA
// ========================================

cargarClub();