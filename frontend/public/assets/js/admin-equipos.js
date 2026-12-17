/* =========================================
   PADEL ROSTER
   15.3.3 - GESTIÓN DE EQUIPOS
   ========================================= */

window.AdminEquipos = (() => {

    'use strict';

    const $ = id => document.getElementById(id);

    const state = {
        equipos: [],
        contadores: {
            registrados: 0,
            activos: 0,
            pendientes: 0
        },
        filtro: 'todos',
        busqueda: '',
        cargando: false,
        creando: false,
        vista: 'listado',
        inicializado: false,

        // Ficha individual del equipo.
        detalle: null,
        detalleId: null,
        detalleRequest: 0,
        cargandoDetalle: false,
        guardando: false,
        eliminando: false,
        deleteTargetId: null,
        abrirJugador: null
    };

    const collator = new Intl.Collator('es', {
        sensitivity: 'base'
    });


    /* =====================================
       FUNCIONES AUXILIARES
       ===================================== */

    function node(tag, className = '', text = '') {

        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        element.textContent = text;

        return element;
    }

    function normalizar(text) {

        return String(text || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();
    }

    function mostrarMensaje(id, text = '', type = '') {

        const element = $(id);

        element.textContent = text;

        element.classList.toggle(
            'is-error',
            type === 'error'
        );

        element.classList.toggle(
            'is-success',
            type === 'success'
        );

        element.hidden = !text;
    }

    function nombreTipo(tipo) {

        const tipos = {
            masculino: 'Masculino',
            femenino: 'Femenino',
            mixto: 'Mixto'
        };

        return tipos[tipo] || tipo;
    }

    function nombreEstado(estado) {

        return estado === 'activo'
            ? 'Activo'
            : 'Pendiente';
    }

    async function solicitarJSON(url, options = {}) {

        const response = await fetch(url, {
            credentials: 'same-origin',
            cache: 'no-store',
            ...options
        });

        if (response.status === 401) {

            window.location.replace('/login.html');

            throw new Error(
                'Debes iniciar sesión.'
            );
        }

        if (response.status === 403) {

            window.location.replace('/dashboard');

            throw new Error(
                'No tienes permisos de administrador.'
            );
        }

        const data = await response.json()
            .catch(() => null);

        if (!response.ok) {

            throw new Error(
                data?.message ||
                'No se ha podido completar la operación.'
            );
        }

        if (!data) {

            throw new Error(
                'La respuesta del servidor no es válida.'
            );
        }

        return {
            status: response.status,
            data
        };
    }


    /* =====================================
       CONTADORES Y FILTROS
       ===================================== */

    function actualizarContadores() {

        $('registeredTeamsCount').textContent =
            state.contadores.registrados;

        $('activeTeamsCount').textContent =
            state.contadores.activos;

        $('pendingTeamsCount').textContent =
            state.contadores.pendientes;

        document.querySelectorAll(
            '#panelEquipos [data-team-filter]'
        ).forEach(button => {

            const activo =
                button.dataset.teamFilter === state.filtro;

            button.classList.toggle(
                'is-active',
                activo
            );

            button.setAttribute(
                'aria-pressed',
                String(activo)
            );
        });
    }

    function obtenerEquiposFiltrados() {

        const busqueda = normalizar(state.busqueda);

        return state.equipos
            .filter(equipo => {

                if (
                    state.filtro === 'activos' &&
                    equipo.estado !== 'activo'
                ) {
                    return false;
                }

                if (
                    state.filtro === 'pendientes' &&
                    equipo.estado !== 'pendiente'
                ) {
                    return false;
                }

                return normalizar(equipo.nombre)
                    .includes(busqueda);
            })
            .sort((a, b) => {

                return collator.compare(
                    a.nombre,
                    b.nombre
                ) || a.id - b.id;
            });
    }

    function limpiarFiltros() {

        state.filtro = 'todos';
        state.busqueda = '';

        $('teamsSearch').value = '';

        renderizarListado();
    }


    /* =====================================
       TARJETAS DE EQUIPOS
       ===================================== */

    function crearIndicadorOcupacion(
        titulo,
        actual,
        maximo
    ) {

        const container = node(
            'div',
            'team-capacity'
        );

        const row = node(
            'div',
            'team-capacity-row'
        );

        const label = node(
            'span',
            '',
            titulo
        );

        const value = node(
            'span',
            'team-capacity-value',
            `${actual}/${maximo}`
        );

        const completo =
            maximo > 0 && actual >= maximo;

        value.classList.toggle(
            'is-full',
            completo
        );

        row.append(label, value);

        const progress = node(
            'div',
            'team-progress'
        );

        progress.classList.toggle(
            'is-full',
            completo
        );

        const porcentaje = maximo > 0
            ? Math.min(
                100,
                Math.max(0, actual / maximo * 100)
            )
            : 0;

        const fill = node(
            'div',
            'team-progress-fill'
        );

        fill.style.width = `${porcentaje}%`;

        progress.setAttribute(
            'aria-hidden',
            'true'
        );

        progress.append(fill);

        container.append(row, progress);

        return container;
    }

    function crearTarjetaEquipo(equipo) {

        const card = node(
            'article',
            'team-card'
        );

        card.dataset.equipoId = equipo.id;

        const header = node(
            'div',
            'team-card-header'
        );

        // En el paso 15.4 se convertirá
        // en un botón de acceso a la ficha.

        const name = node(
            'button',
            'team-card-name',
            equipo.nombre
        );

        name.type = 'button';

        name.addEventListener('click', () => {

            abrirDetalle(equipo.id);
        });

        const status = node(
            'span',
            'team-status',
            nombreEstado(equipo.estado)
        );

        status.classList.add(
            equipo.estado === 'activo'
                ? 'activo'
                : 'pendiente'
        );

        header.append(name, status);

        const info = node(
            'div',
            'team-card-info'
        );

        const type = node(
            'p',
            'team-card-type',
            nombreTipo(equipo.tipo)
        );

        info.append(type);

        if (equipo.horario_local) {

            const schedule = node(
                'p',
                'team-card-schedule',
                `Local: ${equipo.horario_local}`
            );

            info.append(schedule);
        }

        const jugadores = crearIndicadorOcupacion(
            'Jugadores',
            equipo.total_jugadores,
            equipo.max_jugadores
        );

        const capitanes = crearIndicadorOcupacion(
            'Capitanes',
            equipo.total_capitanes,
            equipo.max_capitanes
        );

        card.append(
            header,
            info,
            jugadores,
            capitanes
        );

        return card;
    }


    /* =====================================
       RENDERIZAR LISTADO
       ===================================== */

    function renderizarListado() {

        actualizarContadores();

        const equipos = obtenerEquiposFiltrados();

        const list = $('teamsList');

        list.replaceChildren();

        const fragment =
            document.createDocumentFragment();

        equipos.forEach(equipo => {

            fragment.append(
                crearTarjetaEquipo(equipo)
            );
        });

        list.append(fragment);

        $('teamsResultsCount').textContent =
            `${equipos.length} de ${state.equipos.length} equipos`;

        $('clearTeamsFilters').hidden =
            state.filtro === 'todos' &&
            !state.busqueda;

        $('teamsEmpty').hidden =
            equipos.length > 0;

        if (state.equipos.length === 0) {

            $('teamsEmptyMessage').textContent =
                'Todavía no hay equipos registrados en tu club.';

        } else {

            $('teamsEmptyMessage').textContent =
                'No se han encontrado equipos con los filtros seleccionados.';
        }
    }


    /* =====================================
       CARGAR EQUIPOS DESDE EL BACKEND
       ===================================== */

    async function cargarEquipos() {

        if (state.cargando) {
            return false;
        }

        state.cargando = true;

        $('teamsContent').hidden = true;
        $('retryTeamsButton').hidden = true;
        $('createTeamButton').disabled = true;

        mostrarMensaje(
            'teamsMessage',
            'Cargando equipos...'
        );

        try {

            const { data } = await solicitarJSON(
                '/api/admin/equipos'
            );

            if (
                !Array.isArray(data.equipos) ||
                !data.contadores
            ) {

                throw new Error(
                    'Los datos recibidos no son válidos.'
                );
            }

            state.equipos = data.equipos;

            state.contadores = {
                registrados:
                    data.contadores.registrados,
                activos:
                    data.contadores.activos,
                pendientes:
                    data.contadores.pendientes
            };

            renderizarListado();

            mostrarMensaje('teamsMessage');

            $('teamsContent').hidden = false;

            return true;

        } catch (error) {

            console.error(
                'Error al cargar equipos:',
                error
            );

            mostrarMensaje(
                'teamsMessage',
                error.message ||
                    'No se han podido cargar los equipos.',
                'error'
            );

            $('retryTeamsButton').hidden = false;

            return false;

        } finally {

            state.cargando = false;

            $('createTeamButton').disabled = false;
        }
    }


    /* =====================================
       FORMULARIO DE CREACIÓN
       ===================================== */

    function leerFormulario() {

        const formData = new FormData(
            $('createTeamForm')
        );

        const maxJugadores = String(
            formData.get('max_jugadores') ?? ''
        ).trim();

        const maxCapitanes = String(
            formData.get('max_capitanes') ?? ''
        ).trim();

        return {

            nombre: String(
                formData.get('nombre') || ''
            ).trim(),

            tipo: String(
                formData.get('tipo') || ''
            ),

            horario_local: String(
                formData.get('horario_local') || ''
            ).trim() || null,

            max_jugadores: maxJugadores === ''
                ? null
                : Number(maxJugadores),

            max_capitanes: maxCapitanes === ''
                ? null
                : Number(maxCapitanes)
        };
    }

    function validarFormulario(datos) {

        if (
            !datos.nombre ||
            datos.nombre.length > 100
        ) {

            return 'Introduce un nombre válido para el equipo.';
        }

        if (
            !['masculino', 'femenino', 'mixto']
                .includes(datos.tipo)
        ) {

            return 'Selecciona un tipo de equipo.';
        }

        if (
            datos.horario_local &&
            datos.horario_local.length > 100
        ) {

            return 'El horario no puede superar los 100 caracteres.';
        }

        if (
            !Number.isInteger(datos.max_jugadores) ||
            datos.max_jugadores < 1 ||
            datos.max_jugadores > 2147483647
        ) {

            return 'Introduce un máximo de jugadores válido.';
        }

        if (
            !Number.isInteger(datos.max_capitanes) ||
            datos.max_capitanes < 0 ||
            datos.max_capitanes > datos.max_jugadores
        ) {

            return 'El máximo de capitanes debe estar entre cero y el máximo de jugadores.';
        }

        const duplicado = state.equipos.some(
            equipo => {

                return equipo.nombre
                    .trim()
                    .toLowerCase() ===
                    datos.nombre.toLowerCase();
            }
        );

        if (duplicado) {

            return 'Ya existe un equipo con ese nombre en tu club.';
        }

        return '';
    }

    function actualizarFormulario() {

        if (state.creando) {

            $('submitCreateTeamButton').disabled = true;

            return;
        }

        const datos = leerFormulario();

        const error = validarFormulario(datos);

        $('submitCreateTeamButton').disabled =
            Boolean(error);

        // Mostrar errores de capacidad cuando
        // ambos campos tienen contenido.

        if (
            datos.max_jugadores !== null &&
            datos.max_capitanes !== null &&
            datos.max_capitanes > datos.max_jugadores
        ) {

            mostrarMensaje(
                'teamCreateMessage',
                'El máximo de capitanes no puede superar al máximo de jugadores.',
                'error'
            );

            return;
        }

        const duplicado = datos.nombre &&
            state.equipos.some(equipo => {

                return equipo.nombre
                    .trim()
                    .toLowerCase() ===
                    datos.nombre.toLowerCase();
            });

        if (duplicado) {

            mostrarMensaje(
                'teamCreateMessage',
                'Ya existe un equipo con ese nombre en tu club.',
                'error'
            );

            return;
        }

        mostrarMensaje('teamCreateMessage');
    }

    function hayCambiosSinGuardar() {

        if (state.vista === 'detalle') {

            return detalleModificado();
        }

        if (state.vista !== 'creacion') {

            return false;
        }

        const form = $('createTeamForm');

        const datos = leerFormulario();

        return Boolean(

            datos.nombre ||

            datos.tipo ||

            datos.horario_local ||

            $('teamMaxPlayers').value !== '' ||

            $('teamMaxCaptains').value !==
                form.elements.max_capitanes.defaultValue
        );
    }

    function confirmarSalida() {

        if (operacionEnCurso()) {

            return false;
        }

        if (!hayCambiosSinGuardar()) {

            return true;
        }

        return window.confirm(
            'Tienes cambios sin guardar. ¿Quieres descartarlos?'
        );
    }

    function abrirCreacion() {

        if (state.creando || state.cargando) {
            return;
        }

        $('createTeamForm').reset();

        mostrarMensaje('teamsActionMessage');
        mostrarMensaje('teamCreateMessage');

        state.vista = 'creacion';

        $('teamsListView').hidden = true;
        $('teamCreateView').hidden = false;

        actualizarFormulario();

        $('teamName').focus();
    }

    function cerrarCreacion() {

        if (operacionEnCurso()) {

            return;
        }

        // Compatibilidad con admin.js hasta
        // completar la integración del paso 15.4.4.

        if (state.vista === 'detalle') {

            cerrarDetalle();

            return;
        }

        state.vista = 'listado';

        $('createTeamForm').reset();

        mostrarMensaje('teamCreateMessage');

        $('teamCreateView').hidden = true;

        $('teamDetailView').hidden = true;

        $('teamsListView').hidden = false;

        actualizarFormulario();
    }

    function volverAlListado() {

        if (!confirmarSalida()) {
            return;
        }

        cerrarCreacion();

        $('createTeamButton').focus();
    }


    /* =====================================
       GUARDAR NUEVO EQUIPO
       ===================================== */

    function bloquearFormulario(bloqueado) {

        $('createTeamForm')
            .querySelectorAll('input, button')
            .forEach(element => {

                element.disabled = bloqueado;
            });

        $('backToTeamsButton').disabled =
            bloqueado;
    }

    async function crearEquipo(event) {

        event.preventDefault();

        if (
            state.creando ||
            state.vista !== 'creacion'
        ) {
            return;
        }

        const datos = leerFormulario();

        const error = validarFormulario(datos);

        if (error) {

            mostrarMensaje(
                'teamCreateMessage',
                error,
                'error'
            );

            return;
        }

        const button = $('submitCreateTeamButton');

        let creado = false;
        let mensajeError = '';

        state.creando = true;

        bloquearFormulario(true);

        button.textContent = 'Creando equipo...';

        mostrarMensaje(
            'teamCreateMessage',
            'Guardando el nuevo equipo...'
        );

        try {

            const { status, data } =
                await solicitarJSON(
                    '/api/admin/equipos',
                    {
                        method: 'POST',

                        headers: {
                            'Content-Type':
                                'application/json'
                        },

                        body: JSON.stringify(datos)
                    }
                );

            if (
                status !== 201 ||
                !Number.isInteger(data.equipo?.id)
            ) {

                throw new Error(
                    'No se ha podido confirmar la creación. Consulta el listado antes de volver a intentarlo.'
                );
            }

            creado = true;

        } catch (error) {

            console.error(
                'Error al crear equipo:',
                error
            );

            mensajeError = error.message ||
                'No se ha podido crear el equipo.';

        } finally {

            state.creando = false;

            bloquearFormulario(false);

            button.textContent = 'Crear equipo';

            actualizarFormulario();
        }

        if (creado) {

            cerrarCreacion();

            limpiarFiltros();

            mostrarMensaje(
                'teamsActionMessage',
                'El equipo se ha creado correctamente.',
                'success'
            );

            const actualizado =
                await cargarEquipos();

            if (!actualizado) {

                mostrarMensaje(
                    'teamsActionMessage',
                    'El equipo se ha creado correctamente, pero no se ha podido actualizar el listado.',
                    'success'
                );
            }

        } else {

            mostrarMensaje(
                'teamCreateMessage',
                mensajeError,
                'error'
            );
        }
    }

 /* =====================================
    15.4.3 - FICHA INDIVIDUAL
    ===================================== */

    function operacionEnCurso() {

        return (
            state.creando ||
            state.guardando ||
            state.eliminando
        );
    }


    /* =====================================
    CONSULTAR FICHA
    ===================================== */

    function abrirDetalle(id) {

        if (
            operacionEnCurso() ||
            state.cargando ||
            !Number.isInteger(id) ||
            id <= 0
        ) {
            return;
        }

        state.vista = 'detalle';
        state.detalleId = id;

        $('teamsListView').hidden = true;
        $('teamCreateView').hidden = true;
        $('teamDetailView').hidden = false;

        mostrarMensaje('teamsActionMessage');

        $('backFromTeamDetailButton').focus({
            preventScroll: true
        });

        const main = document.querySelector('.private-main');

        if (main) {
            main.scrollTop = 0;
        }

        cargarDetalle(id);
    }

    async function cargarDetalle(id) {

        const requestId = ++state.detalleRequest;

        state.detalle = null;
        state.cargandoDetalle = true;

        $('teamDetailContent').hidden = true;
        $('retryTeamDetailButton').hidden = true;

        $('saveTeamChangesButton').disabled = true;
        $('deleteTeamButton').disabled = true;

        mostrarMensaje('teamDetailChangesMessage');
        mostrarMensaje('deleteTeamMessage');
        mostrarMensaje('deleteTeamReason');

        mostrarMensaje(
            'teamDetailMessage',
            'Cargando equipo...'
        );

        try {

            const { data } = await solicitarJSON(
                `/api/admin/equipos/${id}`
            );

            if (
                requestId !== state.detalleRequest ||
                state.vista !== 'detalle'
            ) {
                return false;
            }

            if (
                !data.equipo ||
                data.equipo.id !== id ||
                !Array.isArray(data.jugadores) ||
                !Array.isArray(data.competiciones) ||
                !Number.isInteger(data.equipo.total_eventos) ||
                data.equipo.total_eventos < 0 ||
                !Number.isInteger(data.equipo.total_eventos_futuros) ||
                data.equipo.total_eventos_futuros < 0 ||
                data.equipo.total_eventos_futuros > data.equipo.total_eventos ||
                typeof data.permite_eliminacion !== 'boolean'
            ) {

                throw new Error(
                    'Los datos del equipo no son válidos.'
                );
            }

            state.detalle = data;

            renderizarDetalle();

            mostrarMensaje('teamDetailMessage');

            $('teamDetailContent').hidden = false;

            return true;

        } catch (error) {

            if (
                requestId !== state.detalleRequest ||
                state.vista !== 'detalle'
            ) {
                return false;
            }

            console.error(
                'Error al consultar equipo:',
                error
            );

            mostrarMensaje(
                'teamDetailMessage',
                error.message ||
                    'No se ha podido cargar el equipo.',
                'error'
            );

            $('retryTeamDetailButton').hidden = false;

            return false;

        } finally {

            if (requestId === state.detalleRequest) {

                state.cargandoDetalle = false;

                actualizarEdicion();
            }
        }
    }


    /* =====================================
    RENDERIZAR FICHA
    ===================================== */

    function renderizarDetalle() {

        if (!state.detalle) {
            return;
        }

        const { equipo, jugadores, competiciones } =
            state.detalle;

        $('teamDetailName').textContent =
            equipo.nombre;

        const status = $('teamDetailStatus');

        status.textContent =
            nombreEstado(equipo.estado);

        status.classList.toggle(
            'activo',
            equipo.estado === 'activo'
        );

        status.classList.toggle(
            'pendiente',
            equipo.estado !== 'activo'
        );

        // Datos editables.

        $('editTeamName').value =
            equipo.nombre;

        $('editTeamSchedule').value =
            equipo.horario_local || '';

        $('editTeamMaxPlayers').value =
            equipo.max_jugadores;

        $('editTeamMaxCaptains').value =
            equipo.max_capitanes;

        $('editTeamMaxPlayers').min =
            Math.max(1, equipo.total_jugadores);

        $('editTeamMaxCaptains').min =
            equipo.total_capitanes;

        $('editTeamMaxCaptains').max =
            equipo.max_jugadores;

        // Restricciones de género.

        const tieneMasculinos = jugadores.some(
            jugador => jugador.genero === 'masculino'
        );

        const tieneFemeninos = jugadores.some(
            jugador => jugador.genero === 'femenino'
        );

        $('editTeamForm')
            .querySelectorAll('input[name="tipo"]')
            .forEach(input => {

                input.checked =
                    input.value === equipo.tipo;

                const incompatible =

                    (
                        input.value === 'masculino' &&
                        tieneFemeninos
                    ) ||

                    (
                        input.value === 'femenino' &&
                        tieneMasculinos
                    );

                input.disabled =
                    incompatible ||
                    operacionEnCurso();

                input.closest('.team-type-option')
                    .classList.toggle(
                        'is-unavailable',
                        incompatible
                    );
            });

        const typeMessage = $('editTeamTypeMessage');

        typeMessage.textContent =
            tieneMasculinos || tieneFemeninos
                ? 'Solo puedes seleccionar tipos compatibles con los jugadores asignados.'
                : '';

        typeMessage.hidden =
            !typeMessage.textContent;

        // Información de ocupación.

        $('editTeamPlayersHelp').textContent =
            `Actualmente hay ${equipo.total_jugadores} jugadores asignados.`;

        $('editTeamCaptainsHelp').textContent =
            `Actualmente hay ${equipo.total_capitanes} capitanes asignados.`;

        renderizarOcupacion();

        renderizarJugadores(jugadores);

        renderizarCompeticiones(competiciones);

        actualizarEdicion();
    }


    /* =====================================
    OCUPACIÓN DEL EQUIPO
    ===================================== */

    function renderizarOcupacion() {

        if (!state.detalle) {
            return;
        }

        const equipo = state.detalle.equipo;

        const datos = leerEdicion();

        const maxJugadores =

            Number.isInteger(datos.max_jugadores) &&
            datos.max_jugadores >=
                Math.max(1, equipo.total_jugadores) &&
            datos.max_jugadores <= 2147483647

                ? datos.max_jugadores
                : equipo.max_jugadores;

        const maxCapitanes =

            Number.isInteger(datos.max_capitanes) &&
            datos.max_capitanes >=
                equipo.total_capitanes &&
            datos.max_capitanes <= maxJugadores

                ? datos.max_capitanes
                : equipo.max_capitanes;

        $('teamDetailOccupancy').replaceChildren(

            crearIndicadorOcupacion(
                'Jugadores',
                equipo.total_jugadores,
                maxJugadores
            ),

            crearIndicadorOcupacion(
                'Capitanes',
                equipo.total_capitanes,
                maxCapitanes
            )
        );
    }


    /* =====================================
    JUGADORES DEL EQUIPO
    ===================================== */

    function renderizarJugadores(jugadores) {

        const list = $('teamDetailPlayers');

        list.replaceChildren();

        const ordenados = [...jugadores].sort(
            (a, b) => {

                return collator.compare(
                    a.nombre,
                    b.nombre
                ) || a.id - b.id;
            }
        );

        for (const jugador of ordenados) {

            const row = node(
                'div',
                'team-player-row'
            );

            const info = node(
                'div',
                'team-player-info'
            );

            const name = node(
                'button',
                'team-player-name',
                jugador.nombre
            );

            name.type = 'button';
            name.dataset.jugadorId =
                jugador.id;

            name.disabled =
                operacionEnCurso() ||
                typeof state.abrirJugador !== 'function';

            name.addEventListener('click', () => {

                if (
                    operacionEnCurso() ||
                    typeof state.abrirJugador !== 'function'
                ) {
                    return;
                }

                state.abrirJugador(
                    jugador.id,
                    state.detalleId
                );
            });
            const gender = node(
                'span',
                'team-player-gender',
                nombreTipo(jugador.genero)
            );

            info.append(name, gender);

            row.append(info);

            if (jugador.es_capitan) {

                const captain = node(
                    'span',
                    'team-player-captain',
                    '♛ Capitán'
                );

                row.append(captain);
            }

            list.append(row);
        }

        $('teamDetailPlayersEmpty').hidden =
            jugadores.length > 0;
    }


    /* =====================================
    COMPETICIONES DEL EQUIPO
    ===================================== */

    function renderizarCompeticiones(competiciones) {

        const list = $('teamDetailCompetitions');

        list.replaceChildren();

        for (const competicion of competiciones) {

            const row = node(
                'div',
                'team-competition-row'
            );

            const name = node(
                'strong',
                'team-competition-name',
                competicion.nombre
            );

            row.append(name);

            list.append(row);
        }

        $('teamDetailCompetitionsEmpty').hidden =
            competiciones.length > 0;
    }


    /* =====================================
    LEER DATOS EDITADOS
    ===================================== */

    function leerEdicion() {

        const form = $('editTeamForm');

        const tipo = form.querySelector(
            'input[name="tipo"]:checked'
        );

        const maxJugadores =
            $('editTeamMaxPlayers').value.trim();

        const maxCapitanes =
            $('editTeamMaxCaptains').value.trim();

        return {

            nombre:
                $('editTeamName').value.trim(),

            tipo:
                tipo?.value || '',

            horario_local:
                $('editTeamSchedule').value.trim()
                || null,

            max_jugadores:
                maxJugadores === ''
                    ? null
                    : Number(maxJugadores),

            max_capitanes:
                maxCapitanes === ''
                    ? null
                    : Number(maxCapitanes)
        };
    }


    /* =====================================
    DETECTAR CAMBIOS
    ===================================== */

    function detalleModificado() {

        if (
            state.vista !== 'detalle' ||
            !state.detalle
        ) {
            return false;
        }

        const original = state.detalle.equipo;

        const actual = leerEdicion();

        return (

            actual.nombre !== original.nombre ||

            actual.tipo !== original.tipo ||

            actual.horario_local !==
                (original.horario_local || null) ||

            actual.max_jugadores !==
                original.max_jugadores ||

            actual.max_capitanes !==
                original.max_capitanes
        );
    }


    /* =====================================
    VALIDAR EDICIÓN
    ===================================== */

    function validarEdicion(datos) {

        if (!state.detalle) {

            return 'No se ha cargado el equipo.';
        }

        const { equipo, jugadores } =
            state.detalle;

        if (
            !datos.nombre ||
            datos.nombre.length > 100
        ) {

            return 'Introduce un nombre válido para el equipo.';
        }

        const duplicado = state.equipos.some(
            otro => {

                return (

                    otro.id !== equipo.id &&

                    otro.nombre.trim().toLowerCase() ===
                        datos.nombre.toLowerCase()
                );
            }
        );

        if (duplicado) {

            return 'Ya existe un equipo con ese nombre en tu club.';
        }

        if (
            !['masculino', 'femenino', 'mixto']
                .includes(datos.tipo)
        ) {

            return 'Selecciona un tipo de equipo.';
        }

        if (

            datos.tipo !== 'mixto' &&

            jugadores.some(
                jugador =>
                    jugador.genero !== datos.tipo
            )

        ) {

            return 'El tipo seleccionado no es compatible con los jugadores asignados.';
        }

        if (
            datos.horario_local &&
            datos.horario_local.length > 100
        ) {

            return 'El horario no puede superar los 100 caracteres.';
        }

        if (
            !Number.isInteger(datos.max_jugadores) ||
            datos.max_jugadores < 1 ||
            datos.max_jugadores > 2147483647
        ) {

            return 'Introduce un máximo de jugadores válido.';
        }

        if (
            datos.max_jugadores <
            equipo.total_jugadores
        ) {

            return `No puedes establecer menos de ${equipo.total_jugadores} jugadores.`;
        }

        if (
            !Number.isInteger(datos.max_capitanes) ||
            datos.max_capitanes < 0 ||
            datos.max_capitanes >
                datos.max_jugadores
        ) {

            return 'El máximo de capitanes debe estar entre cero y el máximo de jugadores.';
        }

        if (
            datos.max_capitanes <
            equipo.total_capitanes
        ) {

            return `No puedes establecer menos de ${equipo.total_capitanes} capitanes.`;
        }

        return '';
    }


    /* =====================================
    DISPONIBILIDAD DE ELIMINACIÓN
    ===================================== */

    function motivoNoEliminar() {

        if (!state.detalle) {

            return 'No se ha cargado el equipo.';
        }

        if (operacionEnCurso()) {

            return 'Hay una operación en curso.';
        }

        if (detalleModificado()) {

            return 'Guarda o descarta los cambios antes de eliminar el equipo.';
        }

        // Comprobar jugadores asignados.

        if (
            state.detalle.equipo.total_jugadores > 0
        ) {

            return 'Debes desasignar todos los jugadores antes de eliminar el equipo.';
        }

        // Comprobar competiciones asociadas.

        if (
            state.detalle.competiciones.length > 0
        ) {

            return 'No se puede eliminar un equipo con competiciones asociadas.';
        }

        // Comprobar eventos futuros asociados.

        if (
            state.detalle.equipo.total_eventos_futuros > 0
        ) {

            return 'No se puede eliminar un equipo con eventos futuros asociados.';
        }

        // Respetar las restricciones del backend.

        if (
            state.detalle.permite_eliminacion !== true
        ) {

            return state.detalle.motivo_no_eliminacion ||
                'Este equipo no se puede eliminar.';
        }

        return '';
    }

    function actualizarEliminacion() {

        const motivo = motivoNoEliminar();

        $('deleteTeamButton').disabled =
            Boolean(motivo);

        mostrarMensaje(
            'deleteTeamReason',
            motivo
        );
    }


    /* =====================================
    ACTUALIZAR ESTADO DE EDICIÓN
    ===================================== */

    function actualizarEdicion() {

        const button = $('saveTeamChangesButton');

        if (!state.detalle) {

            button.disabled = true;

            $('deleteTeamButton').disabled = true;

            return;
        }

        const datos = leerEdicion();

        const modificado = detalleModificado();

        const error = validarEdicion(datos);

        button.disabled =

            !modificado ||

            Boolean(error) ||

            operacionEnCurso() ||

            state.cargandoDetalle;

        if (state.guardando) {

            mostrarMensaje(
                'teamDetailChangesMessage',
                'Guardando cambios...'
            );

        } else if (error && modificado) {

            mostrarMensaje(
                'teamDetailChangesMessage',
                error,
                'error'
            );

        } else if (modificado) {

            mostrarMensaje(
                'teamDetailChangesMessage',
                'Tienes cambios pendientes de guardar.'
            );

        } else {

            mostrarMensaje(
                'teamDetailChangesMessage'
            );
        }

        $('teamDetailChangesMessage')
            .classList.toggle(
                'is-warning',
                modificado &&
                !error &&
                !operacionEnCurso()
            );

        if (
            Number.isInteger(datos.max_jugadores) &&
            datos.max_jugadores >= 1
        ) {

            $('editTeamMaxCaptains').max =
                datos.max_jugadores;
        }

        renderizarOcupacion();

        actualizarEliminacion();
    }


    /* =====================================
    BLOQUEAR FICHA DURANTE OPERACIONES
    ===================================== */

    function bloquearDetalle(bloqueado) {

        $('editTeamForm')
            .querySelectorAll('input')
            .forEach(input => {

                const incompatible =
                    input.closest('.team-type-option')
                        ?.classList.contains(
                            'is-unavailable'
                        );

                input.disabled =
                    bloqueado || Boolean(incompatible);
            });

        $('backFromTeamDetailButton').disabled =
            bloqueado;

        $('retryTeamDetailButton').disabled =
            bloqueado;

        $('saveTeamChangesButton').disabled =
            bloqueado;

        $('deleteTeamButton').disabled =
            bloqueado;

        $('teamDetailPlayers')
            .querySelectorAll('button')
            .forEach(button => {

                button.disabled =
                bloqueado ||
                typeof state.abrirJugador !== 'function';
            });
    }


    /* =====================================
    GUARDAR CAMBIOS
    ===================================== */

    async function guardarEquipo(event) {

        event.preventDefault();

        if (
            operacionEnCurso() ||
            !state.detalle ||
            !detalleModificado()
        ) {
            return;
        }

        const datos = leerEdicion();

        const error = validarEdicion(datos);

        if (error) {

            mostrarMensaje(
                'teamDetailChangesMessage',
                error,
                'error'
            );

            return;
        }

        const id = state.detalleId;

        const button = $('saveTeamChangesButton');

        let guardado = false;
        let detalleActualizado = false;
        let listadoActualizado = false;
        let mensajeError = '';

        state.guardando = true;

        bloquearDetalle(true);

        button.textContent = 'Guardando...';

        actualizarEdicion();

        try {

            const { status, data } =
                await solicitarJSON(
                    `/api/admin/equipos/${id}`,
                    {
                        method: 'PUT',

                        headers: {
                            'Content-Type':
                                'application/json'
                        },

                        body: JSON.stringify(datos)
                    }
                );

            if (
                status !== 200 ||
                data.equipo?.id !== id
            ) {

                throw new Error(
                    'No se ha podido confirmar el guardado. Consulta nuevamente el equipo.'
                );
            }

            guardado = true;

            detalleActualizado =
                await cargarDetalle(id);

            listadoActualizado =
                await cargarEquipos();

        } catch (error) {

            console.error(
                'Error al guardar equipo:',
                error
            );

            mensajeError = error.message ||
                'No se han podido guardar los cambios.';

        } finally {

            state.guardando = false;

            bloquearDetalle(false);

            button.textContent = 'Guardar cambios';

            actualizarEdicion();
        }

        if (guardado) {

            if (detalleActualizado) {

                mostrarMensaje(
                    'teamDetailChangesMessage',

                    listadoActualizado
                        ? 'Los cambios se han guardado correctamente.'
                        : 'Cambios guardados. No se ha podido actualizar el listado.',

                    'success'
                );

            } else {

                mostrarMensaje(
                    'teamDetailMessage',
                    'Los cambios se han guardado, pero no se ha podido actualizar la ficha. Pulsa Reintentar.'
                );
            }

        } else {

            mostrarMensaje(
                'teamDetailChangesMessage',
                mensajeError,
                'error'
            );
        }
    }


    /* =====================================
    VENTANA DE ELIMINACIÓN
    ===================================== */

    function abrirDialogoEliminarEquipo() {

        if (motivoNoEliminar()) {

            actualizarEliminacion();

            return;
        }

        state.deleteTargetId =
            state.detalleId;

        $('deleteTeamDialogName').textContent =
            state.detalle.equipo.nombre;

        $('confirmDeleteTeamButton').disabled =
            false;

        $('cancelDeleteTeamButton').disabled =
            false;

        mostrarMensaje('deleteTeamDialogMessage');

        $('deleteTeamDialog').showModal();
    }

    function cerrarDialogoEliminarEquipo() {

        if (state.eliminando) {
            return;
        }

        const dialog = $('deleteTeamDialog');

        if (dialog.open) {

            dialog.close();
        }

        state.deleteTargetId = null;

        $('confirmDeleteTeamButton').disabled =
            true;

        mostrarMensaje('deleteTeamDialogMessage');
    }


    /* =====================================
    ELIMINAR EQUIPO
    ===================================== */

    async function eliminarEquipo() {

        if (
            operacionEnCurso() ||
            motivoNoEliminar() ||
            state.deleteTargetId !== state.detalleId ||
            !$('deleteTeamDialog').open
        ) {
            return;
        }

        const id = state.detalleId;

        const button = $('confirmDeleteTeamButton');

        let eliminado = false;
        let mensajeError = '';

        state.eliminando = true;

        bloquearDetalle(true);

        button.disabled = true;

        $('cancelDeleteTeamButton').disabled =
            true;

        button.textContent = 'Eliminando...';

        mostrarMensaje(
            'deleteTeamDialogMessage',
            'Eliminando equipo...'
        );

        try {

            const { status, data } =
                await solicitarJSON(
                    `/api/admin/equipos/${id}`,
                    {
                        method: 'DELETE'
                    }
                );

            if (
                status !== 200 ||
                data.equipo_id !== id
            ) {

                throw new Error(
                    'No se ha podido confirmar la eliminación. Consulta el listado antes de volver a intentarlo.'
                );
            }

            eliminado = true;

        } catch (error) {

            console.error(
                'Error al eliminar equipo:',
                error
            );

            mensajeError = error.message ||
                'No se ha podido eliminar el equipo.';

        } finally {

            state.eliminando = false;

            button.textContent = 'Eliminar';

            $('cancelDeleteTeamButton').disabled =
                false;

            bloquearDetalle(false);

            actualizarEdicion();
        }

        if (eliminado) {

            cerrarDialogoEliminarEquipo();

            cerrarDetalle();

            mostrarMensaje(
                'teamsActionMessage',
                'El equipo se ha eliminado correctamente.',
                'success'
            );

            const actualizado =
                await cargarEquipos();

            if (!actualizado) {

                mostrarMensaje(
                    'teamsActionMessage',
                    'El equipo se ha eliminado correctamente, pero no se ha podido actualizar el listado.',
                    'success'
                );
            }

        } else {

            button.disabled =
                Boolean(motivoNoEliminar());

            mostrarMensaje(
                'deleteTeamDialogMessage',
                mensajeError,
                'error'
            );
        }
    }


    /* =====================================
    CERRAR FICHA
    ===================================== */

    function cerrarDetalle() {

        if (operacionEnCurso()) {
            return;
        }

        cerrarDialogoEliminarEquipo();

        // Invalidar posibles consultas pendientes.

        state.detalleRequest++;

        state.detalle = null;
        state.detalleId = null;
        state.cargandoDetalle = false;

        state.vista = 'listado';

        $('editTeamForm').reset();

        $('teamDetailView').hidden = true;
        $('teamDetailContent').hidden = true;

        $('teamsListView').hidden = false;

        $('teamDetailPlayers').replaceChildren();

        $('teamDetailOccupancy').replaceChildren();

        $('teamDetailCompetitions').replaceChildren();

        $('saveTeamChangesButton').disabled = true;
        $('deleteTeamButton').disabled = true;

        mostrarMensaje('teamDetailMessage');
        mostrarMensaje('teamDetailChangesMessage');
        mostrarMensaje('deleteTeamMessage');
        mostrarMensaje('deleteTeamReason');
    }

    function volverDesdeDetalle() {

        if (!confirmarSalida()) {
            return;
        }

        cerrarDetalle();

        $('createTeamButton').focus();
    }


    /* =====================================
    EVENTOS DE LA FICHA
    ===================================== */

    function inicializarDetalle() {

        $('backFromTeamDetailButton')
            .addEventListener(
                'click',
                volverDesdeDetalle
            );

        $('retryTeamDetailButton')
            .addEventListener('click', () => {

                if (
                    state.detalleId !== null &&
                    !operacionEnCurso()
                ) {

                    cargarDetalle(state.detalleId);
                }
            });

        $('editTeamForm')
            .addEventListener(
                'input',
                actualizarEdicion
            );

        $('editTeamForm')
            .addEventListener(
                'change',
                actualizarEdicion
            );

        $('editTeamForm')
            .addEventListener(
                'submit',
                guardarEquipo
            );

        $('deleteTeamButton')
            .addEventListener(
                'click',
                abrirDialogoEliminarEquipo
            );

        $('cancelDeleteTeamButton')
            .addEventListener(
                'click',
                cerrarDialogoEliminarEquipo
            );

        $('confirmDeleteTeamButton')
            .addEventListener(
                'click',
                eliminarEquipo
            );

        $('deleteTeamDialog')
            .addEventListener('cancel', event => {

                event.preventDefault();

                cerrarDialogoEliminarEquipo();
            });

        $('deleteTeamDialog')
            .addEventListener('close', () => {

                if (!state.eliminando) {

                    state.deleteTargetId = null;

                    $('confirmDeleteTeamButton')
                        .disabled = true;
                }
            });
    }

    /* =====================================
       EVENTOS
       ===================================== */

    function inicializar(opciones = {}) {

        if (state.inicializado) {
            return;
        }
        state.abrirJugador =
            typeof opciones.abrirJugador === 'function'
                ? opciones.abrirJugador
                : null;

        $('createTeamButton').addEventListener(
            'click',
            abrirCreacion
        );

        $('backToTeamsButton').addEventListener(
            'click',
            volverAlListado
        );

        $('retryTeamsButton').addEventListener(
            'click',
            cargarEquipos
        );

        $('clearTeamsFilters').addEventListener(
            'click',
            limpiarFiltros
        );

        $('teamsSearch').addEventListener(
            'input',
            event => {

                state.busqueda = event.target.value;

                renderizarListado();
            }
        );

        document.querySelectorAll(
            '#panelEquipos [data-team-filter]'
        ).forEach(button => {

            button.addEventListener(
                'click',
                () => {

                    state.filtro =
                        button.dataset.teamFilter;

                    renderizarListado();
                }
            );
        });

        $('createTeamForm').addEventListener(
            'input',
            actualizarFormulario
        );

        $('createTeamForm').addEventListener(
            'change',
            actualizarFormulario
        );

        $('createTeamForm').addEventListener(
            'submit',
            crearEquipo
        );
        inicializarDetalle();
        state.inicializado = true;
    }


    /* =====================================
       INTERFAZ PÚBLICA DEL MÓDULO
       ===================================== */

    return {

        inicializar,

        cargarEquipos,

        confirmarSalida,

        cerrarCreacion,

        hayCambiosSinGuardar,

        abrirDetalle,

        cerrarDetalle,

        estaGuardando() {

            return operacionEnCurso();
        }
    };

})();