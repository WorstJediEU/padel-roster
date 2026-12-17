const loginForm = document.getElementById('loginForm');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const togglePassword = document.getElementById('togglePassword');
const loginMessage = document.getElementById('loginMessage');

const submitButton = loginForm.querySelector(
    'button[type="submit"]'
);


// =========================
// MOSTRAR U OCULTAR CONTRASEÑA
// =========================

togglePassword.addEventListener('click', () => {

    if (passwordInput.type === 'password') {

        passwordInput.type = 'text';
        togglePassword.textContent = 'Ocultar';

    } else {

        passwordInput.type = 'password';
        togglePassword.textContent = 'Mostrar';

    }

});


// =========================
// ENVÍO DEL FORMULARIO
// =========================

loginForm.addEventListener('submit', async (event) => {

    event.preventDefault();


    // LIMPIAR MENSAJES ANTERIORES

    loginMessage.textContent = '';
    loginMessage.className = 'form-message';


    // OBTENER CREDENCIALES

    const email = emailInput.value.trim();
    const password = passwordInput.value;


    // DESACTIVAR BOTÓN DURANTE LA PETICIÓN

    submitButton.disabled = true;
    submitButton.textContent = 'Iniciando sesión...';


    try {

        // ENVIAR CREDENCIALES AL BACKEND

        const response = await fetch('/api/auth/login', {

            method: 'POST',

            headers: {
                'Content-Type': 'application/json'
            },

            credentials: 'same-origin',

            body: JSON.stringify({
                email,
                password
            })

        });


        // LEER RESPUESTA DEL SERVIDOR

        const data = await response.json();


        // COMPROBAR RESULTADO

        if (!response.ok) {

            loginMessage.textContent =
                data.message || 'No se ha podido iniciar sesión';

            loginMessage.classList.add('error');

            return;

        }


        // LOGIN CORRECTO

        passwordInput.value = '';

        window.location.replace('/dashboard');


    } catch (error) {

        console.error('Error de autenticación:', error);

        loginMessage.textContent =
            'No se ha podido conectar con el servidor';

        loginMessage.classList.add('error');


    } finally {

        // VOLVER A HABILITAR EL BOTÓN

        submitButton.disabled = false;
        submitButton.textContent = 'Iniciar sesión';

    }

});