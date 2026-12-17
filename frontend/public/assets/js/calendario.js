(() => {

    'use strict';


    // ========================================
    // CONFIGURACIÓN
    // ========================================

    const API = {

        usuario: '/api/auth/me',
        equipos: '/api/eventos/equipos',
        eventos: '/api/eventos'

    };


    const TIPOS_EVENTO = [

        'todos',
        'entrenamiento',
        'partido',
        'social'

    ];

    const AMBITOS_EVENTO = [
        
        'mis_eventos',

        'todo_club'
    ]


    const ZONA_HORARIA = 'Europe/Madrid';


    // ========================================
    // ESTADO DEL CALENDARIO
    // ========================================

    const estado = {

        usuario: null,

        equiposAutorizados: [],

        puedeCrearEventos: false,

        eventos: [],

        totalEventos: 0,

        filtrosSolicitados: null,

        ambitoSeleccionado: null,

        tipoSeleccionado: 'todos',

        errorEquipos: '',

        filtros: {

            ambito: null,
            tipo: 'todos',
            desde: '',
            hasta: ''

        },

        inicializado: false,

        cargandoEquipos: false,

        cargandoEventos: false,

        guardandoEvento: false,

        camposEventoModificados: new Set(),

        formularioEventoValido: false,

        resultadoCreacionPendiente: false,

        ultimoEventoCreado: null,

        errorCreacionEvento: '',

        confirmacionCreacionEvento: '',

        actualizacionTrasCreacion: false,

        redirigiendo: false

    };


    // ========================================
    // REFERENCIAS AL HTML
    // ========================================

    const elementos = {

        confirmacion:
            document.getElementById('calendarioConfirmacion'),

        confirmacionTexto:
            document.getElementById('calendarioConfirmacionTexto'),

        confirmacionAviso:
            document.getElementById('calendarioConfirmacionAviso'),

        pageMessage:
            document.getElementById('pageMessage'),

        pageContent:
            document.getElementById('pageContent'),

        gestion:
            document.getElementById('calendarioGestion'),

        crearToggle:
            document.getElementById('crearEventoToggle'),

        crearPanel:
            document.getElementById('crearEventoPanel'),

        crearForm:
            document.getElementById('crearEventoForm'),

        crearMensaje:
            document.getElementById('crearEventoMensaje'),

        crearGuardar:
            document.getElementById('crearEventoGuardar'),

        eventoTipo:
            document.getElementById('eventoTipo'),

        eventoTitulo:
            document.getElementById('eventoTitulo'),

        eventoEquipos:
            document.getElementById('eventoEquipos'),

        eventoEquiposMensaje:
            document.getElementById('eventoEquiposMensaje'),

        eventoUbicacion:
            document.getElementById('eventoUbicacion'),

        eventoFecha:
            document.getElementById('eventoFecha'),

        eventoHora:
            document.getElementById('eventoHora'),

        eventoMaxParticipantes:
            document.getElementById('eventoMaxParticipantes'),

        eventoObservaciones:
            document.getElementById('eventoObservaciones'),

        filtrosAmbito:
            document.getElementById('calendarioFiltrosAmbito'),

        filtrosTipo:
            document.getElementById('calendarioFiltrosTipo'),

        desde:
            document.getElementById('calendarioDesde'),

        hasta:
            document.getElementById('calendarioHasta'),

        filtrosMensaje:
            document.getElementById('calendarioFiltrosMensaje'),

        totalEventos:
            document.getElementById('calendarioTotalEventos'),

        cargando:
            document.getElementById('calendarioCargando'),

        error:
            document.getElementById('calendarioError'),

        errorTexto:
            document.getElementById('calendarioErrorTexto'),

        reintentar:
            document.getElementById('calendarioReintentar'),

        vacio:
            document.getElementById('calendarioVacio'),

        lista:
            document.getElementById('calendarioLista')

    };


    // ========================================
    // VALIDAR REFERENCIAS HTML
    // ========================================

    function comprobarElementos() {

        const elementosNoEncontrados =
            Object.entries(elementos)
                .filter(([, elemento]) => !elemento)
                .map(([nombre]) => nombre);

        if (elementosNoEncontrados.length > 0) {

            throw new Error(
                'Faltan elementos del calendario: ' +
                elementosNoEncontrados.join(', ')
            );

        }

    }


    // ========================================
    // SOLICITUDES A LA API
    // ========================================

    async function solicitarJSON(url, opciones = {}) {

        const cabeceras = new Headers(
            opciones.headers || {}
        );

        cabeceras.set('Accept', 'application/json');

        const response = await fetch(url, {

            ...opciones,

            headers: cabeceras,

            credentials: 'same-origin',

            cache: 'no-store'

        });


        // SESIÓN NO VÁLIDA

        if (response.status === 401) {

            estado.redirigiendo = true;

            window.location.replace('/login.html');

            const error = new Error(
                'La sesión ha expirado.'
            );

            error.status = 401;

            throw error;

        }


        // OBTENER RESPUESTA JSON

        let data;

        try {

            data = await response.json();

        } catch {

            const error = new Error(
                'El servidor ha devuelto una respuesta no válida.'
            );

            error.status = response.status;

            throw error;

        }

        // COMPROBAR ERRORES HTTP

        if (!response.ok) {

            const mensaje =
                typeof data?.message === 'string'
                    ? data.message
                    : typeof data?.error === 'string'
                        ? data.error
                        : 'No se ha podido completar la solicitud.';

            const error = new Error(mensaje);

            error.status = response.status;

            error.respuestaHTTPConfirmada = true;

            throw error;

        }

        return data;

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


    function fechaValida(fecha) {

        if (

            typeof fecha !== 'string' ||

            !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||

            fecha.startsWith('0000-')

        ) {

            return false;

        }

        const fechaUTC = new Date(
            `${fecha}T00:00:00.000Z`
        );

        return (

            Number.isFinite(fechaUTC.getTime()) &&

            fechaUTC.toISOString().slice(0, 10) === fecha

        );

    }


    // ========================================
    // OBTENER FECHA ACTUAL EN MADRID
    // ========================================

    function obtenerFechaActual() {

        const partes = new Intl.DateTimeFormat(
            'es-ES',
            {

                timeZone: ZONA_HORARIA,

                year: 'numeric',

                month: '2-digit',

                day: '2-digit'

            }
        ).formatToParts(new Date());

        const valores = Object.fromEntries(

            partes.map(parte => [

                parte.type,

                parte.value

            ])

        );

        return (
            `${valores.year}-${valores.month}-${valores.day}`
        );

    }


    // ========================================
    // GESTIONAR MENSAJES
    // ========================================

    function mostrarMensaje(
        elemento,
        mensaje = '',
        tipo = ''
    ) {

        elemento.textContent = mensaje;

        elemento.classList.remove(
            'error',
            'success'
        );

        if (tipo === 'error' || tipo === 'success') {

            elemento.classList.add(tipo);

        }

        elemento.hidden = !mensaje;

    }


    // ========================================
    // OBTENER USUARIO AUTENTICADO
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
    // VALIDAR EQUIPOS AUTORIZADOS
    // ========================================

    function validarEquipos(data) {

        if (

            !data ||

            typeof data.puede_crear_eventos !== 'boolean' ||

            !Array.isArray(data.equipos)

        ) {

            throw new Error(
                'La respuesta de equipos no es válida.'
            );

        }

        const equiposValidos = data.equipos.every(
            equipo => (

                equipo &&

                idValido(equipo.id) &&

                typeof equipo.nombre === 'string' &&

                equipo.nombre.trim().length > 0 &&

                [

                    'masculino',

                    'femenino',

                    'mixto'

                ].includes(equipo.tipo)

            )
        );

        const ids = data.equipos.map(
            equipo => equipo.id
        );

        if (

            !equiposValidos ||

            new Set(ids).size !== ids.length

        ) {

            throw new Error(
                'Se han recibido equipos no válidos.'
            );

        }

    }

    // ========================================
    // REPRESENTAR EQUIPOS AUTORIZADOS
    // ========================================

    function renderizarEquiposAutorizados() {

        elementos.eventoEquipos.replaceChildren();

        mostrarMensaje(
            elementos.eventoEquiposMensaje
        );


        // COMPROBAR EQUIPOS DISPONIBLES

        if (estado.equiposAutorizados.length === 0) {

            mostrarMensaje(

                elementos.eventoEquiposMensaje,

                'No hay equipos disponibles para crear eventos.'

            );

            return;

        }


        // TIPOS DE EQUIPO

        const tipos = {

            masculino: 'Masculino',

            femenino: 'Femenino',

            mixto: 'Mixto'

        };


        // CREAR LISTADO DE EQUIPOS

        const fragmento =
            document.createDocumentFragment();

        estado.equiposAutorizados.forEach(equipo => {


            // CONTENEDOR DE LA OPCIÓN

            const opcion = crearElemento(

                'label',

                'calendario-equipo-opcion'

            );


            // CASILLA DE SELECCIÓN

            const checkbox =
                document.createElement('input');

            checkbox.type = 'checkbox';

            checkbox.name = 'equipos';

            checkbox.value = String(equipo.id);

            checkbox.id = `eventoEquipo-${equipo.id}`;

            checkbox.checked = false;


            // NOMBRE DEL EQUIPO

            const nombre = crearElemento(

                'span',

                'calendario-equipo-nombre',

                equipo.nombre

            );


            // TIPO DE EQUIPO

            const tipo = crearElemento(

                'span',

                'calendario-equipo-tipo',

                tipos[equipo.tipo]

            );


            // MONTAR OPCIÓN

            opcion.append(

                checkbox,

                nombre,

                tipo

            );

            fragmento.appendChild(opcion);

        });


        // INCORPORAR EQUIPOS AL FORMULARIO

        elementos.eventoEquipos.appendChild(
            fragmento
        );

    }

    // ========================================
    // CARGAR EQUIPOS AUTORIZADOS
    // ========================================

    async function cargarEquiposAutorizados() {

        if (

            estado.cargandoEquipos ||

            estado.redirigiendo

        ) {

            return false;

        }


        // INICIAR CARGA

        estado.cargandoEquipos = true;

        estado.equiposAutorizados = [];

        estado.puedeCrearEventos = false;

        elementos.gestion.hidden = true;

        elementos.crearToggle.disabled = true;

        elementos.crearGuardar.disabled = true;

        elementos.crearPanel.hidden = true;

        elementos.crearToggle.setAttribute(
            'aria-expanded',
            'false'
        );

        elementos.eventoEquipos.replaceChildren();


        try {

            const data = await solicitarJSON(
                API.equipos
            );

            validarEquipos(data);


            // GUARDAR EQUIPOS Y PERMISOS

            estado.equiposAutorizados = data.equipos;

            estado.puedeCrearEventos =

                data.puede_crear_eventos &&

                estado.equiposAutorizados.length > 0;


            // ELIMINAR ERRORES ANTERIORES

            estado.errorEquipos = '';

            mostrarMensajeFiltros();


            // MOSTRAR GESTIÓN SI ESTÁ AUTORIZADO

            elementos.gestion.hidden =
                !estado.puedeCrearEventos;

            elementos.crearToggle.disabled =
                !estado.puedeCrearEventos;


            // REPRESENTAR EQUIPOS AUTORIZADOS

            if (estado.puedeCrearEventos) {

                renderizarEquiposAutorizados();

                actualizarValidacionFormulario();

            }


            // EL GUARDADO SE ACTIVARÁ
            // EN LOS SIGUIENTES APARTADOS

            elementos.crearGuardar.disabled = true;

            return true;

        } catch (error) {


            // RESTABLECER PERMISOS

            estado.equiposAutorizados = [];

            estado.puedeCrearEventos = false;

            elementos.gestion.hidden = true;

            elementos.crearToggle.disabled = true;

            elementos.crearGuardar.disabled = true;

            elementos.crearPanel.hidden = true;

            elementos.crearToggle.setAttribute(
                'aria-expanded',
                'false'
            );

            elementos.eventoEquipos.replaceChildren();


            // MOSTRAR ERROR

            if (!estado.redirigiendo) {

                console.error(

                    'Error al cargar los equipos:',

                    error

                );

                estado.errorEquipos =
                    'No se han podido consultar los ' +
                    'permisos de creación de eventos. ' +
                    'Recarga la página para reintentar.';

                mostrarMensajeFiltros();

            }

            return false;

        } finally {

            estado.cargandoEquipos = false;

        }

    }


    // ========================================
    // VALIDAR RESPUESTA DE EVENTOS
    // ========================================

    function validarRespuestaEventos(data) {

        if (

            !data ||

            !data.filtros ||

            !Array.isArray(data.eventos) ||

            !Number.isInteger(data.total_eventos) ||

            data.total_eventos < 0 ||

            data.total_eventos !== data.eventos.length

        ) {

            throw new Error(
                'La respuesta del calendario no es válida.'
            );

        }

        const filtros = data.filtros;

        if (

            !AMBITOS_EVENTO.includes(filtros.ambito) ||
            
            !TIPOS_EVENTO.includes(filtros.tipo) ||

            !fechaValida(filtros.desde) ||

            !fechaValida(filtros.hasta) ||

            filtros.desde > filtros.hasta

        ) {

            throw new Error(
                'Los filtros recibidos no son válidos.'
            );

        }

        const eventosValidos = data.eventos.every(
            evento => (

                evento &&

                idValido(evento.id) &&

                [

                    'entrenamiento',

                    'partido',

                    'social'

                ].includes(evento.tipo) &&

                typeof evento.titulo_mostrado === 'string' &&

                typeof evento.ubicacion === 'string' &&

                typeof evento.fecha_hora === 'string' &&

                Number.isFinite(
                    new Date(evento.fecha_hora).getTime()
                ) &&

                Number.isInteger(evento.max_participantes) &&

                evento.max_participantes > 0 &&

                Array.isArray(evento.equipos) &&

                evento.equipos.length > 0 &&

                evento.equipos.every(equipo => (

                    equipo &&

                    idValido(equipo.id) &&

                    typeof equipo.nombre === 'string' &&

                    equipo.nombre.trim().length > 0

                )) &&

                Number.isInteger(evento.total_inscritos) &&

                evento.total_inscritos >= 0 &&

                evento.total_inscritos <= evento.max_participantes &&

                Number.isInteger(evento.plazas_disponibles) &&

                evento.plazas_disponibles ===
                    evento.max_participantes - evento.total_inscritos &&

                typeof evento.pertenece_equipo === 'boolean' &&

                (
                    filtros.ambito !== 'mis_eventos' ||
                    evento.pertenece_equipo === true
                ) &&   
                    
                typeof evento.inscrito === 'boolean' &&

                [

                    'pendiente',

                    'completo',

                    'realizado'

                ].includes(evento.estado)

            )
        );

        if (!eventosValidos) {

            throw new Error(
                'Se han recibido eventos no válidos.'
            );

        }

    }


    // ========================================
    // CONSTRUIR URL DE EVENTOS
    // ========================================

    function construirUrlEventos(filtros = null) {

        if (!filtros) {

            return API.eventos;

        }

        if (

            !AMBITOS_EVENTO.includes(filtros.ambito) ||

            !TIPOS_EVENTO.includes(filtros.tipo) ||

            !fechaValida(filtros.desde) ||

            !fechaValida(filtros.hasta) ||

            filtros.desde > filtros.hasta

        ) {

            throw new Error(
                'Los filtros seleccionados no son válidos.'
            );

        }

        const parametros = new URLSearchParams({

            ambito: filtros.ambito,

            tipo: filtros.tipo,

            desde: filtros.desde,

            hasta: filtros.hasta

        });

        return `${API.eventos}?${parametros.toString()}`;

    }

    // ========================================
    // ACTUALIZAR ÁMBITO SELECCIONADO
    // ========================================

    function actualizarAmbitoSeleccionado() {

        const botones = elementos.filtrosAmbito
            .querySelectorAll('[data-ambito]');

        botones.forEach(boton => {

            const activo =
                boton.dataset.ambito ===
                estado.ambitoSeleccionado;

            boton.classList.toggle(
                'activo',
                activo
            );

            boton.setAttribute(
                'aria-pressed',
                String(activo)
            );

        });

    }

    // ========================================
    // ACTUALIZAR TIPO SELECCIONADO
    // ========================================

    function actualizarTipoSeleccionado() {

        const botones = elementos.filtrosTipo
            .querySelectorAll('[data-tipo]');

        botones.forEach(boton => {

            const activo =
                boton.dataset.tipo ===
                estado.tipoSeleccionado;

            boton.classList.toggle(
                'activo',
                activo
            );

            boton.setAttribute(
                'aria-pressed',
                String(activo)
            );

        });

    }


    // ========================================
    // SINCRONIZAR FILTROS CON EL HTML
    // ========================================

    function sincronizarFiltros() {

        elementos.desde.value =
            estado.filtros.desde;

        elementos.hasta.value =
            estado.filtros.hasta;

        estado.ambitoSeleccionado =
            estado.filtros.ambito;

        estado.tipoSeleccionado =
            estado.filtros.tipo;

        actualizarAmbitoSeleccionado();

        actualizarTipoSeleccionado();

    }


    // ========================================
    // ACTUALIZAR CONTADOR DE EVENTOS
    // ========================================

    function actualizarContador() {

        const total = estado.totalEventos;

        elementos.totalEventos.textContent =

            total === 1

                ? '1 evento'

                : `${total} eventos`;

    }


    // ========================================
    // GESTIONAR ESTADO DE CARGA
    // ========================================

    function mostrarCargaEventos() {

        elementos.cargando.hidden = false;

        elementos.error.hidden = true;

        elementos.vacio.hidden = true;

        elementos.lista.replaceChildren();

        elementos.lista.setAttribute(
            'aria-busy',
            'true'
        );

        elementos.totalEventos.textContent = '—';

        elementos.reintentar.disabled = true;

    }


    // ========================================
    // MOSTRAR ERROR DE EVENTOS
    // ========================================

    function mostrarErrorEventos(mensaje) {

        elementos.cargando.hidden = true;

        elementos.vacio.hidden = true;

        elementos.lista.replaceChildren();

        elementos.errorTexto.textContent = mensaje;

        elementos.error.hidden = false;

        elementos.totalEventos.textContent = '—';

    }


// ========================================
    // CREAR ELEMENTOS DE LAS TARJETAS
    // ========================================

    function crearElemento(
        etiqueta,
        clase = '',
        texto = null
    ) {

        const elemento = document.createElement(etiqueta);

        if (clase) {

            elemento.className = clase;

        }

        if (texto !== null) {

            elemento.textContent = texto;

        }

        return elemento;

    }


    // ========================================
    // ICONOS SVG DE LAS TARJETAS
    // ========================================

    function crearIcono(nombre) {

        const iconos = {

            reloj: [
                'M12 6V12L16 14',
                'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12'
            ],

            ubicacion: [
                'M20 10C20 16 12 22 12 22S4 16 4 10A8 8 0 1 1 20 10Z',
                'M15 10A3 3 0 1 1 9 10A3 3 0 1 1 15 10'
            ],

            equipos: [
                'M16 21V19A4 4 0 0 0 12 15H6A4 4 0 0 0 2 19V21',
                'M13 7A4 4 0 1 1 5 7A4 4 0 1 1 13 7',
                'M22 21V19A4 4 0 0 0 19 15.1',
                'M16 3.1A4 4 0 0 1 16 10.9'
            ],

            inscrito: [
                'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12',
                'M8 12L11 15L16 9'
            ],

            flecha: [
                'M9 6L15 12L9 18'
            ]

        };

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

        svg.setAttribute('focusable', 'false');

        const trazados = iconos[nombre] || [];

        trazados.forEach(trazado => {

            const path = document.createElementNS(
                namespace,
                'path'
            );

            path.setAttribute('d', trazado);

            svg.appendChild(path);

        });

        return svg;

    }


    // ========================================
    // FORMATEAR FECHA Y HORA DEL EVENTO
    // ========================================

    function formatearFechaEvento(fechaHora) {

        const fecha = new Date(fechaHora);

        const partes = new Intl.DateTimeFormat(
            'es-ES',
            {

                timeZone: ZONA_HORARIA,

                weekday: 'short',

                day: '2-digit',

                month: 'short'

            }
        ).formatToParts(fecha);

        const valores = Object.fromEntries(

            partes.map(parte => [

                parte.type,

                parte.value

            ])

        );

        const hora = new Intl.DateTimeFormat(
            'es-ES',
            {

                timeZone: ZONA_HORARIA,

                hour: '2-digit',

                minute: '2-digit',

                hourCycle: 'h23'

            }
        ).format(fecha);

        const fechaCompleta = new Intl.DateTimeFormat(
            'es-ES',
            {

                timeZone: ZONA_HORARIA,

                dateStyle: 'full'

            }
        ).format(fecha);

        return {

            diaSemana: valores.weekday
                .replace(/\./g, '')
                .toUpperCase(),

            dia: valores.day,

            mes: valores.month
                .replace(/\./g, '')
                .toUpperCase(),

            hora,

            fechaCompleta

        };

    }


    // ========================================
    // CREAR DATO CON ICONO
    // ========================================

    function crearDatoEvento(
        icono,
        texto,
        clase = 'calendario-evento-dato'
    ) {

        const elemento = crearElemento(
            'div',
            clase
        );

        elemento.append(

            crearIcono(icono),

            crearElemento('span', '', texto)

        );

        return elemento;

    }

    // ========================================
    // CONSERVACIÓN DE FILTROS DEL CALENDARIO
    // ========================================

    function obtenerClaveFiltrosCalendario() {

        return `padel-roster:calendario:filtros:${
            estado.usuario.club_id
        }:${
            estado.usuario.id
        }`;

    }


    function guardarFiltrosNavegacion(eventoId) {

        const filtros = obtenerFiltrosSeleccionados();

        if (validarFiltrosSeleccionados(filtros)) {

            return false;

        }

        try {

            sessionStorage.setItem(

                obtenerClaveFiltrosCalendario(),

                JSON.stringify({

                    eventoId,

                    filtros: {

                        ambito: filtros.ambito,

                        tipo: filtros.tipo,

                        desde: filtros.desde,

                        hasta: filtros.hasta

                    }

                })

            );

            return true;

        } catch (error) {

            console.warn(
                'No se han podido conservar los filtros:',
                error
            );

            return false;

        }

    }


    function recuperarFiltrosNavegacion() {

        const parametros = new URLSearchParams(
            window.location.search
        );

        const regresar = parametros.get('regreso');

        try {

            const clave = obtenerClaveFiltrosCalendario();

            const datosGuardados =
                sessionStorage.getItem(clave);

            // ELIMINAR LOS DATOS DESPUÉS DE CONSULTARLOS

            sessionStorage.removeItem(clave);

            // ACCESO NORMAL AL CALENDARIO

            if (!regresar || !datosGuardados) {

                return null;

            }

            const datos = JSON.parse(datosGuardados);

            if (

                !datos ||

                !idValido(datos.eventoId) ||

                String(datos.eventoId) !== regresar ||

                !datos.filtros

            ) {

                return null;

            }

            const filtros = {

                ambito: datos.filtros.ambito,

                tipo: datos.filtros.tipo,

                desde: datos.filtros.desde,

                hasta: datos.filtros.hasta

            };

            if (validarFiltrosSeleccionados(filtros)) {

                return null;

            }

            return filtros;

        } catch (error) {

            console.warn(
                'No se han podido recuperar los filtros:',
                error
            );

            return null;

        } finally {

            // LIMPIAR EL PARÁMETRO DE NAVEGACIÓN

            if (regresar !== null) {

                parametros.delete('regreso');

                const consulta = parametros.toString();

                const url = window.location.pathname +

                    (consulta ? `?${consulta}` : '') +

                    window.location.hash;

                window.history.replaceState(

                    window.history.state,

                    '',

                    url

                );

            }

        }

    }

    // ========================================
    // CREAR TARJETA INDIVIDUAL
    // ========================================

    function crearTarjetaEvento(evento) {

        const tipos = {

            entrenamiento: 'Entrenamiento',

            partido: 'Partido',

            social: 'Social'

        };

        const estados = {

            pendiente: 'Pendiente',

            completo: 'Completo',

            realizado: 'Realizado'

        };

        const fecha = formatearFechaEvento(
            evento.fecha_hora
        );

        const realizado =
            evento.estado === 'realizado';


        // CONTENEDOR PRINCIPAL

        const tarjeta = crearElemento(

            'a',

            `calendario-evento ${evento.estado}`

        );

        tarjeta.dataset.eventoId = String(evento.id);

        tarjeta.href = `/calendario/evento/${evento.id}`;

        tarjeta.addEventListener('click', () => {

            guardarFiltrosNavegacion(evento.id);

        });


        // CABECERA

        const cabecera = crearElemento(
            'div',
            'calendario-evento-cabecera'
        );


        // BLOQUE DE FECHA

        const bloqueFecha = crearElemento(
            'time',
            'calendario-evento-fecha'
        );

        bloqueFecha.dateTime = evento.fecha_hora;

        bloqueFecha.setAttribute(
            'aria-label',
            fecha.fechaCompleta
        );

        bloqueFecha.append(

            crearElemento(
                'span',
                'calendario-evento-dia-semana',
                fecha.diaSemana
            ),

            crearElemento(
                'span',
                'calendario-evento-dia',
                fecha.dia
            ),

            crearElemento(
                'span',
                'calendario-evento-mes',
                fecha.mes
            )

        );


        // INFORMACIÓN PRINCIPAL

        const informacion = crearElemento(
            'div',
            'calendario-evento-informacion'
        );


        // TIPO Y ESTADO

        const meta = crearElemento(
            'div',
            'calendario-evento-meta'
        );

        meta.append(

            crearElemento(
                'span',
                'calendario-evento-tipo',
                tipos[evento.tipo]
            ),

            crearElemento(
                'span',
                `calendario-evento-estado ${evento.estado}`,
                estados[evento.estado]
            )

        );


        // TÍTULO

        const titulo = crearElemento(
            'h3',
            'calendario-evento-titulo',
            evento.titulo_mostrado
        );


        // HORA Y UBICACIÓN

        const detalles = crearElemento(
            'div',
            'calendario-evento-detalles'
        );

        detalles.append(

            crearDatoEvento(
                'reloj',
                fecha.hora
            ),

            crearDatoEvento(
                'ubicacion',
                evento.ubicacion
            )

        );


        // EQUIPOS ASOCIADOS

        const nombresEquipos = evento.equipos

            .map(equipo => equipo.nombre)

            .join(' · ');

        const equipos = crearDatoEvento(

            'equipos',

            nombresEquipos,

            'calendario-evento-equipos'

        );

        informacion.append(

            meta,

            titulo,

            detalles,

            equipos

        );

        cabecera.append(

            bloqueFecha,

            informacion

        );


        // ====================================
        // OCUPACIÓN
        // ====================================

        const ocupacion = crearElemento(
            'div',
            'calendario-evento-ocupacion'
        );

        const ocupacionCabecera = crearElemento(
            'div',
            'calendario-evento-ocupacion-cabecera'
        );

        ocupacionCabecera.append(

            crearElemento(
                'span',
                'calendario-evento-ocupacion-label',
                'Participantes'
            ),

            crearElemento(
                'span',
                'calendario-evento-ocupacion-total',
                `${evento.total_inscritos}/${evento.max_participantes}`
            )

        );


        // BARRA DE PROGRESO

        const barra = crearElemento(
            'div',
            'calendario-evento-barra'
        );

        barra.setAttribute('role', 'progressbar');

        barra.setAttribute(
            'aria-label',
            'Ocupación del evento'
        );

        barra.setAttribute('aria-valuemin', '0');

        barra.setAttribute(
            'aria-valuemax',
            String(evento.max_participantes)
        );

        barra.setAttribute(
            'aria-valuenow',
            String(evento.total_inscritos)
        );

        barra.setAttribute(
            'aria-valuetext',
            `${evento.total_inscritos} de ${evento.max_participantes} participantes`
        );

        const progreso = crearElemento(
            'span',
            'calendario-evento-barra-progreso'
        );

        const porcentaje = Math.min(

            100,

            Math.max(

                0,

                evento.total_inscritos /
                    evento.max_participantes * 100

            )

        );

        progreso.style.width = `${porcentaje}%`;

        barra.appendChild(progreso);

        ocupacion.append(

            ocupacionCabecera,

            barra

        );


        // ====================================
        // PIE DE LA TARJETA
        // ====================================

        const pie = crearElemento(
            'div',
            'calendario-evento-pie'
        );

        if (evento.inscrito) {

            const inscrito = crearElemento(
                'span',
                'calendario-evento-inscrito'
            );

            inscrito.append(

                crearIcono('inscrito'),

                crearElemento(

                    'span',

                    '',

                    realizado
                        ? 'Estabas inscrito'
                        : 'Estás inscrito'

                )

            );

            pie.appendChild(inscrito);

        } else {

            let mensajePlazas;

            if (realizado) {

                mensajePlazas = 'Evento finalizado';

            } else if (evento.plazas_disponibles === 0) {

                mensajePlazas = 'Sin plazas disponibles';

            } else if (evento.plazas_disponibles === 1) {

                mensajePlazas = '1 plaza disponible';

            } else {

                mensajePlazas =
                    `${evento.plazas_disponibles} plazas disponibles`;

            }

            pie.appendChild(

                crearElemento(

                    'span',

                    'calendario-evento-plazas',

                    mensajePlazas

                )

            );

        }


        // FLECHA DE NAVEGACIÓN

        const flecha = crearElemento(
            'span',
            'calendario-evento-flecha'
        );

        flecha.appendChild(
            crearIcono('flecha')
        );

        flecha.setAttribute('aria-hidden', 'true');

        pie.appendChild(flecha);


        // MONTAR TARJETA COMPLETA

        tarjeta.append(

            cabecera,

            ocupacion,

            pie

        );

        return tarjeta;

    }


    // ========================================
    // REPRESENTAR LISTADO DE EVENTOS
    // ========================================

    function renderizarEventos() {

        elementos.lista.replaceChildren();

        elementos.vacio.hidden =
            estado.eventos.length !== 0;

        actualizarContador();

        const fragmento =
            document.createDocumentFragment();

        estado.eventos.forEach(evento => {

            const tarjeta =
                crearTarjetaEvento(evento);

            fragmento.appendChild(tarjeta);

        });

        elementos.lista.appendChild(fragmento);

    }

    // ========================================
    // BLOQUEAR Y DESBLOQUEAR FILTROS
    // ========================================

    function bloquearFiltros(bloqueados) {

        const botonesAmbito = elementos.filtrosAmbito
            .querySelectorAll('[data-ambito]');

        botonesAmbito.forEach(boton => {

            boton.disabled = bloqueados;

        });

        const botonesTipo = elementos.filtrosTipo
            .querySelectorAll('[data-tipo]');

        botonesTipo.forEach(boton => {

            boton.disabled = bloqueados;

        });

        elementos.desde.disabled = bloqueados;

        elementos.hasta.disabled = bloqueados;

    }

    // ========================================
    // OBTENER FILTROS SELECCIONADOS
    // ========================================

    function obtenerFiltrosSeleccionados() {

        return {

            ambito: estado.ambitoSeleccionado,

            tipo: estado.tipoSeleccionado,

            desde: elementos.desde.value,

            hasta: elementos.hasta.value

        };

    }


    // ========================================
    // VALIDAR FILTROS SELECCIONADOS
    // ========================================

    function validarFiltrosSeleccionados(filtros) {

        if (!AMBITOS_EVENTO.includes(filtros.ambito)) {

            return 'El ámbito de eventos no es válido.';

        }

        if (!TIPOS_EVENTO.includes(filtros.tipo)) {

            return 'El tipo de evento no es válido.';

        }

        if (!filtros.desde || !filtros.hasta) {

            return 'Debes seleccionar ambas fechas.';

        }

        if (

            !fechaValida(filtros.desde) ||

            !fechaValida(filtros.hasta)

        ) {

            return 'Las fechas seleccionadas no son válidas.';

        }

        if (filtros.desde > filtros.hasta) {

            return 'La fecha Desde no puede ser posterior a Hasta.';

        }

        return null;

    }


    // ========================================
    // MOSTRAR MENSAJE DE FILTROS
    // ========================================

    function mostrarMensajeFiltros(mensaje = '') {

        const texto = [

            estado.errorEquipos,

            mensaje

        ].filter(Boolean).join(' ');

        mostrarMensaje(

            elementos.filtrosMensaje,

            texto,

            texto ? 'error' : ''

        );

    }


    // ========================================
    // MOSTRAR FILTROS NO VÁLIDOS
    // ========================================

    function mostrarFiltrosInvalidos(mensaje) {

        mostrarMensajeFiltros(mensaje);

        elementos.lista.replaceChildren();

        elementos.cargando.hidden = true;

        elementos.error.hidden = true;

        elementos.vacio.hidden = true;

        elementos.totalEventos.textContent = '—';

        elementos.lista.setAttribute(
            'aria-busy',
            'false'
        );

    }


    // ========================================
    // APLICAR FILTROS
    // ========================================

    async function aplicarFiltros() {

        if (

            estado.cargandoEventos ||

            estado.redirigiendo

        ) {

            return false;

        }

        const filtros =
            obtenerFiltrosSeleccionados();

        const error =
            validarFiltrosSeleccionados(filtros);

        if (error) {

            mostrarFiltrosInvalidos(error);

            return false;

        }

        mostrarMensajeFiltros();

        return await cargarEventos(filtros);

    }

    // ========================================
    // CARGAR EVENTOS
    // ========================================

    async function cargarEventos(filtros = null) {

        if (

            estado.cargandoEventos ||

            estado.redirigiendo

        ) {

            return false;

        }


        // GUARDAR FILTROS SOLICITADOS

        estado.filtrosSolicitados = filtros

            ? { ...filtros }

            : null;


        // INICIAR CARGA

        estado.cargandoEventos = true;

        bloquearFiltros(true);

        mostrarCargaEventos();

        mostrarMensajeFiltros();


        try {

            const url = construirUrlEventos(
                estado.filtrosSolicitados
            );

            const data = await solicitarJSON(url);

            validarRespuestaEventos(data);


            // GUARDAR DATOS RECIBIDOS

            estado.eventos = data.eventos;

            estado.totalEventos = data.total_eventos;

            estado.filtros = {

                ambito: data.filtros.ambito,

                tipo: data.filtros.tipo,

                desde: data.filtros.desde,

                hasta: data.filtros.hasta

            };


            // CONSERVAR FILTROS CONFIRMADOS

            estado.filtrosSolicitados = {

                ...estado.filtros

            };


            // ACTUALIZAR INTERFAZ

            sincronizarFiltros();

            renderizarEventos();

            return true;

        } catch (error) {

            estado.eventos = [];

            estado.totalEventos = 0;

            if (!estado.redirigiendo) {

                console.error(
                    'Error al cargar eventos:',
                    error
                );

                mostrarErrorEventos(error.message);

            }

            return false;

        } finally {

            estado.cargandoEventos = false;

            elementos.cargando.hidden = true;

            elementos.lista.setAttribute(
                'aria-busy',
                'false'
            );

            elementos.reintentar.disabled =
                estado.redirigiendo;

            bloquearFiltros(

                estado.redirigiendo ||

                !AMBITOS_EVENTO.includes(
                    estado.ambitoSeleccionado
                )

            );

        }

    }

    // ========================================
    // OBTENER EQUIPOS SELECCIONADOS
    // ========================================

    function obtenerEquiposSeleccionados() {

        const seleccionados =
            elementos.eventoEquipos.querySelectorAll(
                'input[name="equipos"]:checked'
            );

        return Array.from(

            seleccionados,

            checkbox => Number(checkbox.value)

        );

    }

    // ========================================
    // CONVERTIR FECHA Y HORA A ISO UTC
    // ========================================

    function convertirFechaHoraEvento(fecha, hora) {

        if (

            !fechaValida(fecha) ||

            typeof hora !== 'string' ||

            !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)

        ) {

            return null;

        }


        const fechaHoraLocal =
            `${fecha}T${hora}`;

        const referenciaUTC = new Date(
            `${fechaHoraLocal}:00.000Z`
        ).getTime();


        const formateador = new Intl.DateTimeFormat(

            'en-GB',

            {

                timeZone: ZONA_HORARIA,

                year: 'numeric',

                month: '2-digit',

                day: '2-digit',

                hour: '2-digit',

                minute: '2-digit',

                hourCycle: 'h23'

            }

        );


        // DESFASES HORARIOS DE MADRID
        // HORARIO DE INVIERNO Y VERANO

        const desfases = [60, 120];

        const coincidencias = [];


        for (const desfase of desfases) {

            const candidato = new Date(

                referenciaUTC -

                desfase * 60 * 1000

            );


            const partes = Object.fromEntries(

                formateador
                    .formatToParts(candidato)
                    .map(parte => [

                        parte.type,

                        parte.value

                    ])

            );


            const fechaHoraMadrid =

                `${partes.year}-${partes.month}-${partes.day}` +

                `T${partes.hour}:${partes.minute}`;


            if (fechaHoraMadrid === fechaHoraLocal) {

                coincidencias.push(
                    candidato.toISOString()
                );

            }

        }


        // RECHAZAR HORAS INEXISTENTES
        // O AMBIGUAS POR CAMBIOS DE HORA

        if (coincidencias.length !== 1) {

            return null;

        }

        return coincidencias[0];

    }

    
    // ========================================
    // OBTENER DATOS DEL FORMULARIO
    // ========================================

    function obtenerDatosFormularioEvento() {

        return {

            tipo:
                elementos.eventoTipo.value,

            titulo:
                elementos.eventoTitulo.value.trim(),

            equipos:
                obtenerEquiposSeleccionados(),

            ubicacion:
                elementos.eventoUbicacion.value.trim(),

            fecha:
                elementos.eventoFecha.value,

            hora:
                elementos.eventoHora.value,

            max_participantes:
                elementos.eventoMaxParticipantes.valueAsNumber,

            observaciones:
                elementos.eventoObservaciones.value.trim()

        };

    }

    // ========================================
    // VALIDAR DATOS DEL FORMULARIO
    // ========================================

    function validarDatosFormularioEvento(datos) {

        const errores = {};


        // PERMISOS

        if (!estado.puedeCrearEventos) {

            errores.permisos =
                'No tienes permisos para crear eventos.';

        }


        // TIPO DE EVENTO

        if (datos.tipo !== 'entrenamiento') {

            errores.tipo =
                'El tipo de evento seleccionado no está disponible.';

        }


        // TÍTULO

        if (datos.titulo.length > 150) {

            errores.titulo =
                'El título no puede superar los 150 caracteres.';

        }


        // EQUIPOS

        const idsAutorizados = new Set(

            estado.equiposAutorizados.map(
                equipo => equipo.id
            )

        );


        if (datos.equipos.length === 0) {

            errores.equipos =
                'Debes seleccionar al menos un equipo.';

        } else if (

            new Set(datos.equipos).size !==
                datos.equipos.length ||

            datos.equipos.some(id =>

                !idValido(id) ||

                !idsAutorizados.has(id)

            )

        ) {

            errores.equipos =
                'Los equipos seleccionados no son válidos.';

        }


        // UBICACIÓN

        if (!datos.ubicacion) {

            errores.ubicacion =
                'Debes introducir una ubicación.';

        } else if (datos.ubicacion.length > 255) {

            errores.ubicacion =
                'La ubicación no puede superar los 255 caracteres.';

        }


        // FECHA

        if (!fechaValida(datos.fecha)) {

            errores.fecha =
                'Debes seleccionar una fecha válida.';

        } else if (

            datos.fecha < obtenerFechaActual()

        ) {

            errores.fecha =
                'La fecha no puede ser anterior a hoy.';

        }


        // HORA

        if (

            !/^([01]\d|2[0-3]):[0-5]\d$/.test(
                datos.hora
            )

        ) {

            errores.hora =
                'Debes seleccionar una hora válida.';

        }


        // VALIDAR FECHA Y HORA COMBINADAS

        let fechaHoraISO = null;

        if (!errores.fecha && !errores.hora) {

            fechaHoraISO =
                convertirFechaHoraEvento(

                    datos.fecha,

                    datos.hora

                );


            if (!fechaHoraISO) {

                errores.hora =
                    'La hora seleccionada no es válida ' +
                    'o es ambigua debido al cambio horario.';

            } else if (

                new Date(fechaHoraISO).getTime() <=
                    Date.now()

            ) {

                errores.hora =
                    'La fecha y hora deben ser posteriores ' +
                    'al momento actual.';

            }

        }


        // NÚMERO DE PARTICIPANTES

        if (!idValido(datos.max_participantes)) {

            errores.max_participantes =
                'Introduce un número entero de participantes ' +
                'entre 1 y 2147483647.';

        }


        // OBSERVACIONES

        if (datos.observaciones.length > 2000) {

            errores.observaciones =
                'Las observaciones no pueden superar ' +
                'los 2000 caracteres.';

        }


        // RESULTADO DE LA VALIDACIÓN

        return {

            valido:
                Object.keys(errores).length === 0,

            errores,

            fechaHoraISO

        };

    }

    // ========================================
    // PREPARAR DATOS PARA CREAR EVENTO
    // ========================================

    function prepararDatosCreacionEvento(
        datos,
        validacion
    ) {

        if (

            !validacion.valido ||

            !validacion.fechaHoraISO

        ) {

            throw new Error(
                'Los datos del evento no son válidos.'
            );

        }

        return {

            tipo:
                datos.tipo,

            titulo:
                datos.titulo || null,

            equipos:
                [...datos.equipos].sort(
                    (a, b) => a - b
                ),

            ubicacion:
                datos.ubicacion,

            fecha_hora:
                validacion.fechaHoraISO,

            max_participantes:
                datos.max_participantes,

            observaciones:
                datos.observaciones || null

        };

    }

    // ========================================
    // MOSTRAR MENSAJE DE CREACIÓN
    // ========================================

    function mostrarMensajeCreacion(
        errorValidacion = ''
    ) {

        // RESULTADO INCIERTO

        if (estado.resultadoCreacionPendiente) {

            mostrarMensaje(

                elementos.crearMensaje,

                estado.errorCreacionEvento ||
                    'No se ha podido confirmar la creación. ' +
                    'Comprueba el calendario antes de volver ' +
                    'a intentarlo.',

                'error'

            );

            return;

        }


        // ERROR DE VALIDACIÓN O DEL BACKEND

        const error =

            errorValidacion ||

            estado.errorCreacionEvento;


        if (error) {

            mostrarMensaje(

                elementos.crearMensaje,

                error,

                'error'

            );

            return;

        }


        // CONFIRMACIÓN DE CREACIÓN

        if (estado.confirmacionCreacionEvento) {

            mostrarMensaje(

                elementos.crearMensaje,

                estado.confirmacionCreacionEvento,

                'success'

            );

            return;

        }


        // SIN MENSAJES

        mostrarMensaje(
            elementos.crearMensaje
        );

    }

    // ========================================
    // ACTUALIZAR VALIDACIÓN DEL FORMULARIO
    // ========================================

    function actualizarValidacionFormulario(
        mostrarTodos = false
    ) {

        const datos =
            obtenerDatosFormularioEvento();

        const resultado =
            validarDatosFormularioEvento(datos);


        estado.formularioEventoValido =
            resultado.valido;


        const campos = {

            tipo: elementos.eventoTipo,

            titulo: elementos.eventoTitulo,

            ubicacion: elementos.eventoUbicacion,

            fecha: elementos.eventoFecha,

            hora: elementos.eventoHora,

            max_participantes:
                elementos.eventoMaxParticipantes,

            observaciones:
                elementos.eventoObservaciones

        };


        // ACTUALIZAR ESTADO DE LOS CAMPOS

        Object.entries(campos).forEach(
            ([nombre, elemento]) => {

                const mostrarError =

                    Boolean(resultado.errores[nombre]) &&

                    (

                        mostrarTodos ||

                        estado.camposEventoModificados
                            .has(nombre)

                    );

                elemento.setAttribute(

                    'aria-invalid',

                    String(mostrarError)

                );

            }
        );


        // MENSAJE DE EQUIPOS

        const mostrarErrorEquipos =

            mostrarTodos ||

            estado.camposEventoModificados
                .has('equipos');


        const errorEquipos = mostrarErrorEquipos

            ? resultado.errores.equipos || ''

            : '';


        mostrarMensaje(

            elementos.eventoEquiposMensaje,

            errorEquipos,

            errorEquipos ? 'error' : ''

        );


        // MENSAJES DEL RESTO DE CAMPOS

        const erroresVisibles = Object.entries(
            resultado.errores
        )

            .filter(([campo]) =>

                campo !== 'equipos' &&

                (

                    mostrarTodos ||

                    campo === 'permisos' ||

                    estado.camposEventoModificados
                        .has(campo)

                )

            )

            .map(([, mensaje]) => mensaje);

            // MOSTRAR MENSAJE SEGÚN PRIORIDAD

            mostrarMensajeCreacion(
                erroresVisibles[0] || ''
            );          

        // ACTUALIZAR BOTÓN DE GUARDADO

        elementos.crearGuardar.disabled =

            !resultado.valido ||

            !estado.puedeCrearEventos ||

            estado.cargandoEquipos ||

            estado.guardandoEvento ||

            estado.resultadoCreacionPendiente ||

            estado.redirigiendo;


        return resultado;

    }

    // ========================================
    // LIMPIAR MENSAJES AL MODIFICAR DATOS
    // ========================================

    function limpiarMensajesCreacion() {

        if (

            estado.guardandoEvento ||

            estado.resultadoCreacionPendiente

        ) {

            return;

        }

        estado.errorCreacionEvento = '';

        estado.confirmacionCreacionEvento = '';

    }

    // ========================================
    // REGISTRAR VALIDACIONES DEL FORMULARIO
    // ========================================

    function registrarValidacionesFormulario() {

        const campos = {

            tipo: elementos.eventoTipo,

            titulo: elementos.eventoTitulo,

            ubicacion: elementos.eventoUbicacion,

            fecha: elementos.eventoFecha,

            hora: elementos.eventoHora,

            max_participantes:
                elementos.eventoMaxParticipantes,

            observaciones:
                elementos.eventoObservaciones

        };


        Object.entries(campos).forEach(
            ([nombre, elemento]) => {


                // VALIDAR AL SALIR DEL CAMPO

                elemento.addEventListener(

                    'blur',

                    () => {

                        estado.camposEventoModificados
                            .add(nombre);

                        actualizarValidacionFormulario();

                    }

                );


                // ACTUALIZAR AL MODIFICAR EL VALOR

                elemento.addEventListener(

                    'input',

                    () => {

                        limpiarMensajesCreacion();

                        actualizarValidacionFormulario();

                    }

                );

                elemento.addEventListener(

                    'change',

                    () => {

                        estado.camposEventoModificados
                            .add(nombre);

                        actualizarValidacionFormulario();

                    }

                );

            }
        );


        // VALIDAR SELECCIÓN DE EQUIPOS

        elementos.eventoEquipos.addEventListener(

            'change',

            evento => {

                if (

                    !evento.target.matches(
                        'input[name="equipos"]'
                    )

                ) {

                    return;

                }

                estado.camposEventoModificados
                    .add('equipos');
                
                limpiarMensajesCreacion();

                actualizarValidacionFormulario();

            }

        );

    }

    // ========================================
    // BLOQUEAR FORMULARIO DURANTE EL GUARDADO
    // ========================================

    function bloquearFormularioEvento(bloqueado) {

        const campos = [

            elementos.eventoTipo,

            elementos.eventoTitulo,

            elementos.eventoUbicacion,

            elementos.eventoFecha,

            elementos.eventoHora,

            elementos.eventoMaxParticipantes,

            elementos.eventoObservaciones

        ];

        const bloquearCampos =

            bloqueado ||

            estado.redirigiendo ||

            !estado.puedeCrearEventos ||

            estado.resultadoCreacionPendiente;


        campos.forEach(campo => {

            campo.disabled = bloquearCampos;

        });

        const equipos =
            elementos.eventoEquipos.querySelectorAll(
                'input[name="equipos"]'
            );

        equipos.forEach(checkbox => {

            checkbox.disabled = bloquearCampos;

        });


        elementos.crearToggle.disabled =

            bloqueado ||

            !estado.puedeCrearEventos ||

            estado.redirigiendo;


        elementos.crearGuardar.disabled =

            bloqueado ||

            !estado.formularioEventoValido ||

            !estado.puedeCrearEventos ||

            estado.cargandoEquipos ||

            estado.resultadoCreacionPendiente ||

            estado.redirigiendo;


        elementos.crearGuardar.textContent = bloqueado

            ? 'Guardando...'

            : 'Guardar y publicar';


        elementos.crearForm.setAttribute(

            'aria-busy',

            String(bloqueado)

        );

    }

    // ========================================
    // VALIDAR RESPUESTA DE CREACIÓN
    // ========================================

    function validarRespuestaCreacionEvento(data) {

        if (

            !data ||

            typeof data.message !== 'string' ||

            !data.evento ||

            !idValido(data.evento.id) ||

            data.evento.tipo !== 'entrenamiento' ||

            typeof data.evento.pertenece_equipo !== 'boolean' ||

            typeof data.evento.fecha_hora !== 'string' ||

            !Number.isFinite(
                new Date(
                    data.evento.fecha_hora
                ).getTime()
            )

        ) {

            throw new Error(

                'La respuesta de creación del evento ' +
                'no tiene el formato esperado.'

            );

        }

        return data.evento;

    }

    // ========================================
    // GESTIONAR ERROR DE CREACIÓN
    // ========================================

    function gestionarErrorCreacionEvento(error) {

        if (estado.redirigiendo) {

            return;

        }


        console.error(

            'Error al crear el evento:',

            error

        );


        estado.confirmacionCreacionEvento = '';


        // RECHAZOS CONFIRMADOS DEL BACKEND

        const rechazoConfirmado =

            error.respuestaHTTPConfirmada === true &&

            [400, 403, 409].includes(error.status);


        if (rechazoConfirmado) {

            estado.resultadoCreacionPendiente = false;

            estado.errorCreacionEvento =
                error.message;


            // PERMISOS INSUFICIENTES

            if (error.status === 403) {

                estado.puedeCrearEventos = false;

                estado.errorCreacionEvento +=
                    ' Recarga la página para actualizar ' +
                    'los equipos y permisos disponibles.';

            }

        } else {


            // RESULTADO INCIERTO

            estado.resultadoCreacionPendiente = true;

            estado.errorCreacionEvento =
                'No se ha podido confirmar la creación ' +
                'del evento. Comprueba el calendario ' +
                'antes de volver a intentarlo.';

        }


        mostrarMensajeCreacion();

    }

    // ========================================
    // MOSTRAR CONFIRMACIÓN EN EL CALENDARIO
    // ========================================

    function mostrarConfirmacionCalendario(
        aviso = ''
    ) {

        elementos.confirmacionTexto.textContent =
            'Evento creado correctamente.';

        elementos.confirmacionAviso.textContent =
            aviso;

        elementos.confirmacionAviso.hidden =
            !aviso;

        elementos.confirmacion.hidden = false;

    }


    // ========================================
    // OCULTAR CONFIRMACIÓN DEL CALENDARIO
    // ========================================

    function ocultarConfirmacionCalendario() {

        elementos.confirmacion.hidden = true;

        elementos.confirmacionTexto.textContent = '';

        elementos.confirmacionAviso.textContent = '';

        elementos.confirmacionAviso.hidden = true;

    }

    // ========================================
    // COMPROBAR EVENTO Y FILTROS ACTUALES
    // ========================================

    function eventoCoincideConFiltros(
        evento,
        filtros
    ) {

        // COMPROBAR ÁMBITO DEL EVENTO

        if (

            filtros.ambito === 'mis_eventos' &&

            evento.pertenece_equipo !== true

        ) {

            return false;

        }

        // COMPROBAR TIPO DE EVENTO

        if (

            filtros.tipo !== 'todos' &&

            filtros.tipo !== evento.tipo

        ) {

            return false;

        }


        // OBTENER FECHA EN HORARIO DE MADRID

        const formateador =
            new Intl.DateTimeFormat(

                'en-GB',

                {

                    timeZone: ZONA_HORARIA,

                    year: 'numeric',

                    month: '2-digit',

                    day: '2-digit'

                }

            );


        const partes = Object.fromEntries(

            formateador

                .formatToParts(
                    new Date(evento.fecha_hora)
                )

                .map(parte => [

                    parte.type,

                    parte.value

                ])

        );


        const fechaEvento =

            `${partes.year}-${partes.month}-${partes.day}`;


        // COMPROBAR INTERVALO DE FECHAS

        return (

            fechaEvento >= filtros.desde &&

            fechaEvento <= filtros.hasta

        );

    }

    // ========================================
    // ACTUALIZAR CALENDARIO TRAS CREACIÓN
    // ========================================

    async function actualizarCalendarioTrasCreacion(
        eventoCreado
    ) {

        estado.actualizacionTrasCreacion = true;


        try {


            // ESPERAR A QUE FINALICE UNA POSIBLE
            // CONSULTA DE EVENTOS EN CURSO

            while (

                estado.cargandoEventos &&

                !estado.redirigiendo

            ) {

                await new Promise(resolve =>

                    setTimeout(resolve, 100)

                );

            }


            if (estado.redirigiendo) {

                return false;

            }


            // RECUPERAR LOS FILTROS ACTUALES

            const filtros =
                obtenerFiltrosSeleccionados();

            const errorFiltros =
                validarFiltrosSeleccionados(filtros);


            // CONSERVAR INCLUSO LOS FILTROS
            // QUE TODAVÍA NO SEAN VÁLIDOS

            if (errorFiltros) {

                mostrarFiltrosInvalidos(
                    errorFiltros
                );

                mostrarConfirmacionCalendario(

                    'Corrige los filtros actuales ' +
                    'para visualizar los eventos.'

                );

                return false;

            }


            // COMPROBAR SI EL EVENTO COINCIDE

            const coincide =
                eventoCoincideConFiltros(

                    eventoCreado,

                    filtros

                );


            // ACTUALIZAR LISTADO Y CONTADOR

            const actualizado =
                await cargarEventos(filtros);


            if (estado.redirigiendo) {

                return false;

            }


            // ERROR AL ACTUALIZAR EL LISTADO

            if (!actualizado) {

                mostrarConfirmacionCalendario(

                    'El evento se ha guardado, pero ' +
                    'no se ha podido actualizar el listado. ' +
                    'Utiliza el botón Reintentar.'

                );

                return false;

            }


            // EVENTO FUERA DE LOS FILTROS

            if (!coincide) {

                mostrarConfirmacionCalendario(

                    'El evento creado no coincide con ' +
                    'los filtros actuales. Modifica los ' +
                    'filtros para visualizarlo.'

                );

                return true;

            }


            // COMPROBAR QUE APARECE EN EL LISTADO

            const eventoVisible =
                estado.eventos.some(

                    evento => evento.id === eventoCreado.id

                );


            if (!eventoVisible) {

                mostrarConfirmacionCalendario(

                    'El evento se ha guardado, pero ' +
                    'no aparece en el listado actualizado. ' +
                    'Vuelve a consultar el calendario.'

                );

                return true;

            }


            // ACTUALIZACIÓN CORRECTA

            mostrarConfirmacionCalendario();

            return true;

        } catch (error) {

            console.error(

                'Error al actualizar el calendario ' +
                'después de crear un evento:',

                error

            );

            if (!estado.redirigiendo) {

                mostrarConfirmacionCalendario(

                    'El evento se ha guardado correctamente, ' +
                    'pero no se ha podido actualizar ' +
                    'el calendario.'

                );

            }

            return false;

        } finally {

            estado.actualizacionTrasCreacion = false;

        }

    }

    // ========================================
    // CONFIRMAR CREACIÓN DEL EVENTO
    // ========================================

    function confirmarCreacionEvento(eventoCreado) {

        // CONSERVAR EVENTO CONFIRMADO

        estado.ultimoEventoCreado = eventoCreado;

        estado.resultadoCreacionPendiente = false;

        estado.errorCreacionEvento = '';

        estado.confirmacionCreacionEvento = '';


        // RESTABLECER FORMULARIO

        elementos.crearForm.reset();

        estado.camposEventoModificados.clear();

        elementos.eventoFecha.min =
            obtenerFechaActual();


        // RESTABLECER VALIDACIONES

        actualizarValidacionFormulario();


        // CERRAR ACORDEÓN

        elementos.crearPanel.hidden = true;

        elementos.crearToggle.setAttribute(

            'aria-expanded',

            'false'

        );


        // MOSTRAR CONFIRMACIÓN EXTERNA

        mostrarConfirmacionCalendario();


        // VOLVER A LA PARTE SUPERIOR

        const contenedorPrincipal =
            document.querySelector('.private-main');

        if (contenedorPrincipal) {

            contenedorPrincipal.scrollTo({

                top: 0,

                behavior: 'instant'

            });

        } else {

            window.scrollTo({

                top: 0,

                behavior: 'instant'

            });

        }

    }

    // ========================================
    // CREAR EVENTO
    // ========================================

    async function crearEvento(evento) {

        evento.preventDefault();


        // EVITAR ENVÍOS NO AUTORIZADOS
        // O SIMULTÁNEOS

        if (

            estado.guardandoEvento ||

            estado.actualizacionTrasCreacion ||

            estado.cargandoEquipos ||

            estado.resultadoCreacionPendiente ||

            estado.redirigiendo ||

            !estado.puedeCrearEventos

        ) {

            return false;

        }


        // LIMPIAR MENSAJES ANTERIORES

        limpiarMensajesCreacion();


        // OBTENER Y VALIDAR DATOS

        const datos =
            obtenerDatosFormularioEvento();

        const validacion =
            actualizarValidacionFormulario(true);

        if (!validacion.valido) {

            return false;

        }


        // PREPARAR SOLICITUD

        const datosEvento =
            prepararDatosCreacionEvento(

                datos,

                validacion

            );


        // INICIAR GUARDADO

        estado.guardandoEvento = true;

        bloquearFormularioEvento(true);

        mostrarMensajeCreacion();


        let eventoCreado = null;


        try {


            // ENVIAR SOLICITUD

            const data = await solicitarJSON(

                API.eventos,

                {

                    method: 'POST',

                    headers: {

                        'Content-Type':
                            'application/json'

                    },

                    body: JSON.stringify(
                        datosEvento
                    )

                }

            );


            // VALIDAR RESPUESTA

            eventoCreado =
                validarRespuestaCreacionEvento(data);


            // CONFIRMAR CREACIÓN

            confirmarCreacionEvento(
                eventoCreado
            );

            // ACTUALIZAR CALENDARIO

            await actualizarCalendarioTrasCreacion(
                eventoCreado
            );

            return true;

        } catch (error) {


            // ERROR POSTERIOR A UNA CREACIÓN
            // YA CONFIRMADA

            if (eventoCreado !== null) {

                console.error(

                    'Error al actualizar el formulario ' +
                    'después de crear el evento:',

                    error

                );

                estado.ultimoEventoCreado =
                    eventoCreado;

                estado.resultadoCreacionPendiente =
                    true;

                estado.confirmacionCreacionEvento = '';

                estado.errorCreacionEvento =
                    'El evento se ha creado correctamente, ' +
                    'pero no se ha podido actualizar el ' +
                    'formulario. Recarga la página.';

                mostrarMensajeCreacion();

                return true;

            }


            // ERROR DE LA SOLICITUD

            gestionarErrorCreacionEvento(error);

            return false;

        } finally {


            // FINALIZAR GUARDADO

            estado.guardandoEvento = false;

            bloquearFormularioEvento(false);

        }

    }

    // ========================================
    // ESTABLECER ESTADO DEL ACORDEÓN
    // ========================================

    function establecerEstadoAcordeon(abierto) {

        if (

            estado.redirigiendo ||

            estado.guardandoEvento

        ) {

            return;

        }

        const puedeAbrir =

            estado.puedeCrearEventos &&

            !estado.cargandoEquipos &&

            estado.equiposAutorizados.length > 0;

        const mostrar =

            abierto && puedeAbrir;


        // ACTUALIZAR VISIBILIDAD

        elementos.crearPanel.hidden = !mostrar;


        // ACTUALIZAR ESTADO ACCESIBLE

        elementos.crearToggle.setAttribute(

            'aria-expanded',

            String(mostrar)

        );


        // ACTUALIZAR FECHA MÍNIMA

        if (mostrar) {

            ocultarConfirmacionCalendario();

            elementos.eventoFecha.min =
                obtenerFechaActual();

            actualizarValidacionFormulario();

        }

    }


    // ========================================
    // ALTERNAR ACORDEÓN DE CREACIÓN
    // ========================================

    function alternarAcordeonCreacion() {

        const abierto =

            elementos.crearToggle.getAttribute(
                'aria-expanded'
            ) === 'true';

        establecerEstadoAcordeon(!abierto);

    }

    // ========================================
    // PREPARAR FORMULARIO
    // ========================================

    function prepararFormulario() {

        elementos.eventoFecha.min =
            obtenerFechaActual();

        elementos.crearGuardar.disabled = true;

        elementos.crearToggle.disabled = true;

        elementos.crearPanel.hidden = true;

        elementos.crearToggle.setAttribute(
            'aria-expanded',
            'false'
        );

    }

    // ========================================
    // REGISTRAR ACCIONES DEL CALENDARIO
    // ========================================

    function registrarAcciones() {

        // ====================================
        // ACORDEÓN DE CREACIÓN DE EVENTOS
        // ====================================

        elementos.crearToggle.addEventListener(

            'click',

            alternarAcordeonCreacion

        );

        // ====================================
        // VALIDACIONES DEL FORMULARIO
        // ====================================

        registrarValidacionesFormulario();

        // ====================================
        // FILTROS POR ÁMBITO
        // ====================================

        const botonesAmbito = elementos.filtrosAmbito
            .querySelectorAll('[data-ambito]');

        botonesAmbito.forEach(boton => {

            boton.addEventListener(
                'click',
                () => {

                    if (

                        estado.cargandoEventos ||

                        estado.redirigiendo

                    ) {

                        return;

                    }

                    const ambito = boton.dataset.ambito;

                    if (!AMBITOS_EVENTO.includes(ambito)) {

                        return;

                    }

                    if (estado.ambitoSeleccionado === ambito) {

                        return;

                    }

                    estado.ambitoSeleccionado = ambito;

                    actualizarAmbitoSeleccionado();

                    aplicarFiltros();

                }
            );

        });

        // ====================================
        // FILTROS POR TIPO
        // ====================================

        const botones = elementos.filtrosTipo
            .querySelectorAll('[data-tipo]');

        botones.forEach(boton => {

            boton.addEventListener(
                'click',
                () => {

                    if (

                        estado.cargandoEventos ||

                        estado.redirigiendo

                    ) {

                        return;

                    }

                    const tipo = boton.dataset.tipo;

                    if (!TIPOS_EVENTO.includes(tipo)) {

                        return;

                    }

                    estado.tipoSeleccionado = tipo;

                    actualizarTipoSeleccionado();

                    aplicarFiltros();

                }
            );

        });


        // ====================================
        // FILTROS POR FECHA
        // ====================================

        elementos.desde.addEventListener(
            'change',
            aplicarFiltros
        );

        elementos.hasta.addEventListener(
            'change',
            aplicarFiltros
        );


        // ====================================
        // REINTENTAR CONSULTA
        // ====================================

        elementos.reintentar.addEventListener(
            'click',
            () => {

                if (

                    estado.cargandoEventos ||

                    estado.redirigiendo

                ) {

                    return;

                }

                cargarEventos(
                    estado.filtrosSolicitados
                );

            }
        );

        // ====================================
        // CREACIÓN DE EVENTOS
        // ====================================

        elementos.crearForm.addEventListener(

            'submit',

            crearEvento

        );
    } 

    // ========================================
    // INICIALIZAR CALENDARIO
    // ========================================

    async function inicializarCalendario() {

        if (estado.inicializado) {

            return;

        }

        try {

            comprobarElementos();

            estado.inicializado = true;


            // OBTENER USUARIO

            const usuario = await cargarUsuario();


            // INICIALIZAR COMPONENTES COMUNES

            inicializarLayout(
                usuario,
                'calendario'
            );


            // PREPARAR INTERFAZ

            prepararFormulario();

            registrarAcciones();


            // MOSTRAR CONTENIDO PRIVADO

            elementos.pageMessage.hidden = true;

            elementos.pageContent.hidden = false;


            // RECUPERAR FILTROS DE NAVEGACIÓN

            const filtrosRecuperados =
                recuperarFiltrosNavegacion();


            // CARGAR DATOS EN PARALELO

            await Promise.all([

                cargarEquiposAutorizados(),

                cargarEventos(filtrosRecuperados)

            ]);

        } catch (error) {

            if (estado.redirigiendo) {

                return;

            }

            console.error(
                'Error al inicializar el calendario:',
                error
            );

            if (elementos.pageContent) {

                elementos.pageContent.hidden = true;

            }

            if (elementos.pageMessage) {

                mostrarMensaje(

                    elementos.pageMessage,

                    'No se ha podido cargar el calendario. ' +

                    'Recarga la página para reintentar.',

                    'error'

                );

            }

        }

    }


    // ========================================
    // EJECUTAR INICIALIZACIÓN
    // ========================================

    inicializarCalendario();

})();