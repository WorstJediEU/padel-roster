// ========================================
// CREAR CABECERA
// ========================================

function crearCabecera(usuario, paginaActiva) {
    const header = document.getElementById('privateHeader');

    if (!header || !usuario) {
        return;
    }

    const clubNombre = usuario.club_nombre ?? usuario.club?.nombre ?? '';
    const logoUrl = usuario.logo_url ?? usuario.club?.logo_url ?? null;
    const nombreVisible = usuario.apodo || usuario.nombre || '';

    header.innerHTML = `
        <div class="private-header-inner">

            <div class="header-club">

                <div class="club-logo" id="headerClubLogo">
                    PR
                </div>

                <div class="header-user">

                    <div class="header-club-name"
                         id="headerClubName">
                    </div>

                    <div class="header-greeting"
                         id="headerGreeting">
                    </div>

                </div>

            </div>

            <button
                type="button"
                class="logout-button"
                id="logoutButton"
            >
                Salir
            </button>

        </div>
    `;

    const clubName = document.getElementById('headerClubName');
    const greeting = document.getElementById('headerGreeting');
    const headerClubLogo = document.getElementById('headerClubLogo');

    if (clubName) {
        clubName.textContent = clubNombre;
    }

    if (paginaActiva === 'admin') {

        greeting.textContent = 'Administración ⚙';

    } else {

        greeting.textContent =
            `Hola, ${usuario.apodo || usuario.nombre} 👋`;

    }

    if (headerClubLogo) {
        mostrarLogoClub(headerClubLogo, clubNombre, logoUrl);
    }
}

// ========================================
// CREAR NAVEGACIÓN INFERIOR
// ========================================

function crearNavegacion(usuario, paginaActiva) {
    const nav = document.getElementById('bottomNav');

    if (!nav || !usuario) {
        return;
    }

    const paginas = [
        {
            id: 'inicio',
            nombre: 'Inicio',
            url: '/dashboard',
            icono: `
                <svg viewBox="0 0 24 24"
                     fill="none"
                     stroke="currentColor"
                     stroke-width="2"
                     stroke-linecap="round"
                     stroke-linejoin="round"
                     aria-hidden="true">

                    <path d="M3 10L12 3L21 10V21H3Z"/>
                    <path d="M9 21V12H15V21"/>

                </svg>
            `
        },
        {
            id: 'calendario',
            nombre: 'Calendario',
            url: '/calendario',
            icono: `
                <svg viewBox="0 0 24 24"
                     fill="none"
                     stroke="currentColor"
                     stroke-width="2"
                     stroke-linecap="round"
                     stroke-linejoin="round"
                     aria-hidden="true">

                    <rect x="3" y="5"
                          width="18" height="16"
                          rx="2"/>

                    <path d="M16 3V7"/>
                    <path d="M8 3V7"/>
                    <path d="M3 10H21"/>

                </svg>
            `
        },
        {
            id: 'ranking',
            nombre: 'Ranking',
            url: '/ranking',
            icono: `
                <svg viewBox="0 0 24 24"
                     fill="none"
                     stroke="currentColor"
                     stroke-width="2"
                     stroke-linecap="round"
                     stroke-linejoin="round"
                     aria-hidden="true">

                    <path d="M8 21H16"/>
                    <path d="M12 17V21"/>
                    <path d="M7 3H17V9
                             A5 5 0 0 1 7 9Z"/>
                    <path d="M7 5H3V7
                             A4 4 0 0 0 7 11"/>
                    <path d="M17 5H21V7
                             A4 4 0 0 1 17 11"/>

                </svg>
            `
        }
    ];

    if (usuario.rol === 'admin') {
        paginas.push({
            id: 'admin',
            nombre: 'Admin',
            url: '/admin',
            icono: `
                <svg viewBox="0 0 24 24"
                     fill="none"
                     stroke="currentColor"
                     stroke-width="2"
                     stroke-linecap="round"
                     stroke-linejoin="round"
                     aria-hidden="true">

                    <circle cx="12" cy="12" r="3"/>

                    <path d="M12 2V5"/>
                    <path d="M12 19V22"/>
                    <path d="M2 12H5"/>
                    <path d="M19 12H22"/>
                    <path d="M5 5L7 7"/>
                    <path d="M17 17L19 19"/>
                    <path d="M5 19L7 17"/>
                    <path d="M17 7L19 5"/>

                    <circle cx="12" cy="12" r="7"/>

                </svg>
            `
        });
    }

    nav.innerHTML = `
        <div class="bottom-nav-inner">

            ${paginas.map(pagina => {
                const esActiva = pagina.id === paginaActiva;

                return `
                    <a
                        href="${pagina.url}"
                        class="nav-item ${esActiva ? 'active' : ''}"
                        ${esActiva ? 'aria-current="page"' : ''}
                    >

                        <span class="nav-icon">
                            ${pagina.icono}
                        </span>

                        <span class="nav-label">
                            ${pagina.nombre}
                        </span>

                    </a>
                `;
            }).join('')}

        </div>
    `;
}

// ========================================
// CERRAR SESIÓN
// ========================================

async function cerrarSesion() {
    const logoutButton = document.getElementById('logoutButton');

    if (logoutButton) {
        logoutButton.disabled = true;
    }

    try {
        const response = await fetch('/api/auth/logout', {
            method: 'POST',
            credentials: 'same-origin',
            cache: 'no-store'
        });

        if (!response.ok) {
            throw new Error('No se ha podido cerrar la sesión');
        }

        window.location.replace('/login.html');
    } catch (error) {
        console.error('Error al cerrar sesión:', error);

        alert(
            'No se ha podido cerrar la sesión. ' +
            'Inténtalo de nuevo.'
        );

        if (logoutButton) {
            logoutButton.disabled = false;
        }
    }
}

// ========================================
// INICIALIZAR LAYOUT PRIVADO
// ========================================

function inicializarLayout(usuario, paginaActiva) {
    if (!usuario) {
        return;
    }

    aplicarIdentidadCorporativa(usuario);

    crearCabecera(usuario, paginaActiva);
    crearNavegacion(usuario, paginaActiva);

    const logoutButton = document.getElementById('logoutButton');

    if (logoutButton) {
        logoutButton.addEventListener('click', cerrarSesion);
    }
}