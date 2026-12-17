// ========================================
// DASHBOARD
// ========================================

(() => {

    'use strict';


    // ========================================
    // CONFIGURACIÓN
    // ========================================

    const ZONA_HORARIA = 'Europe/Madrid';


    const FORMATO_FECHA_CORTA = new Intl.DateTimeFormat(
        'es-ES',
        {

            day: 'numeric',
            month: 'short',
            timeZone: ZONA_HORARIA

        }
    );


    const FORMATO_HORA = new Intl.DateTimeFormat(
        'es-ES',
        {

            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
            timeZone: ZONA_HORARIA

        }
    );

    const API = {

        usuario: '/api/auth/me',
        eventos: '/api/eventos/dashboard'

    };

    // ========================================
    // CONFIGURACIÓN DE EVENTOS
    // ========================================

    const TIPOS_EVENTO = [

        'entrenamiento',
        'partido',
        'social'

    ];

    const ESTADOS_EVENTO_DASHBOARD = [

        'pendiente',
        'completo'

    ];

    const ZONA_HORARIA_DASHBOARD = 'Europe/Madrid';

    // ========================================
    // ESTADO DEL DASHBOARD
    // ========================================

    const estado = {

        usuario: null,

        accionesPendientes: [],
        gestionEventos: [],
        proximosEventos: [],
        
        accionesIgnoradas: new Set(),
        cargando: false,
        cargandoEventos: false,
        redirigiendo: false

    };


    // ========================================
    // ELEMENTOS DEL DOM
    // ========================================

    const elementos = {

        mensaje: document.getElementById(
            'dashboardMessage'
        ),

        contenido: document.getElementById(
            'dashboardContent'
        ),

        estadoJugador: document.getElementById(
            'playerStatus'
        ),

        descripcionEstado: document.getElementById(
            'statusDescription'
        ),

        equiposMensaje: document.getElementById(
            'teamsMessage'
        ),

        equiposLista: document.getElementById(
            'dashboardTeamsList'
        ),

        accionesContador: document.getElementById(
            'dashboardActionsCount'
        ),

        accionesMensaje: document.getElementById(
            'dashboardActionsMessage'
        ),

        accionesLista: document.getElementById(
            'dashboardActionsList'
        ),

        gestion: document.getElementById(
            'dashboardManagement'
        ),

        gestionMensaje: document.getElementById(
            'dashboardManagementMessage'
        ),

        gestionLista: document.getElementById(
            'dashboardManagementList'
        ),

        proximosMensaje: document.getElementById(
            'dashboardUpcomingMessage'
        ),

        proximosLista: document.getElementById(
            'dashboardUpcomingList'
        ),

        eventosError: document.getElementById(
            'dashboardEventsError'
        ),

        eventosErrorTexto: document.getElementById(
            'dashboardEventsErrorText'
        ),

        eventosReintentar: document.getElementById(
            'dashboardEventsRetry'
        ),

        anuncio: document.getElementById(
            'dashboardAnnouncement'
        )

    };


    // ========================================
    // COMPROBAR ELEMENTOS DEL DOM
    // ========================================

    function comprobarElementos() {

        for (const [nombre, elemento] of
            Object.entries(elementos)) {

            if (!elemento) {

                throw new Error(
                    `Elemento del dashboard no encontrado: ${nombre}`
                );

            }

        }

    }


    // ========================================
    // FUNCIONES DE VALIDACIÓN
    // ========================================

    function idValido(valor) {

        return Number.isInteger(valor)
            && valor > 0
            && valor <= 2147483647;

    }


    function textoValido(valor) {

        return typeof valor === 'string'
            && valor.trim().length > 0;

    }

    // ========================================
    // VALIDAR DATOS DE UN EVENTO
    // ========================================

    function validarEvento(evento) {

        if (
            !evento
            || !idValido(evento.id)
            || evento.club_id !== estado.usuario.club_id
            || ![
                'entrenamiento',
                'partido',
                'social'
            ].includes(evento.tipo)
            || !textoValido(evento.titulo_mostrado)
            || !textoValido(evento.ubicacion)
            || !textoValido(evento.fecha_hora)
            || !Number.isFinite(
                Date.parse(evento.fecha_hora)
            )
            || ![
                'pendiente',
                'completo'
            ].includes(evento.estado)
            || !idValido(evento.max_participantes)
            || !Number.isInteger(evento.total_inscritos)
            || evento.total_inscritos < 0
            || evento.total_inscritos >
                evento.max_participantes
            || !Number.isInteger(evento.plazas_disponibles)
            || evento.plazas_disponibles !==
                evento.max_participantes -
                evento.total_inscritos
            || typeof evento.inscrito !== 'boolean'
            || typeof evento.pertenece_equipo !== 'boolean'
            || typeof evento.puede_inscribirse !== 'boolean'
            || typeof evento.puede_compartir !== 'boolean'
            || !Array.isArray(evento.equipos)
            || evento.equipos.length === 0
        ) {

            throw new Error(
                'Los datos del evento no son válidos.'
            );

        }


        // COMPROBAR ESTADO Y OCUPACIÓN

        const estadoEsperado =
            evento.plazas_disponibles === 0
                ? 'completo'
                : 'pendiente';


        if (evento.estado !== estadoEsperado) {

            throw new Error(
                'El estado del evento no es coherente.'
            );

        }


        // VALIDAR EQUIPOS ASOCIADOS

        const equiposIncluidos = new Set();


        for (const equipo of evento.equipos) {

            if (
                !equipo
                || !idValido(equipo.id)
                || !textoValido(equipo.nombre)
                || equiposIncluidos.has(equipo.id)
            ) {

                throw new Error(
                    'Los equipos del evento no son válidos.'
                );

            }


            equiposIncluidos.add(equipo.id);

        }


        return evento;

    }


    // ========================================
    // VALIDAR LISTADO DE EVENTOS
    // ========================================

    function validarListadoEventos(eventos) {

        if (!Array.isArray(eventos)) {

            throw new Error(
                'El listado de eventos no es válido.'
            );

        }


        const eventosIncluidos = new Set();


        for (const evento of eventos) {

            validarEvento(evento);


            if (eventosIncluidos.has(evento.id)) {

                throw new Error(
                    'El listado contiene eventos duplicados.'
                );

            }


            eventosIncluidos.add(evento.id);

        }


        // GARANTIZAR ORDEN CRONOLÓGICO

        return [...eventos].sort((a, b) => {

            const diferencia =
                Date.parse(a.fecha_hora) -
                Date.parse(b.fecha_hora);


            return diferencia || a.id - b.id;

        });

    }


    // ========================================
    // VALIDAR RESPUESTA DEL DASHBOARD
    // ========================================

    function validarRespuestaEventos(data) {

        if (!data || typeof data !== 'object') {

            throw new Error(
                'La respuesta de eventos no es válida.'
            );

        }


        const accionesPendientes =
            validarListadoEventos(
                data.acciones_pendientes
            );


        const gestionEventos =
            validarListadoEventos(
                data.gestion_eventos
            );


        const proximosEventos =
            validarListadoEventos(
                data.proximos_eventos
            );


        // VALIDAR ACCIONES PENDIENTES

        for (const evento of accionesPendientes) {

            if (
                !evento.puede_inscribirse
                || !evento.pertenece_equipo
                || evento.inscrito
                || evento.estado !== 'pendiente'
                || evento.plazas_disponibles <= 0
            ) {

                throw new Error(
                    'Se ha recibido una acción pendiente no válida.'
                );

            }

        }


        // VALIDAR VISIBILIDAD DE GESTIÓN

        const usuario = estado.usuario;


        if (usuario.rol !== 'admin') {

            const equiposCapitania = new Set(

                usuario.equipos

                    .filter(equipo => equipo.es_capitan)

                    .map(equipo => equipo.id)

            );


            for (const evento of gestionEventos) {

                const visible = evento.equipos.some(

                    equipo =>
                        equiposCapitania.has(equipo.id)

                );


                if (!visible) {

                    throw new Error(
                        'Se ha recibido un evento de gestión no autorizado.'
                    );

                }

            }

        }


        // VALIDAR PRÓXIMOS EVENTOS

        const tiposIncluidos = new Set();


        for (const evento of proximosEventos) {

            if (
                !evento.inscrito
                || tiposIncluidos.has(evento.tipo)
            ) {

                throw new Error(
                    'Se ha recibido un próximo evento no válido.'
                );

            }


            tiposIncluidos.add(evento.tipo);

        }


        return {

            accionesPendientes,
            gestionEventos,
            proximosEventos

        };

    }

    // ========================================
    // VALIDAR DATOS DEL USUARIO
    // ========================================

    function validarUsuario(usuario) {

        if (
            !usuario
            || !idValido(usuario.id)
            || !idValido(usuario.club_id)
            || !textoValido(usuario.nombre)
            || !textoValido(usuario.club_nombre)
            || !['jugador', 'admin'].includes(usuario.rol)
            || !['activo', 'pendiente'].includes(usuario.estado)
            || typeof usuario.es_capitan !== 'boolean'
            || !Number.isInteger(usuario.total_equipos)
            || usuario.total_equipos < 0
            || !Number.isInteger(usuario.total_capitanias)
            || usuario.total_capitanias < 0
            || !Array.isArray(usuario.equipos)
        ) {

            throw new Error(
                'Los datos del usuario no son válidos.'
            );

        }


        const equiposIncluidos = new Set();

        let totalCapitanias = 0;


        for (const equipo of usuario.equipos) {

            if (
                !equipo
                || !idValido(equipo.id)
                || !textoValido(equipo.nombre)
                || typeof equipo.es_capitan !== 'boolean'
                || equiposIncluidos.has(equipo.id)
            ) {

                throw new Error(
                    'Los datos de los equipos no son válidos.'
                );

            }


            equiposIncluidos.add(equipo.id);


            if (equipo.es_capitan) {

                totalCapitanias++;

            }

        }


        // COMPROBAR COHERENCIA DE LOS DATOS

        const estadoEsperado =
            usuario.equipos.length > 0
                ? 'activo'
                : 'pendiente';


        if (
            usuario.total_equipos !== usuario.equipos.length
            || usuario.total_capitanias !== totalCapitanias
            || usuario.es_capitan !== (totalCapitanias > 0)
            || usuario.estado !== estadoEsperado
        ) {

            throw new Error(
                'Los datos de asignación de equipos no son coherentes.'
            );

        }


        return usuario;

    }

    // ========================================
    // VALIDAR EVENTO DEL DASHBOARD
    // ========================================

    function validarEventoDashboard(evento) {

        if (
            !evento
            || !idValido(evento.id)
            || evento.club_id !== estado.usuario.club_id
            || !TIPOS_EVENTO.includes(evento.tipo)
            || !ESTADOS_EVENTO_DASHBOARD.includes(evento.estado)
            || !textoValido(evento.titulo_mostrado)
            || !textoValido(evento.ubicacion)
            || !textoValido(evento.fecha_hora)
            || !Number.isFinite(Date.parse(evento.fecha_hora))
            || !idValido(evento.max_participantes)
            || !Number.isInteger(evento.total_inscritos)
            || evento.total_inscritos < 0
            || evento.total_inscritos > evento.max_participantes
            || !Number.isInteger(evento.plazas_disponibles)
            || typeof evento.inscrito !== 'boolean'
            || typeof evento.pertenece_equipo !== 'boolean'
            || typeof evento.puede_inscribirse !== 'boolean'
            || typeof evento.puede_compartir !== 'boolean'
            || !Array.isArray(evento.equipos)
            || evento.equipos.length === 0
        ) {

            throw new Error(
                'Los datos del evento no son válidos.'
            );

        }


        // COMPROBAR OCUPACIÓN

        const plazasEsperadas =
            evento.max_participantes -
            evento.total_inscritos;


        const estadoEsperado =
            plazasEsperadas === 0
                ? 'completo'
                : 'pendiente';


        if (
            evento.plazas_disponibles !== plazasEsperadas
            || evento.estado !== estadoEsperado
        ) {

            throw new Error(
                'La ocupación del evento no es coherente.'
            );

        }


        // COMPROBAR EQUIPOS ASOCIADOS

        const equiposIncluidos = new Set();


        for (const equipo of evento.equipos) {

            if (
                !equipo
                || !idValido(equipo.id)
                || !textoValido(equipo.nombre)
                || equiposIncluidos.has(equipo.id)
            ) {

                throw new Error(
                    'Los equipos del evento no son válidos.'
                );

            }

            equiposIncluidos.add(equipo.id);

        }


        return evento;

    }


    // ========================================
    // VALIDAR LISTA DE EVENTOS
    // ========================================

    function validarListaEventosDashboard(lista) {

        if (!Array.isArray(lista)) {

            throw new Error(
                'La lista de eventos no es válida.'
            );

        }


        const eventosIncluidos = new Set();


        for (const evento of lista) {

            validarEventoDashboard(evento);


            if (eventosIncluidos.has(evento.id)) {

                throw new Error(
                    'La lista contiene eventos duplicados.'
                );

            }


            eventosIncluidos.add(evento.id);

        }


        return lista;

    }


    // ========================================
    // VALIDAR RESPUESTA DEL DASHBOARD
    // ========================================

    function validarRespuestaEventosDashboard(data) {

        if (!data || !estado.usuario) {

            throw new Error(
                'La respuesta del dashboard no es válida.'
            );

        }


        const accionesPendientes =
            validarListaEventosDashboard(
                data.acciones_pendientes
            );


        const gestionEventos =
            validarListaEventosDashboard(
                data.gestion_eventos
            );


        const proximosEventos =
            validarListaEventosDashboard(
                data.proximos_eventos
            );


        // COMPROBAR ACCIONES PENDIENTES

        for (const evento of accionesPendientes) {

            if (
                !evento.puede_inscribirse
                || !evento.pertenece_equipo
                || evento.inscrito
                || evento.estado !== 'pendiente'
                || evento.plazas_disponibles <= 0
            ) {

                throw new Error(
                    'Se ha recibido una acción pendiente no válida.'
                );

            }

        }


        // COMPROBAR GESTIÓN DE EVENTOS

        const esAdmin =
            estado.usuario.rol === 'admin';


        const equiposCapitania = new Set(

            estado.usuario.equipos
                .filter(equipo => equipo.es_capitan)
                .map(equipo => equipo.id)

        );


        if (!esAdmin) {

            for (const evento of gestionEventos) {

                const perteneceCapitania =
                    evento.equipos.some(

                        equipo =>
                            equiposCapitania.has(equipo.id)

                    );


                if (!perteneceCapitania) {

                    throw new Error(
                        'Se ha recibido un evento de gestión no autorizado.'
                    );

                }

            }

        }


        // COMPROBAR PRÓXIMOS EVENTOS

        const tiposIncluidos = new Set();


        for (const evento of proximosEventos) {

            if (
                !evento.inscrito
                || tiposIncluidos.has(evento.tipo)
            ) {

                throw new Error(
                    'Se ha recibido un próximo evento no válido.'
                );

            }


            tiposIncluidos.add(evento.tipo);

        }


        return {

            accionesPendientes,
            gestionEventos,
            proximosEventos

        };

    }

    // ========================================
    // CARGAR USUARIO AUTENTICADO
    // ========================================

    async function cargarUsuario() {

        const response = await fetch(API.usuario, {

            credentials: 'same-origin',

            cache: 'no-store',

            headers: {

                Accept: 'application/json'

            }

        });


        // COMPROBAR AUTENTICACIÓN

        if (response.status === 401) {

            estado.redirigiendo = true;

            window.location.replace('/login.html');

            return null;

        }


        // COMPROBAR RESPUESTA

        if (!response.ok) {

            throw new Error(
                'No se ha podido cargar el usuario.'
            );

        }


        const data = await response.json();


        return validarUsuario(data?.usuario);

    }

    // ========================================
    // CONSULTAR EVENTOS DEL DASHBOARD
    // ========================================

    async function consultarEventosDashboard() {

        const response = await fetch(API.eventos, {

            credentials: 'same-origin',

            cache: 'no-store',

            headers: {

                Accept: 'application/json'

            }

        });


        // COMPROBAR AUTENTICACIÓN

        if (response.status === 401) {

            estado.redirigiendo = true;

            window.location.replace('/login.html');

            return null;

        }


        // COMPROBAR RESPUESTA

        if (!response.ok) {

            throw new Error(
                'No se han podido cargar los eventos.'
            );

        }


        const data = await response.json();


        return validarRespuestaEventosDashboard(data);

    }

    // ========================================
    // LIMPIAR INTERFAZ DE EVENTOS
    // ========================================

    function limpiarInterfazEventos() {

        const listados = [

            elementos.accionesLista,
            elementos.gestionLista,
            elementos.proximosLista

        ];


        for (const listado of listados) {

            listado.replaceChildren();

            listado.hidden = true;

        }


        elementos.accionesContador.textContent = '';

        elementos.accionesContador.hidden = true;

    }


    // ========================================
    // OCULTAR ERROR DE EVENTOS
    // ========================================

    function ocultarErrorEventos() {

        elementos.eventosError.hidden = true;

        elementos.eventosErrorTexto.textContent = '';

    }


    // ========================================
    // MOSTRAR CARGA DE EVENTOS
    // ========================================

    function mostrarCargaEventos() {

        limpiarInterfazEventos();

        ocultarErrorEventos();


        elementos.accionesMensaje.textContent =
            'Cargando acciones pendientes...';

        elementos.accionesMensaje.hidden = false;


        elementos.gestionMensaje.textContent =
            'Cargando eventos...';

        elementos.gestionMensaje.hidden = false;


        elementos.proximosMensaje.textContent =
            'Cargando próximos eventos...';

        elementos.proximosMensaje.hidden = false;


        elementos.eventosReintentar.disabled = true;

    }


    // ========================================
    // MOSTRAR ERROR DE EVENTOS
    // ========================================

    function mostrarErrorEventos() {

        limpiarInterfazEventos();


        const mensajes = [

            elementos.accionesMensaje,
            elementos.gestionMensaje,
            elementos.proximosMensaje

        ];


        for (const mensaje of mensajes) {

            mensaje.textContent =
                'Información no disponible.';

            mensaje.hidden = false;

        }


        elementos.eventosErrorTexto.textContent =
            'No se han podido cargar los eventos. ' +
            'Inténtalo de nuevo.';


        elementos.eventosError.hidden = false;

    }

    // ========================================
    // CARGAR EVENTOS DEL DASHBOARD
    // ========================================

    async function cargarEventosDashboard() {

        if (
            estado.cargandoEventos
            || estado.redirigiendo
            || !estado.usuario
        ) {

            return false;

        }


        estado.cargandoEventos = true;


        try {

            // PREPARAR INTERFAZ

            mostrarCargaEventos();


            // CONSULTAR EVENTOS

            const response = await fetch(API.eventos, {

                credentials: 'same-origin',

                cache: 'no-store',

                headers: {

                    Accept: 'application/json'

                }

            });


            // COMPROBAR AUTENTICACIÓN

            if (response.status === 401) {

                estado.redirigiendo = true;

                window.location.replace('/login.html');

                return false;

            }


            // COMPROBAR RESPUESTA

            if (!response.ok) {

                throw new Error(
                    `No se han podido cargar los eventos. ` +
                    `HTTP ${response.status}`
                );

            }


            // VALIDAR DATOS

            const data = await response.json();

            const eventos = validarRespuestaEventos(data);


            // GUARDAR EVENTOS EN EL ESTADO

            estado.accionesPendientes =
                eventos.accionesPendientes;

            estado.gestionEventos =
                eventos.gestionEventos;

            estado.proximosEventos =
                eventos.proximosEventos;


            // MOSTRAR ACCIONES PENDIENTES

            renderizarAccionesPendientes();

            // MOSTRAR GESTIÓN DE EVENTOS

            renderizarGestionEventos();

            // MOSTRAR PRÓXIMOS EVENTOS

            renderizarProximosEventos();

            // OCULTAR POSIBLES ERRORES ANTERIORES

            ocultarErrorEventos();


            return true;


        } catch (error) {

            console.error(
                'Error al cargar los eventos del dashboard:',
                error
            );


            // EVITAR CONSERVAR DATOS OBSOLETOS

            estado.accionesPendientes = [];

            estado.gestionEventos = [];

            estado.proximosEventos = [];


            // MOSTRAR ERROR EN LA INTERFAZ

            if (!estado.redirigiendo) {

                mostrarErrorEventos();

            }


            return false;


        } finally {

            estado.cargandoEventos = false;


            elementos.eventosReintentar.disabled =
                estado.redirigiendo;

        }

    }

    // ========================================
    // OBTENER CLAVE DE ACCIONES IGNORADAS
    // ========================================

    function obtenerClaveAccionesIgnoradas() {

        const usuario = estado.usuario;


        if (
            !usuario
            || !idValido(usuario.id)
            || !idValido(usuario.club_id)
        ) {

            return null;

        }


        return 'padel-roster:dashboard:ignorados:' +
            `${usuario.club_id}:${usuario.id}`;

    }


    // ========================================
    // CARGAR ACCIONES IGNORADAS
    // ========================================

    function cargarAccionesIgnoradas() {

        estado.accionesIgnoradas = new Set();


        const clave = obtenerClaveAccionesIgnoradas();


        if (!clave) {

            return;

        }


        try {

            const contenido = localStorage.getItem(clave);


            if (contenido === null) {

                return;

            }


            const datos = JSON.parse(contenido);


            if (!Array.isArray(datos)) {

                throw new Error(
                    'El formato de las acciones ignoradas no es válido.'
                );

            }


            estado.accionesIgnoradas = new Set(

                datos.filter(idValido)

            );


        } catch (error) {

            console.warn(
                'No se han podido recuperar las acciones ignoradas:',
                error
            );

        }

    }


    // ========================================
    // GUARDAR ACCIONES IGNORADAS
    // ========================================

    function guardarAccionesIgnoradas() {

        const clave = obtenerClaveAccionesIgnoradas();


        if (!clave) {

            return false;

        }


        try {

            const datos = Array.from(
                estado.accionesIgnoradas
            );


            localStorage.setItem(

                clave,

                JSON.stringify(datos)

            );


            return true;


        } catch (error) {

            console.warn(
                'No se han podido guardar las acciones ignoradas:',
                error
            );


            return false;

        }

    }


    // ========================================
    // REGISTRAR ACCIÓN IGNORADA
    // ========================================

    function registrarAccionIgnorada(eventoId) {

        if (
            !estado.usuario
            || estado.cargandoEventos
            || estado.redirigiendo
            || !idValido(eventoId)
        ) {

            return {

                registrada: false,
                persistida: false

            };

        }


        // COMPROBAR QUE ES UNA ACCIÓN PENDIENTE

        const evento = estado.accionesPendientes.find(

            evento => evento.id === eventoId

        );


        if (
            !evento
            || estado.accionesIgnoradas.has(eventoId)
        ) {

            return {

                registrada: false,
                persistida: false

            };

        }


        // REGISTRAR EN MEMORIA

        estado.accionesIgnoradas.add(eventoId);


        // GUARDAR EN EL NAVEGADOR

        const persistida = guardarAccionesIgnoradas();


        return {

            registrada: true,
            persistida

        };

    }


    // ========================================
    // OBTENER ACCIONES PENDIENTES VISIBLES
    // ========================================

    function obtenerAccionesPendientesVisibles() {

        const ahora = Date.now();


        return estado.accionesPendientes.filter(

            evento =>

                evento.puede_inscribirse === true

                && evento.estado === 'pendiente'

                && !evento.inscrito

                && evento.plazas_disponibles > 0

                && Date.parse(evento.fecha_hora) > ahora

                && !estado.accionesIgnoradas.has(evento.id)

        );

    }

    // ========================================
    // FORMATEAR FECHA Y HORA DE UN EVENTO
    // ========================================

    function formatearFechaHoraEvento(fechaHora) {

        const fecha = new Date(fechaHora);


        return FORMATO_FECHA_CORTA.format(fecha)
            + ' · '
            + FORMATO_HORA.format(fecha);

    }

    // ========================================
    // FORMATO DE FECHA PARA WHATSAPP
    // ========================================

    const FORMATO_FECHA_WHATSAPP =
        new Intl.DateTimeFormat(

            'es-ES',

            {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                timeZone: ZONA_HORARIA
            }

        );
        
    // ========================================
    // FORMATEAR PLAZAS DISPONIBLES
    // ========================================

    function formatearPlazasDisponibles(plazas) {

        if (plazas === 0) {

            return 'Sin plazas';

        }


        return plazas === 1
            ? '1 plaza libre'
            : `${plazas} plazas libres`;

    }


    // ========================================
    // OBTENER URL DE LA FICHA DEL EVENTO
    // ========================================

    function obtenerUrlEvento(eventoId) {

        if (!idValido(eventoId)) {

            throw new Error(
                'El identificador del evento no es válido.'
            );

        }


        return `/calendario/evento/${eventoId}`;

    }   

    // ========================================
    // FORMATEAR TIPO DE EVENTO
    // ========================================

    function formatearTipoEvento(tipo) {

        const tipos = {

            entrenamiento: 'Entrenamiento',
            partido: 'Partido',
            social: 'Social'

        };


        return tipos[tipo] || 'Evento';

    }

    // ========================================
    // OBTENER URL ABSOLUTA DEL EVENTO
    // ========================================

    function obtenerUrlAbsolutaEvento(eventoId) {

        if (!idValido(eventoId)) {

            throw new Error(
                'El identificador del evento no es válido.'
            );

        }


        return new URL(

            obtenerUrlEvento(eventoId),

            window.location.origin

        ).href;

    }

    // ========================================
    // CONSTRUIR MENSAJE DE WHATSAPP
    // ========================================

    function construirMensajeWhatsApp(evento) {

        const usuario = estado.usuario;


        // ========================================
        // VALIDAR INFORMACIÓN NECESARIA
        // ========================================

        if (
            !usuario
            || !evento
            || !idValido(evento.id)
            || evento.club_id !== usuario.club_id
            || !textoValido(usuario.club_nombre)
            || !textoValido(evento.ubicacion)
            || !Array.isArray(evento.equipos)
            || evento.equipos.length === 0
            || !evento.equipos.every(
                equipo => equipo && textoValido(equipo.nombre)
            )
            || !idValido(evento.max_participantes)
            || !Number.isInteger(evento.total_inscritos)
            || evento.total_inscritos < 0
            || evento.total_inscritos > evento.max_participantes
        ) {

            throw new Error(
                'Los datos del evento no son válidos.'
            );

        }


        // ========================================
        // PREPARAR FECHA Y HORA
        // ========================================

        const fecha = new Date(evento.fecha_hora);

        if (Number.isNaN(fecha.getTime())) {

            throw new Error(
                'La fecha del evento no es válida.'
            );

        }


        const fechaFormateada =
            FORMATO_FECHA_WHATSAPP.format(fecha);

        const horaFormateada =
            FORMATO_HORA.format(fecha);


        // ========================================
        // PREPARAR INFORMACIÓN GENERAL
        // ========================================

        const tipo =
            formatearTipoEvento(evento.tipo);

        const nombreClub =
            usuario.club_nombre.trim();

        const nombresEquipos = evento.equipos

            .map(equipo => equipo.nombre.trim())

            .join(', ');


        const etiquetaEquipos =
            evento.equipos.length === 1
                ? 'Equipo'
                : 'Equipos';


        const urlEvento =
            obtenerUrlAbsolutaEvento(evento.id);


        // ========================================
        // CONSTRUIR CABECERA
        // ========================================

        const lineas = [

            `🎾 *${tipo.toUpperCase()} — ${nombreClub.toUpperCase()}*`

        ];


        // TÍTULO PERSONALIZADO (OPCIONAL)

        if (textoValido(evento.titulo)) {

            lineas.push(
                evento.titulo.trim()
            );

        }


        // ========================================
        // INFORMACIÓN DEL EVENTO
        // ========================================

        lineas.push(

            '',

            `📅 Fecha: ${fechaFormateada}`,

            `🕒 Hora: ${horaFormateada}`,

            `📍 Ubicación: ${evento.ubicacion.trim()}`,

            `👥 ${etiquetaEquipos}: ${nombresEquipos}`,

            '',

            `👤 Inscritos: ${evento.total_inscritos}/${evento.max_participantes}`,

            ''

        );


        // ========================================
        // OBSERVACIONES (OPCIONALES)
        // ========================================

        if (textoValido(evento.observaciones)) {

            lineas.push(

                `📝 Observaciones: ${evento.observaciones.trim()}`,

                ''

            );

        }


        // ========================================
        // TEXTO DEL ENLACE
        // ========================================

        const admiteInscripciones =

            evento.tipo === 'entrenamiento'

            && fecha.getTime() > Date.now()

            && evento.total_inscritos <
                evento.max_participantes;


        if (admiteInscripciones) {

            lineas.push(
                '🔗 Consulta el evento e inscríbete en Padel Roster:'
            );

        } else {

            lineas.push(
                '🔗 Consulta los detalles del evento:'
            );

        }


        lineas.push(urlEvento);


        // ========================================
        // DEVOLVER MENSAJE COMPLETO
        // ========================================

        return lineas.join('\n');

    }

    // ========================================
    // CONSTRUIR URL DE WHATSAPP
    // ========================================

    function construirUrlWhatsApp(evento) {

        const mensaje =
            construirMensajeWhatsApp(evento);


        return (

            'https://wa.me/?text='

            + encodeURIComponent(mensaje)

        );

    }

    // ========================================
    // COMPROBAR SI SE PUEDE COMPARTIR
    // ========================================

    function puedeCompartirEvento(evento) {

        const usuario = estado.usuario;


        if (
            !usuario
            || !evento
            || !idValido(evento.id)
            || evento.club_id !== usuario.club_id
            || evento.puede_compartir !== true
        ) {

            return false;

        }


        // COMPROBAR PERFIL DEL USUARIO

        if (
            usuario.rol !== 'admin'
            && usuario.es_capitan !== true
        ) {

            return false;

        }


        // COMPROBAR ESTADO DEL EVENTO

        if (
            evento.estado !== 'pendiente'
            && evento.estado !== 'completo'
        ) {

            return false;

        }


        // COMPROBAR QUE NO HA COMENZADO

        if (!(Date.parse(evento.fecha_hora) > Date.now())) {

            return false;

        }


        // COMPROBAR EQUIPOS AUTORIZADOS

        if (usuario.rol !== 'admin') {

            return evento.equipos.some(

                equipo => usuario.equipos.some(

                    equipoUsuario =>

                        equipoUsuario.id === equipo.id

                        && equipoUsuario.es_capitan === true

                )

            );

        }


        return true;

    }

    // ========================================
    // COMPARTIR EVENTO POR WHATSAPP
    // ========================================

    function compartirEventoWhatsApp(eventoId) {

        // COMPROBAR ESTADO DEL DASHBOARD

        if (
            !estado.usuario
            || estado.cargando
            || estado.cargandoEventos
            || estado.redirigiendo
            || elementos.gestion.hidden
            || !idValido(eventoId)
        ) {

            return;

        }


        // ========================================
        // RECUPERAR EVENTO AUTORIZADO
        // ========================================

        const evento =
            obtenerEventosGestionVisibles().find(

                evento => evento.id === eventoId

            );


        if (!evento || !puedeCompartirEvento(evento)) {

            renderizarGestionEventos();

            window.alert(
                'Este evento ya no está disponible para compartir.'
            );

            return;

        }


        // ========================================
        // GENERAR URL Y ABRIR WHATSAPP
        // ========================================

        try {

            const urlWhatsApp =
                construirUrlWhatsApp(evento);


            window.open(

                urlWhatsApp,

                '_blank',

                'noopener,noreferrer'

            );

        } catch (error) {

            console.error(
                'Error al compartir evento por WhatsApp:',
                error
            );


            window.alert(
                'No se ha podido compartir el evento. Inténtalo de nuevo.'
            );

        }

    }

    // ========================================
    // CREAR TARJETA DE ACCIÓN PENDIENTE
    // ========================================

    function crearAccionPendiente(evento) {

        const item = document.createElement('article');

        item.className = 'dashboard-action-item';


        // ========================================
        // INFORMACIÓN DEL EVENTO
        // ========================================

        const informacion = document.createElement('div');

        informacion.className = 'dashboard-action-info';


        // TÍTULO

        const titulo = document.createElement('h3');

        titulo.className = 'dashboard-event-title';

        titulo.textContent = formatearTipoEvento(evento.tipo);


        // FECHA Y HORA

        const fecha = document.createElement('time');

        fecha.className = 'dashboard-event-meta';

        fecha.dateTime = evento.fecha_hora;

        fecha.textContent = formatearFechaHoraEvento(
            evento.fecha_hora
        );


        // PLAZAS DISPONIBLES

        const plazas = document.createElement('p');

        plazas.className = 'dashboard-event-availability';

        plazas.textContent = formatearPlazasDisponibles(
            evento.plazas_disponibles
        );


        // CONSTRUIR INFORMACIÓN

        informacion.append(

            titulo,
            fecha,
            plazas

        );

        
        // ========================================
        // BOTONES
        // ========================================

        const botones = document.createElement('div');

        botones.className = 'dashboard-action-buttons';


        // BOTÓN IGNORAR

        const botonIgnorar = document.createElement('button');

        botonIgnorar.type = 'button';

        botonIgnorar.className =
            'dashboard-button dashboard-button-secondary';

        botonIgnorar.textContent = 'Ignorar';

        botonIgnorar.dataset.eventoId = String(evento.id);

        botonIgnorar.setAttribute(

            'aria-label',

            `Ignorar ${evento.titulo_mostrado}`

        );


        botonIgnorar.classList.add(
            'dashboard-action-ignore'
        );


        // ENLACE VER EVENTO

        const enlaceEvento = document.createElement('a');

        enlaceEvento.className =
            'dashboard-button dashboard-button-primary';

        enlaceEvento.href = obtenerUrlEvento(evento.id);

        enlaceEvento.textContent = 'Ver evento';

        enlaceEvento.setAttribute(

            'aria-label',

            `Ver evento: ${evento.titulo_mostrado}`

        );


        // CONSTRUIR BOTONES

        botones.append(

            botonIgnorar,
            enlaceEvento

        );


        // ========================================
        // CONSTRUIR TARJETA
        // ========================================

        item.append(

            informacion,
            botones

        );


        return item;

    }

        // ========================================
        // RENDERIZAR ACCIONES PENDIENTES
        // ========================================

        function renderizarAccionesPendientes() {

            const acciones =
                obtenerAccionesPendientesVisibles();


            // ========================================
            // LIMPIAR CONTENIDO ANTERIOR
            // ========================================

            elementos.accionesLista.replaceChildren();


            // ========================================
            // SIN ACCIONES PENDIENTES
            // ========================================

            if (acciones.length === 0) {

                elementos.accionesLista.hidden = true;


                elementos.accionesContador.textContent = '';

                elementos.accionesContador.hidden = true;


                elementos.accionesMensaje.textContent =
                    'No tienes acciones pendientes.';

                elementos.accionesMensaje.hidden = false;


                return;

            }


            // ========================================
            // ACTUALIZAR CONTADOR
            // ========================================

            elementos.accionesContador.textContent =
                acciones.length === 1
                    ? '1 pendiente'
                    : `${acciones.length} pendientes`;


            elementos.accionesContador.hidden = false;


            // ========================================
            // GENERAR TARJETAS
            // ========================================

            const fragmento =
                document.createDocumentFragment();


            for (const evento of acciones) {

                fragmento.appendChild(

                    crearAccionPendiente(evento)

                );

            }


            elementos.accionesLista.appendChild(fragmento);


            // ========================================
            // MOSTRAR LISTADO
            // ========================================

            elementos.accionesMensaje.hidden = true;

            elementos.accionesLista.hidden = false;

        }

    // ========================================
    // IGNORAR ACCIÓN PENDIENTE
    // ========================================

    function ignorarAccionPendiente(eventoId) {

        if (
            estado.cargandoEventos
            || estado.redirigiendo
            || !idValido(eventoId)
        ) {

            return;

        }


        // COMPROBAR QUE LA ACCIÓN SIGUE VISIBLE

        const acciones =
            obtenerAccionesPendientesVisibles();


        const evento = acciones.find(

            evento => evento.id === eventoId

        );


        if (!evento) {

            renderizarAccionesPendientes();

            return;

        }


        // REGISTRAR ACCIÓN IGNORADA

        const resultado =
            registrarAccionIgnorada(eventoId);


        if (!resultado.registrada) {

            return;

        }


        // ACTUALIZAR INTERFAZ

        renderizarAccionesPendientes();


        // INFORMAR DEL RESULTADO

        if (resultado.persistida) {

            elementos.anuncio.textContent =
                'Acción pendiente ignorada.';

        } else {

            elementos.anuncio.textContent =
                'Acción ignorada temporalmente. ' +
                'No se ha podido guardar en el navegador.';


            window.alert(

                'La acción se ha ocultado, pero no se ' +
                'ha podido guardar esta preferencia. ' +
                'Podría volver a aparecer al recargar ' +
                'la página.'

            );

        }


        // RESTAURAR EL FOCO

        const siguienteBoton =
            elementos.accionesLista.querySelector(
                '.dashboard-action-ignore'
            );


        if (siguienteBoton) {

            siguienteBoton.focus();

        } else {

            const titulo = document.getElementById(
                'dashboardActionsTitle'
            );


            if (titulo) {

                titulo.setAttribute('tabindex', '-1');

                titulo.focus();

            }

        }

    }

    // ========================================
    // REINTENTAR CARGA DE EVENTOS
    // ========================================

    async function reintentarCargaEventos() {

        if (
            estado.cargandoEventos
            || estado.redirigiendo
            || !estado.usuario
        ) {

            return;

        }


        const actualizado =
            await cargarEventosDashboard();


        if (estado.redirigiendo) {

            return;

        }


        if (actualizado) {

            elementos.anuncio.textContent =
                'Eventos actualizados correctamente.';


            const titulo = document.getElementById(
                'dashboardActionsTitle'
            );


            if (titulo) {

                titulo.setAttribute('tabindex', '-1');

                titulo.focus();

            }

        } else {

            elementos.eventosReintentar.focus();

        }

    }

    // ========================================
    // REGISTRAR ACCIONES DEL DASHBOARD
    // ========================================

    function registrarAccionesDashboard() {

        // ========================================
        // BOTONES IGNORAR
        // ========================================

        elementos.accionesLista.addEventListener(

            'click',

            (event) => {

                const boton = event.target.closest(
                    '.dashboard-action-ignore'
                );


                if (
                    !boton
                    || boton.disabled
                    || !elementos.accionesLista.contains(boton)
                ) {

                    return;

                }


                const eventoId = Number(
                    boton.dataset.eventoId
                );


                ignorarAccionPendiente(eventoId);

            }

        );

        // ========================================
        // BOTONES COMPARTIR POR WHATSAPP
        // ========================================

        elementos.gestionLista.addEventListener(

            'click',

            (event) => {

                const boton = event.target.closest(
                    '.dashboard-share-button'
                );


                if (
                    !boton
                    || boton.disabled
                    || !elementos.gestionLista.contains(boton)
                ) {

                    return;

                }


                const eventoId = Number(
                    boton.dataset.eventoId
                );


                compartirEventoWhatsApp(eventoId);

            }

        );

        // ========================================
        // BOTÓN REINTENTAR
        // ========================================

        elementos.eventosReintentar.addEventListener(

            'click',

            reintentarCargaEventos

        );

    }

    // ========================================
    // CREAR OCUPACIÓN DEL EVENTO
    // ========================================

    function crearOcupacionEvento(evento) {

        const ocupacion = document.createElement('div');

        ocupacion.className = 'dashboard-occupancy';

        // ETIQUETAS DE OCUPACIÓN

        const etiquetas = document.createElement('div');

        etiquetas.className = 'dashboard-occupancy-labels';


        const inscritos = document.createElement('span');

        inscritos.className = 'dashboard-occupancy-count';

        inscritos.textContent =
            `${evento.total_inscritos}/${evento.max_participantes} inscritos`;


        const plazas = document.createElement('span');

        plazas.className = 'dashboard-occupancy-available';

        plazas.textContent = formatearPlazasDisponibles(
            evento.plazas_disponibles
        );


        etiquetas.append(inscritos, plazas);


        // BARRA DE OCUPACIÓN

        const barra = document.createElement('div');

        barra.className = 'dashboard-occupancy-bar';

        barra.setAttribute('aria-hidden', 'true');


        const relleno = document.createElement('div');

        relleno.className = 'dashboard-occupancy-fill';


        const porcentaje =
            evento.total_inscritos /
            evento.max_participantes * 100;


        relleno.style.width = `${porcentaje}%`;


        if (evento.estado === 'completo') {

            relleno.classList.add('completo');

        }


        barra.appendChild(relleno);


        // CONSTRUIR OCUPACIÓN

        ocupacion.append(etiquetas, barra);


        return ocupacion;

    }

    // ========================================
    // CREAR BOTÓN COMPARTIR EVENTO
    // ========================================

    function crearBotonCompartirEvento(evento) {

        const boton = document.createElement('button');

        boton.type = 'button';

        boton.className = 'dashboard-share-button';

        boton.dataset.eventoId = String(evento.id);

        boton.setAttribute(
            'aria-label',
            `Compartir por WhatsApp: ${evento.titulo_mostrado}`
        );


        // ICONO

        const namespace =
            'http://www.w3.org/2000/svg';


        const svg = document.createElementNS(
            namespace,
            'svg'
        );

        svg.setAttribute('viewBox', '0 0 24 24');

        svg.setAttribute('fill', 'none');

        svg.setAttribute('stroke', 'currentColor');

        svg.setAttribute('stroke-width', '2');

        svg.setAttribute('stroke-linecap', 'round');

        svg.setAttribute('stroke-linejoin', 'round');

        svg.setAttribute('aria-hidden', 'true');

        // CÍRCULOS DEL ICONO COMPARTIR

        const circulos = [

            { cx: 18, cy: 5, r: 3 },

            { cx: 6, cy: 12, r: 3 },

            { cx: 18, cy: 19, r: 3 }

        ];


        for (const datos of circulos) {

            const circulo = document.createElementNS(
                namespace,
                'circle'
            );

            circulo.setAttribute('cx', String(datos.cx));

            circulo.setAttribute('cy', String(datos.cy));

            circulo.setAttribute('r', String(datos.r));

            svg.appendChild(circulo);

        }


        // LÍNEAS DE CONEXIÓN

        const path = document.createElementNS(
            namespace,
            'path'
        );

        path.setAttribute(
            'd',
            'm9 10 6-4M9 14l6 4'
        );

        svg.appendChild(path);

        // TEXTO

        const texto = document.createElement('span');

        texto.textContent = 'Compartir';


        // CONSTRUIR BOTÓN

        boton.append(svg, texto);


        // COMPROBAR DISPONIBILIDAD PARA COMPARTIR

        boton.disabled = !puedeCompartirEvento(evento);


        return boton;

    }

    // ========================================
    // CREAR TARJETA DE GESTIÓN DE EVENTO
    // ========================================

    function crearTarjetaGestionEvento(evento) {

        const item = document.createElement('article');

        item.className = 'dashboard-management-item';


        // ========================================
        // ENLACE A LA FICHA DEL EVENTO
        // ========================================

        const enlace = document.createElement('a');

        enlace.className = 'dashboard-management-link';

        enlace.href = obtenerUrlEvento(evento.id);

        enlace.setAttribute(
            'aria-label',
            `Ver evento: ${evento.titulo_mostrado}, ` +
            formatearFechaHoraEvento(evento.fecha_hora)
        );


        // ========================================
        // CABECERA DE LA TARJETA
        // ========================================

        const cabecera = document.createElement('div');

        cabecera.className = 'dashboard-management-top';


        // TIPO DE EVENTO

        const titulo = document.createElement('h3');

        titulo.className = 'dashboard-event-title';

        titulo.textContent = formatearTipoEvento(
            evento.tipo
        );


        // ESTADO DEL EVENTO

        const estadoEvento = document.createElement('span');

        estadoEvento.className = 'dashboard-event-status';

        estadoEvento.classList.add(evento.estado);

        estadoEvento.textContent =
            evento.estado === 'completo'
                ? 'Completo'
                : 'Pendiente';


        cabecera.append(titulo, estadoEvento);


        // ========================================
        // FECHA Y HORA
        // ========================================

        const fecha = document.createElement('time');

        fecha.className = 'dashboard-event-meta';

        fecha.dateTime = evento.fecha_hora;

        fecha.textContent = formatearFechaHoraEvento(
            evento.fecha_hora
        );


        // ========================================
        // EQUIPOS ASOCIADOS
        // ========================================

        const equipos = document.createElement('p');

        equipos.className = 'dashboard-event-meta';

        equipos.textContent = evento.equipos

            .map(equipo => equipo.nombre)

            .join(' · ');


        // ========================================
        // OCUPACIÓN
        // ========================================

        const ocupacion = crearOcupacionEvento(evento);


        // ========================================
        // CONSTRUIR ENLACE
        // ========================================

        enlace.append(

            cabecera,
            fecha,
            equipos,
            ocupacion

        );


        // ========================================
        // BOTÓN COMPARTIR
        // ========================================

        const botonCompartir =
            crearBotonCompartirEvento(evento);


        // ========================================
        // CONSTRUIR TARJETA
        // ========================================

        item.append(enlace, botonCompartir);


        return item;

    }

    // ========================================
    // OBTENER EVENTOS DE GESTIÓN VISIBLES
    // ========================================

    function obtenerEventosGestionVisibles() {

        const usuario = estado.usuario;


        // COMPROBAR PERFIL DEL USUARIO

        if (
            !usuario
            || (
                usuario.rol !== 'admin'
                && usuario.es_capitan !== true
            )
        ) {

            return [];

        }


        const ahora = Date.now();


        // FILTRAR EVENTOS FUTUROS

        return estado.gestionEventos.filter(

            evento =>

                Date.parse(evento.fecha_hora) > ahora

                && (
                    evento.estado === 'pendiente'
                    || evento.estado === 'completo'
                )

        );

    }

    // ========================================
    // RENDERIZAR GESTIÓN DE EVENTOS
    // ========================================

    function renderizarGestionEventos() {

        // LIMPIAR CONTENIDO ANTERIOR

        elementos.gestionLista.replaceChildren();

        elementos.gestionLista.hidden = true;


        // ========================================
        // COMPROBAR VISIBILIDAD DEL BLOQUE
        // ========================================

        if (elementos.gestion.hidden) {

            elementos.gestionMensaje.hidden = true;

            return;

        }


        // OBTENER EVENTOS VISIBLES

        const eventos =
            obtenerEventosGestionVisibles();


        // ========================================
        // SIN EVENTOS DE GESTIÓN
        // ========================================

        if (eventos.length === 0) {

            elementos.gestionMensaje.textContent =
                'No tienes eventos pendientes de gestionar.';

            elementos.gestionMensaje.hidden = false;


            return;

        }


        // ========================================
        // GENERAR TARJETAS
        // ========================================

        const fragmento =
            document.createDocumentFragment();


        for (const evento of eventos) {

            fragmento.appendChild(

                crearTarjetaGestionEvento(evento)

            );

        }


        elementos.gestionLista.appendChild(fragmento);


        // ========================================
        // MOSTRAR LISTADO
        // ========================================

        elementos.gestionMensaje.hidden = true;

        elementos.gestionLista.hidden = false;

    }

    // ========================================
    // CREAR ICONO DEL TIPO DE EVENTO
    // ========================================

    function crearIconoTipoEvento(tipo) {

        const contenedor =
            document.createElement('span');

        contenedor.className =
            'dashboard-upcoming-icon';

        contenedor.setAttribute(
            'aria-hidden',
            'true'
        );


        const namespace =
            'http://www.w3.org/2000/svg';


        const svg = document.createElementNS(
            namespace,
            'svg'
        );

        svg.setAttribute('viewBox', '0 0 24 24');

        svg.setAttribute('fill', 'none');

        svg.setAttribute('stroke', 'currentColor');

        svg.setAttribute('stroke-width', '1.8');

        svg.setAttribute('stroke-linecap', 'round');

        svg.setAttribute('stroke-linejoin', 'round');


        let trazados;


        switch (tipo) {

            case 'partido':

                // TROFEO

                trazados = [

                    'M8 3h8v6a4 4 0 0 1-8 0V3z',

                    'M8 5H4v2a4 4 0 0 0 4 4',

                    'M16 5h4v2a4 4 0 0 1-4 4',

                    'M12 13v7',

                    'M8 21h8'

                ];

                break;


            case 'social':

                // GRUPO DE PERSONAS

                trazados = [

                    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',

                    'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',

                    'M22 21v-2a4 4 0 0 0-3-3.87',

                    'M16 3.13a4 4 0 0 1 0 7.75'

                ];

                break;


            case 'entrenamiento':

            default:

                // CALENDARIO

                trazados = [

                    'M8 2v4',

                    'M16 2v4',

                    'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',

                    'M3 10h18',

                    'M8 15h2',

                    'M14 15h2',

                    'M8 18h2'

                ];

                break;

        }


        for (const trazado of trazados) {

            const path = document.createElementNS(
                namespace,
                'path'
            );

            path.setAttribute('d', trazado);

            svg.appendChild(path);

        }


        contenedor.appendChild(svg);


        return contenedor;

    }

    // ========================================
    // CREAR FLECHA DE PRÓXIMO EVENTO
    // ========================================

    function crearFlechaProximoEvento() {

        const contenedor =
            document.createElement('span');

        contenedor.className =
            'dashboard-upcoming-arrow';

        contenedor.setAttribute(
            'aria-hidden',
            'true'
        );


        const namespace =
            'http://www.w3.org/2000/svg';


        const svg = document.createElementNS(
            namespace,
            'svg'
        );

        svg.setAttribute('viewBox', '0 0 24 24');

        svg.setAttribute('fill', 'none');

        svg.setAttribute('stroke', 'currentColor');

        svg.setAttribute('stroke-width', '2');

        svg.setAttribute('stroke-linecap', 'round');

        svg.setAttribute('stroke-linejoin', 'round');


        const path = document.createElementNS(
            namespace,
            'path'
        );

        path.setAttribute(
            'd',
            'M9 18l6-6-6-6'
        );


        svg.appendChild(path);

        contenedor.appendChild(svg);


        return contenedor;

    }

    // ========================================
    // CREAR TARJETA DE PRÓXIMO EVENTO
    // ========================================

    function crearTarjetaProximoEvento(evento) {

        // ========================================
        // CREAR ENLACE PRINCIPAL
        // ========================================

        const tarjeta =
            document.createElement('a');

        tarjeta.className =
            'dashboard-upcoming-item';

        tarjeta.href =
            obtenerUrlEvento(evento.id);


        // ========================================
        // CREAR ICONO DEL EVENTO
        // ========================================

        const icono =
            crearIconoTipoEvento(evento.tipo);


        // ========================================
        // CREAR CONTENEDOR DE INFORMACIÓN
        // ========================================

        const informacion =
            document.createElement('div');

        informacion.className =
            'dashboard-upcoming-info';


        // ========================================
        // TIPO DE EVENTO
        // ========================================

        const titulo =
            document.createElement('h3');

        titulo.className =
            'dashboard-event-title';

        titulo.textContent =

            evento.tipo === 'social'

                ? 'Evento social'

                : formatearTipoEvento(evento.tipo);


        // ========================================
        // FECHA Y HORA
        // ========================================

        const fecha =
            document.createElement('time');

        fecha.className =
            'dashboard-event-meta';

        fecha.dateTime =
            evento.fecha_hora;

        fecha.textContent =
            formatearFechaHoraEvento(
                evento.fecha_hora
            );


        // ========================================
        // UBICACIÓN
        // ========================================

        const ubicacion =
            document.createElement('p');

        ubicacion.className =
            'dashboard-event-meta';

        ubicacion.textContent =
            evento.ubicacion;


        // ========================================
        // EQUIPOS ASOCIADOS
        // ========================================

        const equipos =
            document.createElement('p');

        equipos.className =
            'dashboard-event-meta';

        equipos.textContent = evento.equipos

            .map(equipo => equipo.nombre)

            .join(' · ');


        // ========================================
        // INCORPORAR INFORMACIÓN
        // ========================================

        informacion.append(

            titulo,

            fecha,

            ubicacion,

            equipos

        );


        // ========================================
        // CREAR FLECHA DE NAVEGACIÓN
        // ========================================

        const flecha =
            crearFlechaProximoEvento();


        // ========================================
        // COMPLETAR TARJETA
        // ========================================

        tarjeta.append(

            icono,

            informacion,

            flecha

        );


        return tarjeta;

    }

    // ========================================
    // OBTENER PRÓXIMOS EVENTOS VISIBLES
    // ========================================

    function obtenerProximosEventosVisibles() {

        const usuario = estado.usuario;


        if (!usuario) {

            return [];

        }


        const ahora = Date.now();


        return estado.proximosEventos.filter(

            evento =>

                evento.club_id === usuario.club_id

                && evento.inscrito === true

                && Date.parse(evento.fecha_hora) > ahora

                && (

                    evento.estado === 'pendiente'

                    || evento.estado === 'completo'

                )

        );

    }

    // ========================================
    // RENDERIZAR PRÓXIMOS EVENTOS
    // ========================================

    function renderizarProximosEventos() {

        // ========================================
        // LIMPIAR LISTADO ANTERIOR
        // ========================================

        elementos.proximosLista.replaceChildren();

        elementos.proximosLista.hidden = true;


        // ========================================
        // OBTENER EVENTOS VISIBLES
        // ========================================

        const eventos =
            obtenerProximosEventosVisibles();


        // ========================================
        // COMPROBAR SI EXISTEN EVENTOS
        // ========================================

        if (eventos.length === 0) {

            elementos.proximosMensaje.textContent =
                'No tienes próximos eventos.';

            elementos.proximosMensaje.hidden = false;


            return;

        }


        // ========================================
        // CREAR TARJETAS
        // ========================================

        const fragmento =
            document.createDocumentFragment();


        for (const evento of eventos) {

            const tarjeta =
                crearTarjetaProximoEvento(evento);


            fragmento.appendChild(tarjeta);

        }


        // ========================================
        // MOSTRAR LISTADO
        // ========================================

        elementos.proximosLista.appendChild(
            fragmento
        );


        elementos.proximosMensaje.hidden = true;

        elementos.proximosLista.hidden = false;

    }

    // ========================================
    // CREAR ICONO DE EQUIPO
    // ========================================

    function crearIconoEquipo() {

        const namespace =
            'http://www.w3.org/2000/svg';


        const contenedor =
            document.createElement('span');

        contenedor.className = 'dashboard-team-icon';

        contenedor.setAttribute('aria-hidden', 'true');


        const svg = document.createElementNS(
            namespace,
            'svg'
        );

        svg.setAttribute('viewBox', '0 0 24 24');

        svg.setAttribute('fill', 'none');

        svg.setAttribute('stroke', 'currentColor');

        svg.setAttribute('stroke-width', '2');

        svg.setAttribute('stroke-linecap', 'round');

        svg.setAttribute('stroke-linejoin', 'round');


        const trazados = [

            'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',

            'M22 21v-2a4 4 0 0 0-3-3.87',

            'M16 3.13a4 4 0 0 1 0 7.75'

        ];


        for (const trazado of trazados) {

            const path = document.createElementNS(
                namespace,
                'path'
            );

            path.setAttribute('d', trazado);

            svg.appendChild(path);

        }


        const circulo = document.createElementNS(
            namespace,
            'circle'
        );

        circulo.setAttribute('cx', '9');

        circulo.setAttribute('cy', '7');

        circulo.setAttribute('r', '4');


        svg.appendChild(circulo);

        contenedor.appendChild(svg);


        return contenedor;

    }


    // ========================================
    // CREAR ELEMENTO DE EQUIPO
    // ========================================

    function crearElementoEquipo(equipo) {

        const item = document.createElement('li');

        item.className = 'dashboard-team-item';


        // ICONO

        const icono = crearIconoEquipo();


        // NOMBRE DEL EQUIPO

        const nombre = document.createElement('span');

        nombre.className = 'dashboard-team-name';

        nombre.textContent = equipo.nombre;


        // ROL DEL JUGADOR EN EL EQUIPO

        const rol = document.createElement('span');

        rol.className = 'dashboard-team-role';


        if (equipo.es_capitan) {

            rol.textContent = 'Capitán';

            rol.classList.add('capitan');

        } else {

            rol.textContent = 'Jugador';

        }


        // CONSTRUIR ELEMENTO

        item.append(icono, nombre, rol);


        return item;

    }


    // ========================================
    // MOSTRAR ESTADO DEL JUGADOR
    // ========================================

    function renderizarEstadoJugador(usuario) {

        elementos.estadoJugador.classList.remove(
            'activo',
            'pendiente'
        );

        elementos.estadoJugador.classList.add(
            usuario.estado
        );


        if (usuario.estado === 'activo') {

            elementos.estadoJugador.textContent =
                'Activo';

            elementos.descripcionEstado.textContent =
                '';

            elementos.descripcionEstado.hidden = true;

        } else {

            elementos.estadoJugador.textContent =
                'Pendiente';

            elementos.descripcionEstado.textContent =
                'Un administrador de tu club deberá ' +
                'asignarte a un equipo.';

            elementos.descripcionEstado.hidden = false;

        }

    }


    // ========================================
    // MOSTRAR EQUIPOS ASIGNADOS
    // ========================================

    function renderizarEquipos(usuario) {

        const equipos = usuario.equipos;

        // LIMPIAR CONTENIDO ANTERIOR

        elementos.equiposLista.replaceChildren();


        // USUARIO SIN EQUIPOS

        if (equipos.length === 0) {

            elementos.equiposLista.hidden = true;

            elementos.equiposMensaje.textContent =
                'Todavía no tienes equipos asignados.';

            elementos.equiposMensaje.hidden = false;

            return;

        }


        // GENERAR LISTADO DE EQUIPOS

        const fragmento =
            document.createDocumentFragment();


        for (const equipo of equipos) {

            fragmento.appendChild(
                crearElementoEquipo(equipo)
            );

        }


        elementos.equiposLista.appendChild(fragmento);


        // MOSTRAR LISTADO

        elementos.equiposMensaje.hidden = true;

        elementos.equiposLista.hidden = false;

    }


    // ========================================
    // MOSTRAR INFORMACIÓN DEL CLUB
    // ========================================

    function renderizarMiClub(usuario) {

        renderizarEstadoJugador(usuario);

        renderizarEquipos(usuario);

    }


    // ========================================
    // CONTROLAR VISIBILIDAD DE GESTIÓN
    // ========================================

    function configurarVisibilidadGestion(usuario) {

        const puedeVerGestion =
            usuario.rol === 'admin'
            || usuario.es_capitan === true;


        elementos.gestion.hidden = !puedeVerGestion;

    }


    // ========================================
    // MOSTRAR ERROR GENERAL
    // ========================================

    function mostrarErrorDashboard() {

        elementos.contenido.hidden = true;

        elementos.mensaje.textContent =
            'No se ha podido cargar el dashboard.';

        elementos.mensaje.classList.add('error');

        elementos.mensaje.hidden = false;

    }


    // ========================================
    // INICIALIZAR DASHBOARD
    // ========================================

    async function cargarDashboard() {

        if (
            estado.cargando
            || estado.redirigiendo
        ) {

            return;

        }


        estado.cargando = true;


        try {

            // COMPROBAR ELEMENTOS

            comprobarElementos();


            // PREPARAR CARGA

            elementos.mensaje.classList.remove('error');

            elementos.mensaje.textContent =
                'Cargando información...';

            elementos.mensaje.hidden = false;

            elementos.contenido.hidden = true;


            // CARGAR USUARIO

            const usuario = await cargarUsuario();


            if (estado.redirigiendo) {

                return;

            }


            estado.usuario = usuario;

            //RECUPERAR ACCIONES IGNORADAS

            cargarAccionesIgnoradas();

            // INICIALIZAR LAYOUT COMÚN

            inicializarLayout(usuario, 'inicio');


            // MOSTRAR INFORMACIÓN DEL CLUB

            renderizarMiClub(usuario);


            // CONFIGURAR VISIBILIDAD DE GESTIÓN

            configurarVisibilidadGestion(usuario);

            // REGISTRAR ACCIONES DEL DASHBOARD

            registrarAccionesDashboard();


            // MOSTRAR DASHBOARD

            elementos.mensaje.hidden = true;

            elementos.contenido.hidden = false;


            // CARGAR EVENTOS DEL DASHBOARD

            await cargarEventosDashboard();


        } catch (error) {

            console.error(
                'Error al cargar el dashboard:',
                error
            );


            if (
                !estado.redirigiendo
                && elementos.mensaje
                && elementos.contenido
            ) {

                mostrarErrorDashboard();

            }


        } finally {

            estado.cargando = false;

        }

    }


    // ========================================
    // INICIALIZAR
    // ========================================

    cargarDashboard();

})();