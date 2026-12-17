(function () {

    'use strict';


    // ========================================
    // CONFIGURACIÓN
    // ========================================

    const API = {

        usuario: '/api/auth/me',

        eventos: '/api/eventos'

    };

    const ZONA_HORARIA = 'Europe/Madrid';

    const TIPOS_EVENTO = {

        entrenamiento: 'Entrenamiento',

        partido: 'Partido',

        social: 'Evento social'

    };

    const ESTADOS_EVENTO = {

        pendiente: 'Pendiente',

        completo: 'Completo',

        realizado: 'Realizado'

    };

    // ========================================
    // OPERACIONES IMPLEMENTADAS
    // ========================================

    const OPERACIONES_HABILITADAS = {

        inscribirme: true,

        cancelarInscripcion: true,

        eliminarParticipante: true,

        editar: false,

        eliminar: false

    };


    const TIPOS_MENSAJE_OPERACION = [

        'exito',

        'error',

        'aviso',

        'proceso'

    ];

    // ========================================
    // ESTADO DE LA PÁGINA
    // ========================================

    const estado = {

        usuario: null,

        eventoId: null,

        evento: null,

        jugadoresInscritos: [],

        cargando: false,

        redirigiendo: false,

        operacionEnCurso: null,

        resultadoOperacionPendiente: false,

        recuperacionOperacion: null,

        confirmacion: null

    };


    // ========================================
    // ELEMENTOS DEL DOM
    // ========================================

    const elementos = {

        pageMessage:
            document.getElementById('pageMessage'),

        pageContent:
            document.getElementById('pageContent'),

        volver:
            document.getElementById('eventoVolver'),

        cargando:
            document.getElementById('eventoCargando'),

        error:
            document.getElementById('eventoError'),

        errorTexto:
            document.getElementById('eventoErrorTexto'),

        reintentar:
            document.getElementById('eventoReintentar'),

        ficha:
            document.getElementById('eventoFicha'),

        tipo:
            document.getElementById('eventoTipo'),

        titulo:
            document.getElementById('eventoTitulo'),

        estado:
            document.getElementById('eventoEstado'),

        fecha:
            document.getElementById('eventoFecha'),

        hora:
            document.getElementById('eventoHora'),

        ubicacion:
            document.getElementById('eventoUbicacion'),

        equipos:
            document.getElementById('eventoEquipos'),

        accionesGestion:
            document.getElementById('eventoAccionesGestion'),

        editar:
            document.getElementById('eventoEditar'),

        eliminar:
            document.getElementById('eventoEliminar'),

        accionesInscripcion:
            document.getElementById('eventoAccionesInscripcion'),

        inscribirme:
            document.getElementById('eventoInscribirme'),

        cancelarInscripcion:
            document.getElementById('eventoCancelarInscripcion'),

        inscripcionAviso:
            document.getElementById('eventoInscripcionAviso'),

        participantesTotal:
            document.getElementById('eventoParticipantesTotal'),

        ocupacion:
            document.getElementById('eventoOcupacion'),

        ocupacionProgreso:
            document.getElementById('eventoOcupacionProgreso'),

        plazas:
            document.getElementById('eventoPlazas'),

        inscrito:
            document.getElementById('eventoInscrito'),

        participantesVacio:
            document.getElementById('eventoParticipantesVacio'),

        participantesLista:
            document.getElementById('eventoParticipantesLista'),

        operacionMensaje:
            document.getElementById('eventoOperacionMensaje'),

        operacionTexto:
            document.getElementById('eventoOperacionTexto'),

        operacionAnuncio:
            document.getElementById('eventoOperacionAnuncio'),

        observacionesBloque:
            document.getElementById('eventoObservacionesBloque'),

        confirmacion: 
            document.getElementById('eventoConfirmacion'),

        confirmacionTitulo:
            document.getElementById('eventoConfirmacionTitulo'),

        confirmacionTexto: 
            document.getElementById('eventoConfirmacionTexto'),

        confirmacionAviso: 
            document.getElementById('eventoConfirmacionAviso'),

        confirmacionCerrar: 
            document.getElementById('eventoConfirmacionCerrar'),

        confirmacionAceptar: 
            document.getElementById('eventoConfirmacionAceptar'),

        confirmacionVolver: 
            document.getElementById('eventoConfirmacionVolver'),

        observaciones:
            document.getElementById('eventoObservaciones')

    };


    // ========================================
    // COMPROBAR ELEMENTOS
    // ========================================

    function comprobarElementos() {

        for (const [nombre, elemento] of
            Object.entries(elementos)) {

            if (!elemento) {

                throw new Error(
                    `No se encuentra el elemento ${nombre}.`
                );

            }

        }

    }


    // ========================================
    // VALIDACIONES AUXILIARES
    // ========================================

    function idValido(id) {

        return (

            Number.isInteger(id) &&

            id > 0 &&

            id <= 2147483647

        );

    }


    function textoValido(valor) {

        return (

            typeof valor === 'string' &&

            valor.trim().length > 0

        );

    }


    function fechaHoraValida(valor) {

        return (

            typeof valor === 'string' &&

            Number.isFinite(
                new Date(valor).getTime()
            )

        );

    }


    // ========================================
    // OBTENER ID DESDE LA URL
    // ========================================

    function obtenerEventoId() {

        const coincidencia = window.location.pathname
            .match(/^\/calendario\/evento\/([1-9]\d*)\/?$/);

        if (!coincidencia) {

            throw new Error(
                'La dirección del evento no es válida.'
            );

        }

        const id = Number(coincidencia[1]);

        if (!idValido(id)) {

            throw new Error(
                'El identificador del evento no es válido.'
            );

        }

        return id;

    }


    // ========================================
    // PETICIONES A LA API
    // ========================================

    async function solicitarJSON(url, opciones = {}) {

        const {

            method = 'GET',

            body = undefined,

            estadoEsperado = null

        } = opciones;


        // CONFIGURAR PETICIÓN

        const configuracion = {

            method,

            headers: {

                Accept: 'application/json'

            },

            credentials: 'same-origin',

            cache: 'no-store'

        };


        // INCORPORAR CUERPO SI CORRESPONDE

        if (body !== undefined) {

            configuracion.headers['Content-Type'] =
                'application/json';

            configuracion.body =
                JSON.stringify(body);

        }


        // REALIZAR PETICIÓN

        const response = await fetch(
            url,
            configuracion
        );


        // SESIÓN NO VÁLIDA

        if (response.status === 401) {

            estado.redirigiendo = true;

            window.location.replace('/login.html');

            const error = new Error(
                'La sesión ha expirado.'
            );

            error.status = 401;

            error.respuestaHTTPConfirmada = true;

            throw error;

        }


        // COMPROBAR RESPUESTA HTTP

        if (!response.ok) {

            let mensaje =
                'No se ha podido completar la solicitud.';

            try {

                const data = await response.json();

                if (textoValido(data?.message)) {

                    mensaje = data.message;

                } else if (textoValido(data?.error)) {

                    mensaje = data.error;

                }

            } catch {

                // CONSERVAR MENSAJE GENÉRICO

            }

            const error = new Error(mensaje);

            error.status = response.status;

            error.respuestaHTTPConfirmada = true;

            throw error;

        }


        // COMPROBAR CÓDIGO HTTP ESPERADO

        if (

            estadoEsperado !== null &&

            response.status !== estadoEsperado

        ) {

            const error = new Error(
                'El servidor ha devuelto un código HTTP inesperado.'
            );

            error.status = response.status;

            error.respuestaHTTPConfirmada = true;

            throw error;

        }


        // OBTENER RESPUESTA JSON

        try {

            return await response.json();

        } catch {

            const error = new Error(
                'El servidor ha devuelto una respuesta no válida.'
            );

            error.status = response.status;

            error.respuestaHTTPConfirmada = true;

            throw error;

        }

    }


    // ========================================
    // CARGAR USUARIO AUTENTICADO
    // ========================================

    async function cargarUsuario() {

        const data = await solicitarJSON(API.usuario);

        const usuario = data?.usuario;

        if (

            !usuario ||

            !idValido(usuario.id) ||

            !idValido(usuario.club_id) ||

            !['admin', 'jugador'].includes(usuario.rol)

        ) {

            throw new Error(
                'Los datos del usuario no son válidos.'
            );

        }

        estado.usuario = usuario;

        return usuario;

    }


    // ========================================
    // VALIDAR RESPUESTA DEL EVENTO
    // ========================================

    function validarRespuestaEvento(data) {

        const evento = data?.evento;

        const jugadores = data?.jugadores_inscritos;

        if (

            !evento ||

            !idValido(evento.id) ||

            evento.id !== estado.eventoId ||

            evento.club_id !== estado.usuario.club_id ||

            !Object.hasOwn(TIPOS_EVENTO, evento.tipo) ||

            !Object.hasOwn(ESTADOS_EVENTO, evento.estado) ||

            !textoValido(evento.titulo_mostrado) ||

            !textoValido(evento.ubicacion) ||

            !fechaHoraValida(evento.fecha_hora) ||

            !idValido(evento.max_participantes) ||

            !Number.isInteger(evento.total_inscritos) ||

            evento.total_inscritos < 0 ||

            evento.total_inscritos >
                evento.max_participantes ||

            evento.plazas_disponibles !==
                evento.max_participantes -
                evento.total_inscritos ||

            typeof evento.inscrito !== 'boolean' ||

            typeof evento.pertenece_equipo !== 'boolean' ||

            typeof evento.puede_inscribirse !== 'boolean' ||

            typeof evento.puede_cancelar_inscripcion !== 'boolean' ||

            typeof evento.puede_gestionar_inscripciones !== 'boolean' ||

            typeof evento.puede_editar !== 'boolean' ||

            typeof evento.puede_eliminar !== 'boolean' ||

            (
                evento.observaciones !== null &&
                typeof evento.observaciones !== 'string'
            ) ||

            !Array.isArray(evento.equipos) ||

            evento.equipos.length === 0 ||

            !Array.isArray(jugadores) ||

            jugadores.length !== evento.total_inscritos

        ) {

            throw new Error(
                'Los datos del evento no son válidos.'
            );

        }


        // VALIDAR EQUIPOS

        const equiposValidos = evento.equipos.every(
            equipo => (

                equipo &&

                idValido(equipo.id) &&

                textoValido(equipo.nombre)

            )
        );

        if (!equiposValidos) {

            throw new Error(
                'Los equipos del evento no son válidos.'
            );

        }


        // VALIDAR JUGADORES INSCRITOS

        const jugadoresValidos = jugadores.every(
            jugador => (

                jugador &&

                idValido(jugador.id) &&

                textoValido(jugador.nombre) &&

                (
                    jugador.apodo === null ||

                    typeof jugador.apodo === 'string'
                ) &&

                fechaHoraValida(
                    jugador.fecha_inscripcion
                )

            )
        );

        if (!jugadoresValidos) {

            throw new Error(
                'Los jugadores inscritos no son válidos.'
            );

        }


        // COMPROBAR DUPLICADOS

        const idsJugadores = jugadores.map(
            jugador => jugador.id
        );

        if (

            new Set(idsJugadores).size !==
            idsJugadores.length

        ) {

            throw new Error(
                'Existen jugadores inscritos duplicados.'
            );

        }


        // COMPROBAR INSCRIPCIÓN DEL USUARIO

        const usuarioInscrito = jugadores.some(
            jugador => jugador.id === estado.usuario.id
        );

        if (usuarioInscrito !== evento.inscrito) {

            throw new Error(
                'Los datos de inscripción no son coherentes.'
            );

        }

        return {

            evento,

            jugadores

        };

    }

    // ========================================
    // VALIDAR RESPUESTA DE INSCRIPCIÓN
    // ========================================

    function validarRespuestaInscripcion(data) {

        const evento = data?.evento;

        if (

            !textoValido(data?.message) ||

            !evento ||

            evento.id !== estado.eventoId ||

            evento.club_id !== estado.usuario.club_id ||

            evento.tipo !== 'entrenamiento' ||

            evento.inscrito !== true ||

            evento.puede_inscribirse !== false ||

            !idValido(evento.max_participantes) ||

            !Number.isInteger(evento.total_inscritos) ||

            evento.total_inscritos < 1 ||

            evento.total_inscritos >
                evento.max_participantes ||

            evento.plazas_disponibles !==
                evento.max_participantes -
                evento.total_inscritos

        ) {

            throw new Error(
                'La respuesta de inscripción no es válida.'
            );

        }

        return evento;

    }

    // ========================================
    // VALIDAR RESPUESTA DE CANCELACIÓN
    // ========================================

    function validarRespuestaCancelacion(data) {

        const evento = data?.evento;

        if (

            !textoValido(data?.message) ||

            !evento ||

            evento.id !== estado.eventoId ||

            evento.club_id !== estado.usuario.club_id ||

            evento.tipo !== 'entrenamiento' ||

            evento.inscrito !== false ||

            evento.puede_cancelar_inscripcion !== false ||

            typeof evento.puede_inscribirse !== 'boolean' ||

            !Number.isInteger(evento.max_participantes) ||

            evento.max_participantes <= 0 ||

            !Number.isInteger(evento.total_inscritos) ||

            evento.total_inscritos < 0 ||

            evento.total_inscritos > evento.max_participantes ||

            evento.plazas_disponibles !==
                evento.max_participantes - evento.total_inscritos

        ) {

            throw new Error(
                'La respuesta de cancelación no es válida.'
            );

        }

        return evento;

    }

    // ========================================
    // VALIDAR RESPUESTA DE ELIMINACIÓN
    // DE PARTICIPANTE
    // ========================================

    function validarRespuestaEliminacionParticipante(
        data,
        usuarioId
    ) {

        const evento = data?.evento;

        if (

            !textoValido(data?.message) ||

            !idValido(usuarioId) ||

            usuarioId === estado.usuario.id ||

            data.usuario_id !== usuarioId ||

            !evento ||

            evento.id !== estado.eventoId ||

            evento.club_id !== estado.usuario.club_id ||

            evento.tipo !== 'entrenamiento' ||

            typeof evento.inscrito !== 'boolean' ||

            !idValido(evento.max_participantes) ||

            !Number.isInteger(evento.total_inscritos) ||

            evento.total_inscritos < 0 ||

            evento.total_inscritos >
                evento.max_participantes ||

            evento.plazas_disponibles !==
                evento.max_participantes -
                evento.total_inscritos

        ) {

            throw new Error(
                'La respuesta de eliminación del participante no es válida.'
            );

        }

        return evento;

    }

    // ========================================
    // FORMATEAR FECHA Y HORA
    // ========================================

    function formatearFecha(fechaHora) {

        const fecha = new Date(fechaHora);

        const texto = new Intl.DateTimeFormat(
            'es-ES',
            {

                timeZone: ZONA_HORARIA,

                dateStyle: 'full'

            }
        ).format(fecha);

        return texto.charAt(0).toUpperCase() +
            texto.slice(1);

    }


    function formatearHora(fechaHora) {

        return new Intl.DateTimeFormat(
            'es-ES',
            {

                timeZone: ZONA_HORARIA,

                hour: '2-digit',

                minute: '2-digit',

                hourCycle: 'h23'

            }
        ).format(new Date(fechaHora));

    }


    // ========================================
    // CREAR ELEMENTOS
    // ========================================

    function crearElemento(
        etiqueta,
        clase = '',
        texto = null
    ) {

        const elemento = document.createElement(
            etiqueta
        );

        if (clase) {

            elemento.className = clase;

        }

        if (texto !== null) {

            elemento.textContent = texto;

        }

        return elemento;

    }

    // ========================================
    // MENSAJES DE OPERACIONES
    // ========================================

    function mostrarMensajeOperacion(tipo, mensaje) {

        if (

            !TIPOS_MENSAJE_OPERACION.includes(tipo) ||

            !textoValido(mensaje)

        ) {

            return;

        }


        // ACTUALIZAR ESTILO

        elementos.operacionMensaje.classList.remove(
            ...TIPOS_MENSAJE_OPERACION
        );

        elementos.operacionMensaje.classList.add(
            tipo
        );


        // ACTUALIZAR MENSAJE

        elementos.operacionTexto.textContent =
            mensaje;

        elementos.operacionMensaje.hidden = false;


        // ANUNCIO ACCESIBLE

        elementos.operacionAnuncio.textContent =
            mensaje;

    }


    function ocultarMensajeOperacion() {

        elementos.operacionMensaje.hidden = true;

        elementos.operacionMensaje.classList.remove(
            ...TIPOS_MENSAJE_OPERACION
        );

        elementos.operacionTexto.textContent = '';

        elementos.operacionAnuncio.textContent = '';

    }

    // ========================================
    // CONTROL DE OPERACIONES
    // ========================================

    function accionesBloqueadas() {

        return (

            estado.cargando ||

            estado.redirigiendo ||

            estado.operacionEnCurso !== null ||

            estado.resultadoOperacionPendiente ||

            !estado.evento ||

            elementos.ficha.hidden

        );

    }


    // ========================================
    // ACTUALIZAR BLOQUEO DE ACCIONES
    // ========================================

    function actualizarBloqueoAcciones() {

        const bloqueadas = accionesBloqueadas();

        const evento = estado.evento;


        // ACCIONES DE GESTIÓN

        elementos.editar.disabled =

            bloqueadas ||

            !OPERACIONES_HABILITADAS.editar ||

            !evento?.puede_editar;


        elementos.eliminar.disabled =

            bloqueadas ||

            !OPERACIONES_HABILITADAS.eliminar ||

            !evento?.puede_eliminar;


        // ACCIONES DE INSCRIPCIÓN

        elementos.inscribirme.disabled =

            bloqueadas ||

            !OPERACIONES_HABILITADAS.inscribirme ||

            !evento?.puede_inscribirse;


        elementos.cancelarInscripcion.disabled =

            bloqueadas ||

            !OPERACIONES_HABILITADAS.cancelarInscripcion ||

            !evento?.puede_cancelar_inscripcion;


        // ELIMINACIÓN INDIVIDUAL DE PARTICIPANTES

        const botonesParticipantes =
            elementos.participantesLista.querySelectorAll(
                '.evento-participante-eliminar'
            );

        botonesParticipantes.forEach(boton => {

            boton.disabled =

                bloqueadas ||

                !OPERACIONES_HABILITADAS.eliminarParticipante ||

                !evento?.puede_gestionar_inscripciones ||

                Number(boton.dataset.usuarioId) ===
                    estado.usuario?.id;

        });

        actualizarTextoInscripcion();
        actualizarTextoCancelacion();

        // ESTADO ACCESIBLE DE CARGA

        elementos.pageContent.setAttribute(

            'aria-busy',

            String(

                estado.cargando ||

                estado.operacionEnCurso !== null

            )

        );

    }

    // ========================================
    // ACTUALIZAR TEXTO DE INSCRIPCIÓN
    // ========================================

    function actualizarTextoInscripcion() {

        const boton = elementos.inscribirme;

        const texto =
            estado.operacionEnCurso === 'inscribirme'

                ? 'Inscribiendo...'

                : 'Inscribirme';


        // LOCALIZAR NODO DE TEXTO DEL BOTÓN

        const nodoTexto = Array.from(
            boton.childNodes
        ).find(nodo =>

            nodo.nodeType === Node.TEXT_NODE &&

            nodo.textContent.trim().length > 0

        );


        // ACTUALIZAR SIN ELIMINAR EL ICONO SVG

        if (nodoTexto) {

            nodoTexto.textContent = ` ${texto}`;

        } else {

            boton.appendChild(
                document.createTextNode(` ${texto}`)
            );

        }

    }

    // ========================================
    // ACTUALIZAR TEXTO DE CANCELACIÓN
    // ========================================

    function actualizarTextoCancelacion() {

        const texto =

            estado.operacionEnCurso === 'cancelarInscripcion'

                ? 'Cancelando...'

                : 'Cancelar inscripción';


        const nodoTexto = Array.from(

            elementos.cancelarInscripcion.childNodes

        ).find(

            nodo =>

                nodo.nodeType === Node.TEXT_NODE &&

                nodo.textContent.trim() !== ''

        );


        if (nodoTexto) {

            nodoTexto.textContent = ` ${texto}`;

        } else {

            elementos.cancelarInscripcion.appendChild(

                document.createTextNode(` ${texto}`)

            );

        }

    }

    // ========================================
    // INICIAR OPERACIÓN
    // ========================================

    function iniciarOperacion(operacion) {

        if (

            accionesBloqueadas() ||

            !Object.hasOwn(
                OPERACIONES_HABILITADAS,
                operacion
            ) ||

            !OPERACIONES_HABILITADAS[operacion]

        ) {

            return false;

        }

        estado.operacionEnCurso = operacion;

        ocultarMensajeOperacion();

        actualizarBloqueoAcciones();

        return true;

    }


    // ========================================
    // FINALIZAR OPERACIÓN
    // ========================================

    function finalizarOperacion() {

        estado.operacionEnCurso = null;

        actualizarBloqueoAcciones();

    }

    // ========================================
    // RENDERIZAR ACCIONES DE GESTIÓN
    // ========================================

    function renderizarAccionesGestion(evento) {

        elementos.editar.hidden =
            !evento.puede_editar;

        elementos.eliminar.hidden =
            !evento.puede_eliminar;


        // MOSTRAR CONTENEDOR SI EXISTEN ACCIONES

        elementos.accionesGestion.hidden =

            !evento.puede_editar &&

            !evento.puede_eliminar;

    }

    // ========================================
    // RENDERIZAR ACCIONES DE INSCRIPCIÓN
    // ========================================

    function renderizarAccionesInscripcion(evento) {

        elementos.inscribirme.hidden =
            !evento.puede_inscribirse;

        elementos.cancelarInscripcion.hidden =
            !evento.puede_cancelar_inscripcion;

        // DETERMINAR AVISO DE INSCRIPCIÓN

        let aviso = '';

        if (

            evento.tipo === 'entrenamiento' &&

            evento.estado !== 'realizado' &&

            !evento.puede_inscribirse &&

            !evento.puede_cancelar_inscripcion

        ) {

            if (!evento.pertenece_equipo) {

                aviso =
                    'No perteneces a ninguno de los equipos de este evento.';

            } else if (

                !evento.inscrito &&

                evento.plazas_disponibles === 0

            ) {

                aviso = 'Evento completo';

            }

        }


        // MOSTRAR AVISO

        elementos.inscripcionAviso.textContent =
            aviso;

        elementos.inscripcionAviso.hidden =
            !aviso;


        // MOSTRAR CONTENEDOR SI EXISTEN ACCIONES O AVISOS

        elementos.accionesInscripcion.hidden =

            !evento.puede_inscribirse &&

            !evento.puede_cancelar_inscripcion &&

            !aviso;

    }

    // ========================================
    // RENDERIZAR EQUIPOS
    // ========================================

    function renderizarEquipos(equipos) {

        elementos.equipos.replaceChildren();

        const fragmento = document.createDocumentFragment();

        equipos.forEach(equipo => {

            const elemento = crearElemento(

                'li',

                '',

                equipo.nombre

            );

            fragmento.appendChild(elemento);

        });

        elementos.equipos.appendChild(fragmento);

    }


    // ========================================
    // OBTENER INICIALES
    // ========================================

    function obtenerIniciales(nombre) {

        return nombre.trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(palabra => palabra.charAt(0))
            .join('')
            .toUpperCase();

    }

    // ========================================
    // CREAR BOTÓN DE ELIMINAR PARTICIPANTE
    // ========================================

    function crearBotonEliminarParticipante(jugador) {

        const boton = crearElemento(

            'button',

            'evento-participante-eliminar'

        );

        boton.type = 'button';

        boton.disabled = true;

        boton.dataset.usuarioId =
            String(jugador.id);


        // ACCESIBILIDAD

        const descripcion =
            `Eliminar inscripción de ${jugador.nombre}`;

        boton.setAttribute(
            'aria-label',
            descripcion
        );

        boton.title = descripcion;


        // CREAR ICONO SVG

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


        // SILUETA DEL USUARIO

        const cuerpo = document.createElementNS(
            namespace,
            'path'
        );

        cuerpo.setAttribute(
            'd',
            'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'
        );


        // CABEZA

        const cabeza = document.createElementNS(
            namespace,
            'circle'
        );

        cabeza.setAttribute('cx', '9');

        cabeza.setAttribute('cy', '7');

        cabeza.setAttribute('r', '4');


        // SIGNO MENOS

        const menos = document.createElementNS(
            namespace,
            'path'
        );

        menos.setAttribute(
            'd',
            'M16 11h6'
        );


        // CONSTRUIR ICONO

        svg.append(

            cuerpo,

            cabeza,

            menos

        );

        boton.appendChild(svg);

        return boton;

    }

    // ========================================
    // RENDERIZAR PARTICIPANTES
    // ========================================

    function renderizarParticipantes(evento, jugadores) {

        elementos.participantesLista.replaceChildren();

        elementos.participantesVacio.hidden =
            jugadores.length > 0;

        const fragmento = document.createDocumentFragment();

        jugadores.forEach(jugador => {

            const elemento = crearElemento(

                'li',

                'evento-participante'

            );

            const avatar = crearElemento(

                'span',

                'evento-participante-avatar',

                obtenerIniciales(jugador.nombre)

            );

            avatar.setAttribute(
                'aria-hidden',
                'true'
            );

            const nombre = crearElemento(

                'span',

                'evento-participante-nombre',

                jugador.nombre

            );

            elemento.append(

                avatar,

                nombre

            );


            // ACCIÓN DE ELIMINAR INSCRIPCIÓN

            if (

                evento.puede_gestionar_inscripciones &&

                jugador.id !== estado.usuario.id

            ) {

                const boton =
                    crearBotonEliminarParticipante(jugador);

                elemento.appendChild(boton);

            }


            fragmento.appendChild(elemento);

        });

        elementos.participantesLista.appendChild(
            fragmento
        );

    }


    // ========================================
    // RENDERIZAR OCUPACIÓN
    // ========================================

    function renderizarOcupacion(evento) {

        const inscritos = evento.total_inscritos;

        const maximo = evento.max_participantes;

        const plazas = evento.plazas_disponibles;

        const porcentaje = Math.max(

            0,

            Math.min(

                100,

                inscritos / maximo * 100

            )

        );

        elementos.participantesTotal.textContent =
            `${inscritos}/${maximo}`;

        elementos.ocupacionProgreso.style.width =
            `${porcentaje}%`;

        elementos.ocupacion.setAttribute(

            'aria-valuemax',

            String(maximo)

        );

        elementos.ocupacion.setAttribute(

            'aria-valuenow',

            String(inscritos)

        );

        elementos.ocupacion.setAttribute(

            'aria-valuetext',

            `${inscritos} de ${maximo} participantes`

        );

        elementos.ocupacion.classList.toggle(

            'realizado',

            evento.estado === 'realizado'

        );


        // TEXTO DE PLAZAS

        if (evento.estado === 'realizado') {

            elementos.plazas.textContent =
                'Evento finalizado';

        } else if (plazas === 0) {

            elementos.plazas.textContent =
                'Sin plazas disponibles';

        } else if (plazas === 1) {

            elementos.plazas.textContent =
                '1 plaza disponible';

        } else {

            elementos.plazas.textContent =
                `${plazas} plazas disponibles`;

        }


        // INSCRIPCIÓN DEL USUARIO

        elementos.inscrito.hidden =
            !evento.inscrito;

        elementos.inscrito.textContent =
            evento.inscrito

                ? evento.estado === 'realizado'

                    ? 'Estabas inscrito'

                    : 'Estás inscrito'

                : '';

    }


    // ========================================
    // RENDERIZAR OBSERVACIONES
    // ========================================

    function renderizarObservaciones(evento) {

        const observaciones =
            evento.observaciones?.trim() || '';

        elementos.observaciones.textContent =
            observaciones;

        elementos.observacionesBloque.hidden =
            !observaciones;

    }


    // ========================================
    // RENDERIZAR FICHA COMPLETA
    // ========================================

    function renderizarEvento() {

        const evento = estado.evento;

        elementos.tipo.textContent =
            TIPOS_EVENTO[evento.tipo];

        elementos.titulo.textContent =
            evento.titulo_mostrado;

        elementos.estado.textContent =
            ESTADOS_EVENTO[evento.estado];

        elementos.estado.className =
            `evento-estado ${evento.estado}`;

        elementos.fecha.textContent =
            formatearFecha(evento.fecha_hora);

        elementos.hora.textContent =
            formatearHora(evento.fecha_hora);

        elementos.ubicacion.textContent =
            evento.ubicacion;

        renderizarEquipos(evento.equipos);

        renderizarAccionesGestion(evento);

        renderizarOcupacion(evento);

        renderizarParticipantes(
            
            evento,
            
            estado.jugadoresInscritos

        );

        renderizarAccionesInscripcion(evento);

        renderizarObservaciones(evento);

        actualizarBloqueoAcciones();

        document.title =
            `${evento.titulo_mostrado} | Padel Roster`;

    }


    // ========================================
    // MOSTRAR ERROR DEL EVENTO
    // ========================================

    function mostrarErrorEvento(error) {

        elementos.ficha.hidden = true;

        elementos.error.hidden = false;

        if (

            error.status === 404 ||

            error.status === 403

        ) {

            elementos.errorTexto.textContent =
                'El evento no existe o no está disponible.';

            elementos.reintentar.hidden = true;

        } else {

            elementos.errorTexto.textContent =
                'No se han podido cargar los datos del evento.';

            elementos.reintentar.hidden = false;

        }

    }


    // ========================================
    // CARGAR EVENTO
    // ========================================

    async function cargarEvento() {

        if (

            estado.cargando ||

            estado.redirigiendo

        ) {

            return false;

        }

        estado.cargando = true;

        estado.evento = null;

        estado.jugadoresInscritos = [];

        elementos.ficha.hidden = true;

        elementos.error.hidden = true;

        elementos.cargando.hidden = false;

        elementos.reintentar.disabled = true;

        actualizarBloqueoAcciones();

        try {

            const data = await solicitarJSON(

                `${API.eventos}/${estado.eventoId}`

            );

            const resultado =
                validarRespuestaEvento(data);

            estado.evento = resultado.evento;

            estado.jugadoresInscritos =
                resultado.jugadores;

            renderizarEvento();

            elementos.ficha.hidden = false;

            return true;

        } catch (error) {

            if (!estado.redirigiendo) {

                console.error(
                    'Error al cargar el evento:',
                    error
                );

                mostrarErrorEvento(error);

            }

            return false;

        } finally {

            estado.cargando = false;

            elementos.cargando.hidden = true;

            elementos.reintentar.disabled =
                estado.redirigiendo;

            actualizarBloqueoAcciones();

        }

    }

    // ========================================
    // CONFIGURAR REGRESO AL CALENDARIO
    // ========================================

    function configurarRegresoCalendario() {

        elementos.volver.href = '/calendario';

        try {

            const clave =
                `padel-roster:calendario:filtros:${
                    estado.usuario.club_id
                }:${
                    estado.usuario.id
                }`;

            const datosGuardados =
                sessionStorage.getItem(clave);

            if (!datosGuardados) {

                return;

            }

            const datos = JSON.parse(datosGuardados);

            if (

                !datos ||

                datos.eventoId !== estado.eventoId ||

                !datos.filtros

            ) {

                return;

            }

            const parametros = new URLSearchParams({

                regreso: String(estado.eventoId)

            });

            elementos.volver.href =
                `/calendario?${parametros.toString()}`;

        } catch (error) {

            console.warn(
                'No se ha podido configurar el regreso:',
                error
            );

        }

    }

    // ========================================
    // CLASIFICAR ERRORES DE OPERACIONES
    // ========================================

    function esRechazoConfirmado(error) {

        return (

            error?.respuestaHTTPConfirmada === true &&

            [400, 403, 404, 409].includes(
                error.status
            )

        );

    }

    // ========================================
    // REGISTRAR RECUPERACIÓN PENDIENTE
    // ========================================

    function registrarRecuperacionOperacion(
        operacion,
        resultado,
        mensaje,
        usuarioId = null
    ) {

        estado.recuperacionOperacion = {

            operacion,

            resultado,

            mensaje,

            usuarioId

        };

        estado.resultadoOperacionPendiente = true;

        actualizarBloqueoAcciones();

    }

    // ========================================
    // RECUPERAR FICHA TRAS UNA OPERACIÓN
    // ========================================

    async function recuperarFichaTrasOperacion() {

        const recuperacion =
            estado.recuperacionOperacion;

        if (
            !recuperacion ||
            estado.cargando ||
            estado.redirigiendo
        ) {

            return false;

        }


        // ACTUALIZAR DATOS DEL EVENTO

        const actualizado = await cargarEvento();

        if (estado.redirigiendo) {

            return false;

        }


        // ERROR DURANTE LA ACTUALIZACIÓN

        if (!actualizado) {

            estado.resultadoOperacionPendiente = true;

            elementos.errorTexto.textContent =
                `${recuperacion.mensaje} ` +
                'No se han podido actualizar los datos del evento.';

            actualizarBloqueoAcciones();

            return false;

        }


        // DETERMINAR MENSAJE FINAL

        let tipo = 'aviso';

        let mensaje = recuperacion.mensaje;


        // INSCRIPCIÓN PROPIA

        if (recuperacion.operacion === 'inscribirme') {

            if (recuperacion.resultado === 'confirmado') {

                if (estado.evento.inscrito) {

                    tipo = 'exito';

                } else {

                    mensaje +=
                        ' Tu estado de inscripción ha cambiado posteriormente.';

                }

            } else if (
                recuperacion.resultado === 'rechazado'
            ) {

                tipo = 'error';

            } else {

                mensaje += estado.evento.inscrito

                    ? ' Actualmente estás inscrito en el entrenamiento.'

                    : ' Actualmente no estás inscrito en el entrenamiento.';

            }

        }


        // CANCELACIÓN DE INSCRIPCIÓN PROPIA

        else if (
            recuperacion.operacion === 'cancelarInscripcion'
        ) {

            if (recuperacion.resultado === 'confirmado') {

                if (!estado.evento.inscrito) {

                    tipo = 'exito';

                } else {

                    mensaje +=
                        ' Tu estado de inscripción ha cambiado posteriormente.';

                }

            } else if (
                recuperacion.resultado === 'rechazado'
            ) {

                tipo = 'error';

            } else {

                mensaje += estado.evento.inscrito

                    ? ' Actualmente estás inscrito en el entrenamiento.'

                    : ' Actualmente no estás inscrito en el entrenamiento.';

            }

        }

        else if (
            recuperacion.operacion === 'eliminarParticipante'
        ) {

            // COMPROBAR ESTADO ACTUAL DEL PARTICIPANTE

            const jugadorInscrito =
                estado.jugadoresInscritos.some(

                    jugador =>
                        jugador.id === recuperacion.usuarioId

                );


            // ELIMINACIÓN CONFIRMADA

            if (recuperacion.resultado === 'confirmado') {

                if (!jugadorInscrito) {

                    tipo = 'exito';

                } else {

                    tipo = 'aviso';

                    mensaje +=
                        ' El jugador vuelve a aparecer inscrito en el entrenamiento.';

                }

            } else if (
                recuperacion.resultado === 'rechazado'
            ) {

                // ELIMINACIÓN RECHAZADA

                tipo = 'error';

            } else {

                // RESULTADO INCIERTO

                tipo = 'aviso';

                if (jugadorInscrito) {

                    mensaje +=
                        ' Actualmente, el jugador sigue inscrito en el entrenamiento.';

                } else {

                    mensaje +=
                        ' Actualmente, el jugador no está inscrito en el entrenamiento.';

                }

            }

        }

        // LIMPIAR RECUPERACIÓN PENDIENTE

        estado.recuperacionOperacion = null;

        estado.resultadoOperacionPendiente = false;

        // MOSTRAR RESULTADO

        mostrarMensajeOperacion(tipo, mensaje);

        actualizarBloqueoAcciones();

        return true;

    }

    // ========================================
    // INSCRIBIR USUARIO EN EL EVENTO
    // ========================================

    async function inscribirEvento() {

        // COMPROBAR PERMISO DE INSCRIPCIÓN

        if (

            !estado.evento?.puede_inscribirse ||

            !iniciarOperacion('inscribirme')

        ) {

            return;

        }


        try {

            mostrarMensajeOperacion(

                'proceso',

                'Realizando inscripción...'

            );


            // REALIZAR INSCRIPCIÓN

            try {

                const data = await solicitarJSON(

                    `${API.eventos}/${estado.eventoId}/inscripciones`,

                    {

                        method: 'POST',

                        estadoEsperado: 201

                    }

                );


                // VALIDAR RESPUESTA

                validarRespuestaInscripcion(data);


                // REGISTRAR INSCRIPCIÓN CONFIRMADA

                registrarRecuperacionOperacion(

                    'inscribirme',

                    'confirmado',

                    data.message

                );

            } catch (error) {

                if (estado.redirigiendo) {

                    return;

                }


                // RECHAZO CONFIRMADO

                if (esRechazoConfirmado(error)) {

                    registrarRecuperacionOperacion(

                        'inscribirme',

                        'rechazado',

                        error.message

                    );

                } else {

                    // RESULTADO INCIERTO

                    console.error(

                        'Error al inscribir al usuario:',

                        error

                    );

                    registrarRecuperacionOperacion(

                        'inscribirme',

                        'incierto',

                        'No se ha podido confirmar el resultado de la inscripción.'

                    );

                }

            }


            // ACTUALIZAR FICHA Y RESOLVER RESULTADO

            await recuperarFichaTrasOperacion();

        } finally {

            finalizarOperacion();

        }

    }

    // ========================================
    // CANCELAR INSCRIPCIÓN PROPIA
    // ========================================

    async function cancelarInscripcionEvento() {

        // COMPROBAR PERMISO DE CANCELACIÓN

        if (

            !estado.evento?.puede_cancelar_inscripcion ||

            !iniciarOperacion('cancelarInscripcion')

        ) {

            return;

        }


        try {

            mostrarMensajeOperacion(

                'proceso',

                'Cancelando inscripción...'

            );


            // REALIZAR CANCELACIÓN

            try {

                const data = await solicitarJSON(

                    `${API.eventos}/${estado.eventoId}/inscripciones`,

                    {

                        method: 'DELETE',

                        estadoEsperado: 200

                    }

                );


                // VALIDAR RESPUESTA

                validarRespuestaCancelacion(data);


                // REGISTRAR CANCELACIÓN CONFIRMADA

                registrarRecuperacionOperacion(

                    'cancelarInscripcion',

                    'confirmado',

                    data.message

                );

            } catch (error) {

                if (estado.redirigiendo) {

                    return;

                }


                // RECHAZO CONFIRMADO

                if (esRechazoConfirmado(error)) {

                    registrarRecuperacionOperacion(

                        'cancelarInscripcion',

                        'rechazado',

                        error.message

                    );

                } else {

                    // RESULTADO INCIERTO

                    console.error(

                        'Error al cancelar la inscripción:',

                        error

                    );

                    registrarRecuperacionOperacion(

                        'cancelarInscripcion',

                        'incierto',

                        'No se ha podido confirmar el resultado de la cancelación.'

                    );

                }

            }


            // ACTUALIZAR FICHA Y RESOLVER RESULTADO

            await recuperarFichaTrasOperacion();

        } finally {

            finalizarOperacion();

        }

    }

    // ========================================
    // SOLICITAR CONFIRMACIÓN DE CANCELACIÓN
    // ========================================

    function solicitarCancelacionInscripcion() {

        if (

            accionesBloqueadas() ||

            !OPERACIONES_HABILITADAS.cancelarInscripcion ||

            !estado.evento?.puede_cancelar_inscripcion

        ) {

            return;

        }


        abrirConfirmacion({

            titulo: 'Cancelar inscripción',

            texto:
                '¿Seguro que quieres cancelar tu inscripción en este entrenamiento?',

            aviso:
                'Tu plaza quedará disponible para otros jugadores. ' +
                'Podrás volver a inscribirte si quedan plazas disponibles ' +
                'y el entrenamiento no ha comenzado.',

            textoAceptar: 'Confirmar cancelación',

            accion: cancelarInscripcionEvento

        });

    }

    // ========================================
    // ELIMINAR INSCRIPCIÓN DE OTRO PARTICIPANTE
    // ========================================

    async function eliminarInscripcionParticipante(usuarioId) {

        // COMPROBAR IDENTIFICADOR Y PERMISOS

        if (

            !idValido(usuarioId) ||

            usuarioId === estado.usuario.id ||

            !estado.evento?.puede_gestionar_inscripciones

        ) {

            return;

        }


        // COMPROBAR QUE EL JUGADOR SIGUE INSCRITO

        const jugadorInscrito =
            estado.jugadoresInscritos.some(

                jugador => jugador.id === usuarioId

            );

        if (!jugadorInscrito) {

            return;

        }


        // INICIAR OPERACIÓN

        if (!iniciarOperacion('eliminarParticipante')) {

            return;

        }


        try {

            mostrarMensajeOperacion(

                'proceso',

                'Eliminando inscripción del jugador...'

            );


            // REALIZAR ELIMINACIÓN

            try {

                const data = await solicitarJSON(

                    `${API.eventos}/${estado.eventoId}/inscripciones/${usuarioId}`,

                    {

                        method: 'DELETE',

                        estadoEsperado: 200

                    }

                );


                // VALIDAR RESPUESTA

                validarRespuestaEliminacionParticipante(

                    data,

                    usuarioId

                );


                // REGISTRAR ELIMINACIÓN CONFIRMADA

                registrarRecuperacionOperacion(

                    'eliminarParticipante',

                    'confirmado',

                    data.message,

                    usuarioId

                );

            } catch (error) {

                if (estado.redirigiendo) {

                    return;

                }


                // RECHAZO CONFIRMADO

                if (esRechazoConfirmado(error)) {

                    registrarRecuperacionOperacion(

                        'eliminarParticipante',

                        'rechazado',

                        error.message,

                        usuarioId

                    );

                } else {

                    // RESULTADO INCIERTO

                    console.error(

                        'Error al eliminar la inscripción del participante:',

                        error

                    );

                    registrarRecuperacionOperacion(

                        'eliminarParticipante',

                        'incierto',

                        'No se ha podido confirmar el resultado de la eliminación de la inscripción.',

                        usuarioId

                    );

                }

            }


            // ACTUALIZAR FICHA Y RESOLVER RESULTADO

            await recuperarFichaTrasOperacion();

        } finally {

            finalizarOperacion();

        }

    }

    // ========================================
    // SOLICITAR ELIMINACIÓN DE PARTICIPANTE
    // ========================================

    function solicitarEliminacionParticipante(usuarioId) {

        // COMPROBAR DISPONIBILIDAD Y PERMISOS

        if (

            accionesBloqueadas() ||

            !OPERACIONES_HABILITADAS.eliminarParticipante ||

            !estado.evento?.puede_gestionar_inscripciones ||

            !idValido(usuarioId) ||

            usuarioId === estado.usuario.id

        ) {

            return;

        }


        // LOCALIZAR PARTICIPANTE

        const jugador = estado.jugadoresInscritos.find(

            participante => participante.id === usuarioId

        );

        if (!jugador) {

            return;

        }


        // SOLICITAR CONFIRMACIÓN

        abrirConfirmacion({

            titulo: 'Eliminar inscripción',

            texto:
                `¿Seguro que quieres eliminar la inscripción de ${jugador.nombre} en este entrenamiento?`,

            aviso:
                'Su plaza quedará disponible para otros jugadores. ' +
                'El jugador podrá volver a inscribirse si cumple los requisitos.',

            textoAceptar: 'Eliminar inscripción',

            accion: () => eliminarInscripcionParticipante(usuarioId)

        });

    }

    // ========================================
    // REINTENTAR CARGA DEL EVENTO
    // ========================================

    async function reintentarCargaEvento() {

        if (

            estado.cargando ||

            estado.redirigiendo ||

            estado.operacionEnCurso !== null

        ) {

            return;

        }


        // RECUPERACIÓN DE OPERACIÓN PENDIENTE

        if (estado.recuperacionOperacion) {

            await recuperarFichaTrasOperacion();

            return;

        }


        // CONSULTA NORMAL

        await cargarEvento();

    }

    // ========================================
    // LIMPIAR CONFIRMACIÓN
    // ========================================

    function limpiarConfirmacion(
        restaurarFoco = true
    ) {

        const confirmacion = estado.confirmacion;

        if (!confirmacion) {

            return;

        }


        // LIMPIAR ESTADO

        estado.confirmacion = null;


        // RESTAURAR DESPLAZAMIENTO

        document.body.style.overflow =
            confirmacion.overflowAnterior;


        // RESTABLECER CONTENIDO

        elementos.confirmacionTitulo.textContent =
            'Confirmar acción';

        elementos.confirmacionTexto.textContent = '';

        elementos.confirmacionAviso.textContent = '';

        elementos.confirmacionAviso.hidden = true;

        elementos.confirmacionAceptar.textContent =
            'Confirmar';

        elementos.confirmacionAceptar.disabled = true;


        // RESTAURAR FOCO

        const origen = confirmacion.elementoOrigen;

        if (

            restaurarFoco &&

            origen instanceof HTMLElement &&

            origen.isConnected &&

            !origen.matches(':disabled') &&

            origen.getClientRects().length > 0

        ) {

            origen.focus({
                preventScroll: true
            });

        }

    }

    // ========================================
    // ABRIR CONFIRMACIÓN
    // ========================================

    function abrirConfirmacion({

        titulo,

        texto,

        aviso = '',

        textoAceptar = 'Confirmar',

        accion

    } = {}) {

        // COMPROBAR DISPONIBILIDAD

        if (

            accionesBloqueadas() ||

            estado.confirmacion !== null ||

            elementos.confirmacion.open

        ) {

            return false;

        }


        // VALIDAR CONFIGURACIÓN

        if (

            !textoValido(titulo) ||

            !textoValido(texto) ||

            !textoValido(textoAceptar) ||

            typeof aviso !== 'string' ||

            typeof accion !== 'function'

        ) {

            return false;

        }


        // GUARDAR CONTEXTO

        estado.confirmacion = {

            accion,

            elementoOrigen: document.activeElement,

            overflowAnterior:
                document.body.style.overflow

        };


        // CONFIGURAR CONTENIDO

        elementos.confirmacionTitulo.textContent =
            titulo;

        elementos.confirmacionTexto.textContent =
            texto;

        elementos.confirmacionAviso.textContent =
            aviso;

        elementos.confirmacionAviso.hidden =
            !textoValido(aviso);

        elementos.confirmacionAceptar.textContent =
            textoAceptar;

        elementos.confirmacionAceptar.disabled = false;


        // ABRIR VENTANA

        try {

            elementos.confirmacion.showModal();

            document.body.style.overflow = 'hidden';

            elementos.confirmacionVolver.focus({
                preventScroll: true
            });

            return true;

        } catch (error) {

            console.error(
                'Error al abrir la confirmación:',
                error
            );

            if (elementos.confirmacion.open) {

                elementos.confirmacion.close();

            }

            limpiarConfirmacion();

            return false;

        }

    }

    // ========================================
    // CERRAR CONFIRMACIÓN
    // ========================================

    function cerrarConfirmacion() {

        if (elementos.confirmacion.open) {

            elementos.confirmacion.close();

        }

        limpiarConfirmacion();

    }

    // ========================================
    // ACEPTAR CONFIRMACIÓN
    // ========================================

    async function aceptarConfirmacion() {

        // COMPROBAR CONFIRMACIÓN ACTIVA

        if (

            !estado.confirmacion ||

            !elementos.confirmacion.open ||

            elementos.confirmacionAceptar.disabled

        ) {

            return;

        }


        // COMPROBAR DISPONIBILIDAD

        if (accionesBloqueadas()) {

            cerrarConfirmacion();

            return;

        }


        // RECUPERAR ACCIÓN

        const accion = estado.confirmacion.accion;


        // IMPEDIR CONFIRMACIONES DUPLICADAS

        elementos.confirmacionAceptar.disabled = true;


        // CERRAR Y LIMPIAR VENTANA

        cerrarConfirmacion();


        // EJECUTAR ACCIÓN CONFIRMADA

        try {

            await accion();

        } catch (error) {

            console.error(
                'Error al ejecutar la acción confirmada:',
                error
            );

            mostrarMensajeOperacion(

                'error',

                'No se ha podido completar la acción. Consulta el estado actualizado del evento.'

            );

        }

    }

    // ========================================
    // REGISTRAR ACCIONES DE CONFIRMACIÓN
    // ========================================

    function registrarAccionesConfirmacion() {

        // BOTÓN CERRAR

        elementos.confirmacionCerrar.addEventListener(

            'click',

            cerrarConfirmacion

        );


        // BOTÓN VOLVER

        elementos.confirmacionVolver.addEventListener(

            'click',

            cerrarConfirmacion

        );


        // BOTÓN ACEPTAR

        elementos.confirmacionAceptar.addEventListener(

            'click',

            aceptarConfirmacion

        );


        // TECLA ESCAPE

        elementos.confirmacion.addEventListener(

            'cancel',

            (evento) => {

                evento.preventDefault();

                cerrarConfirmacion();

            }

        );


        // CIERRE NATIVO DE SEGURIDAD

        elementos.confirmacion.addEventListener(

            'close',

            () => {

                if (!elementos.confirmacion.open) {

                    limpiarConfirmacion();

                }

            }

        );

    }

    // ========================================
    // REGISTRAR ACCIONES
    // ========================================

    function registrarAcciones() {

        elementos.reintentar.addEventListener(

            'click',

            reintentarCargaEvento

        );


        elementos.inscribirme.addEventListener(

            'click',

            inscribirEvento

        );


        elementos.cancelarInscripcion.addEventListener(

            'click',

            solicitarCancelacionInscripcion

        );


        // ELIMINAR INSCRIPCIÓN DE OTRO PARTICIPANTE

        elementos.participantesLista.addEventListener(

            'click',

            (evento) => {

                const boton = evento.target.closest(

                    '.evento-participante-eliminar'

                );

                if (

                    !boton ||

                    boton.disabled ||

                    !elementos.participantesLista.contains(boton)

                ) {

                    return;

                }


                // RECUPERAR IDENTIFICADOR DEL PARTICIPANTE

                const usuarioId = Number(

                    boton.dataset.usuarioId

                );


                // SOLICITAR CONFIRMACIÓN

                solicitarEliminacionParticipante(usuarioId);

            }

        );


        // VENTANA DE CONFIRMACIÓN

        registrarAccionesConfirmacion();

    }

    // ========================================
    // INICIALIZAR PÁGINA
    // ========================================

    async function inicializarEvento() {

        try {

            comprobarElementos();

            estado.eventoId = obtenerEventoId();

            const usuario = await cargarUsuario();

            inicializarLayout(

                usuario,

                'calendario'

            );

            configurarRegresoCalendario();

            registrarAcciones();

            elementos.pageMessage.hidden = true;

            elementos.pageContent.hidden = false;

            await cargarEvento();

        } catch (error) {

            if (estado.redirigiendo) {

                return;

            }

            console.error(
                'Error al inicializar la ficha del evento:',
                error
            );

            if (elementos.pageContent) {

                elementos.pageContent.hidden = true;

            }

            if (elementos.pageMessage) {

                elementos.pageMessage.textContent =
                    'No se ha podido inicializar la ficha del evento.';

                elementos.pageMessage.classList.add(
                    'error'
                );

                elementos.pageMessage.hidden = false;

            }

        }

    }


    // ========================================
    // INICIO
    // ========================================

    inicializarEvento();

})();