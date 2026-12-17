'use strict';

// Padel Roster — Administración, paso 14.8.3
(() => {
    const $ = id => document.getElementById(id);
    const collator = new Intl.Collator('es', { sensitivity: 'base' });
    const counters = [...document.querySelectorAll('[data-player-filter]')];
    const toggles = [...document.querySelectorAll('.admin-section-toggle')];
    const list = { jugadores: [], equipos: [], contadores: {}, estado: 'todos', equipo: 'todos', busqueda: '', cargando: false };
    let detail = null;
    let deleteInProgress = false;
    let saveInProgress = false;
    let deleteTargetId = null;
    let detailRequest = 0;
    let detailId = null;
    let equipoOrigenJugador = null;
    let previousScroll = 0;
    let previousFocus = null;
    const main = document.querySelector('.private-main');

    function message(id, text = '', type = '') {
        const el = $(id);
        el.textContent = text;
        el.classList.remove('error', 'success');
        if (type) el.classList.add(type);
    }

    function node(tag, cls, text) {
        const el = document.createElement(tag);
        if (cls) el.className = cls;
        if (text !== undefined) el.textContent = text;
        return el;
    }

    async function getJSON(url) {
        const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
        if (response.status === 401 || response.status === 403) {
            window.location.replace(response.status === 401 ? '/login.html' : '/dashboard');
            throw new Error('Acceso no autorizado.');
        }
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'No se ha podido completar la solicitud.');
        return data;
    }

    // ========================================
    // INVITACIONES
    // ========================================

    function construirMensajeInvitacion(nombreClub, url) {

        return [

            `🎾 *¡Únete a ${nombreClub.toUpperCase()}!*`,

            '',

            'Regístrate en Padel Roster para formar parte de nuestro club y participar en nuestros eventos.',

            '',

            '📝 Completa tu registro a través del siguiente enlace:',

            '',

            url,

            '',

            '¡Nos vemos en la pista! 🎾'

        ].join('\n');

    }


    // ========================================
    // CONSTRUIR URL DE WHATSAPP
    // ========================================

    function construirUrlWhatsAppInvitacion(nombreClub, url) {

        const texto =
            construirMensajeInvitacion(nombreClub, url);

        return 'https://wa.me/?text='
            + encodeURIComponent(texto);

    }


    // ========================================
    // INICIALIZAR INVITACIÓN
    // ========================================

    function initInvitation(user) {

        const share = $('shareInvitationButton');

        share.disabled = true;

        message('invitationMessage');


        // COMPROBAR SI EL REGISTRO ESTÁ ABIERTO

        const open = (

            user.club_registro_activo
            ?? user.registro_activo

        ) === true;


        $('invitationClosedMessage').hidden = open;


        if (!open) {

            return;

        }


        // VALIDAR DATOS DEL CLUB

        const slug = String(user.club_slug ?? '')
            .trim()
            .toLowerCase();

        const nombreClub =
            typeof user.club_nombre === 'string'
                ? user.club_nombre.trim()
                : '';


        if (

            !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)

            || slug.length > 100

            || !nombreClub

        ) {

            message(
                'invitationMessage',
                'No se ha podido obtener el enlace de registro.',
                'error'
            );

            return;

        }


        // GENERAR ENLACE DE REGISTRO

        const url = new URL(

            `/registro/${slug}`,

            window.location.origin

        ).href;


        // HABILITAR BOTÓN COMPARTIR

        share.disabled = false;


        // COMPARTIR INVITACIÓN POR WHATSAPP

        share.addEventListener('click', () => {

            if (share.disabled) {

                return;

            }


            message('invitationMessage');


            try {

                const urlWhatsApp =
                    construirUrlWhatsAppInvitacion(
                        nombreClub,
                        url
                    );


                window.open(

                    urlWhatsApp,

                    '_blank',

                    'noopener,noreferrer'

                );

            } catch (error) {

                console.error(
                    'Error al compartir invitación por WhatsApp:',
                    error
                );


                message(
                    'invitationMessage',
                    'No se ha podido compartir la invitación. Inténtalo de nuevo.',
                    'error'
                );

            }

        });

    }

    // Listado y filtros
    const normalize = value => String(value ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const gender = value => ({ masculino: 'Masculino', femenino: 'Femenino' })[value] || 'No disponible';
    const teamType = value => ({ masculino: 'Masculino', femenino: 'Femenino', mixto: 'Mixto' })[value] || 'No disponible';
    const position = value => ({ derecha: 'Derecha', reves: 'Revés' })[value] || 'No disponible';
    const byName = (a, b) => collator.compare(a.nombre, b.nombre) || a.id - b.id;

    function updateTeamFilter() {
        const select = $('playersTeamFilter');
        select.replaceChildren(new Option('Todos los equipos', 'todos'), new Option('Sin equipo asignado', 'pendientes'));
        for (const team of [...list.equipos].sort(byName)) select.add(new Option(team.nombre, String(team.id)));
        if (![...select.options].some(o => o.value === list.equipo)) {
            list.equipo = 'todos'; list.estado = 'todos';
        }
        select.value = list.equipo;
    }

    function playerRow(player) {
        const row = node('li', 'player-row');
        row.dataset.jugadorId = player.id;
        const header = node('div', 'player-row-header');
        const name = node('button', 'player-name', player.nombre);
        name.type = 'button';
        name.addEventListener('click', () => openDetail(player.id, name));
        const active = player.estado === 'activo';
        header.append(name, node('span', `player-status ${active ? 'activo' : 'pendiente'}`, active ? 'Activo' : 'Pendiente'));
        const teams = node('div', 'player-teams');
        teams.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="7" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M17 3a4 4 0 0 1 0 8M22 21v-2a7 7 0 0 0-4-6"/></svg>';
        teams.append(node('span', 'player-teams-text', player.equipos.map(t => t.nombre).join(', ') || 'Sin equipo asignado'));
        row.append(header, node('p', 'player-gender', gender(player.genero)), teams);
        return row;
    }

    function renderList() {
        $('registeredPlayersCount').textContent = list.contadores.registrados ?? 0;
        $('assignedPlayersCount').textContent = list.contadores.asignados ?? 0;
        $('pendingPlayersCount').textContent = list.contadores.pendientes ?? 0;
        for (const button of counters) {
            const selected = button.dataset.playerFilter === list.estado;
            button.classList.toggle('is-selected', selected);
            button.setAttribute('aria-pressed', String(selected));
        }
        const filtered = list.jugadores.filter(p => {
            if (list.estado === 'activos' && p.estado !== 'activo') return false;
            if (list.estado === 'pendientes' && p.estado !== 'pendiente') return false;
            if (list.equipo === 'pendientes' && p.equipos.length) return false;
            if (!['todos', 'pendientes'].includes(list.equipo) && !p.equipos.some(t => String(t.id) === list.equipo)) return false;
            return normalize(p.nombre).includes(normalize(list.busqueda));
        }).sort(byName);
        $('playersResultsCount').textContent = `${filtered.length} de ${list.jugadores.length} jugadores`;
        $('playersList').replaceChildren(...filtered.map(playerRow));
        $('playersEmpty').hidden = filtered.length !== 0;
        $('playersEmptyMessage').textContent = list.jugadores.length ? 'No se han encontrado jugadores.' : 'Todavía no hay jugadores registrados.';
    }

    async function loadPlayers() {
        if (list.cargando) return;
        list.cargando = true;
        $('playersContent').hidden = true;
        $('retryPlayersButton').hidden = true;
        message('playersMessage', 'Cargando jugadores...');
        try {
            const data = await getJSON('/api/admin/jugadores');
            if (!Array.isArray(data.jugadores) || !Array.isArray(data.equipos) || !data.contadores || !['registrados','asignados','pendientes'].every(k => Number.isInteger(data.contadores[k]) && data.contadores[k] >= 0)) throw new Error('Respuesta del listado no válida.');
            Object.assign(list, { jugadores: data.jugadores, equipos: data.equipos, contadores: data.contadores });
            updateTeamFilter(); renderList();
            message('playersMessage');
            $('playersContent').hidden = false;
        } catch (error) {
            console.error('Error al cargar jugadores:', error);
            message('playersMessage', 'No se ha podido cargar el listado de jugadores.', 'error');
            $('retryPlayersButton').hidden = false;
        } finally { list.cargando = false; }
    }

    function initList() {
        for (const button of counters) button.addEventListener('click', () => {
            list.estado = button.dataset.playerFilter;
            list.equipo = 'todos'; $('playersTeamFilter').value = 'todos'; renderList();
        });
        $('playersSearch').addEventListener('input', event => { list.busqueda = event.target.value; renderList(); });
        $('playersTeamFilter').addEventListener('change', event => {
            list.equipo = event.target.value;
            list.estado = list.equipo === 'todos' ? 'todos' : list.equipo === 'pendientes' ? 'pendientes' : 'activos';
            renderList();
        });
        $('clearPlayersFilters').addEventListener('click', () => {
            list.estado = list.equipo = 'todos'; list.busqueda = '';
            $('playersSearch').value = ''; $('playersTeamFilter').value = 'todos'; renderList();
        });
        $('retryPlayersButton').addEventListener('click', loadPlayers);
    }

    // Ficha individual: los cambios son exclusivamente locales.
    function dirty() {
        return !!detail && detail.equipos.some(t => t.selected !== t.asignado || t.captain !== t.es_capitan);
    }

    // Eliminación de jugadores
    function getDeletePlayerReason() {
        if (saveInProgress) return 'Hay cambios que se están guardando.';
        if (deleteInProgress) return 'Hay una operación de eliminación en curso.';
        if (!detail || !detail.jugador) return 'La ficha del jugador no está disponible.';
        const jugador = detail.jugador;
        if (jugador.rol === 'admin') return 'No está permitida la eliminación de administradores.';
        if (jugador.rol !== 'jugador') return 'No se permite eliminar este tipo de usuario.';
        if (dirty()) return 'Debes resolver los cambios pendientes antes de eliminar al jugador.';
        if (!Number.isInteger(jugador.total_equipos) || jugador.total_equipos < 0) return 'No se han podido comprobar las asignaciones del jugador.';
        if (jugador.total_equipos > 0) return 'Para eliminar este jugador, primero debes desasignarlo de todos sus equipos.';
        if (jugador.estado !== 'pendiente' || jugador.es_capitan !== false) return 'El estado del jugador no permite su eliminación.';
        return '';
    }

    function updateDeletePlayerAvailability() {
        const razon = getDeletePlayerReason();
        $('deletePlayerButton').disabled = razon !== '';
        $('deletePlayerReason').textContent = razon;
        $('deletePlayerReason').hidden = razon === '';
    }

    function resetDeletePlayerUI() {
        closeDeletePlayerDialog();
        $('deletePlayerButton').disabled = true;
        $('deletePlayerButtonText').textContent = 'Eliminar jugador';
        $('deletePlayerReason').textContent = '';
        $('deletePlayerReason').hidden = true;
        $('deletePlayerMessage').textContent = '';
        $('deletePlayerMessage').hidden = true;
    }

    function resetDeletePlayerDialog() {
        deleteTargetId = null;
        $('deletePlayerDialogName').textContent = '';
        $('deletePlayerDialogEmail').textContent = '';
        const mensaje = $('deletePlayerDialogMessage');
        mensaje.textContent = '';
        mensaje.hidden = true;
        mensaje.classList.remove('is-error');
        const confirmar = $('confirmDeletePlayerButton');
        confirmar.disabled = true;
        confirmar.classList.remove('is-loading');
        $('confirmDeletePlayerButtonText').textContent = 'Eliminar';
        $('cancelDeletePlayerButton').disabled = false;
    }

    function openDeletePlayerDialog() {
        if (getDeletePlayerReason() !== '') {
            updateDeletePlayerAvailability();
            return;
        }
        const modal = $('deletePlayerDialog');
        if (modal.open || $('playerDetailContent').hidden || $('playerDetailView').hidden) return;
        const jugador = detail.jugador;
        if (!Number.isInteger(jugador.id) || jugador.id <= 0 || jugador.id !== detailId) return;
        resetDeletePlayerDialog();
        deleteTargetId = jugador.id;
        $('deletePlayerDialogName').textContent = jugador.nombre;
        $('deletePlayerDialogEmail').textContent = jugador.email;
        $('confirmDeletePlayerButton').disabled = false;
        modal.showModal();
        $('cancelDeletePlayerButton').focus();
    }

    function closeDeletePlayerDialog() {
        if (deleteInProgress) return;
        const modal = $('deletePlayerDialog');
        if (modal.open) modal.close();
        resetDeletePlayerDialog();
    }

    function setDeleteLoading(loading) {
        deleteInProgress = loading;
        const confirmar = $('confirmDeletePlayerButton');
        const cancelar = $('cancelDeletePlayerButton');
        const mensaje = $('deletePlayerDialogMessage');
        confirmar.disabled = loading;
        cancelar.disabled = loading;
        confirmar.classList.toggle('is-loading', loading);
        $('confirmDeletePlayerButtonText').textContent = loading ? 'Eliminando...' : 'Eliminar';
        $('deletePlayerButtonText').textContent = loading ? 'Eliminando...' : 'Eliminar jugador';
        if (loading) {
            mensaje.classList.remove('is-error');
            mensaje.textContent = 'Eliminando jugador...';
            mensaje.hidden = false;
        }
        updateDeletePlayerAvailability();
    }

    function showDetailDeleteError(text) {
        const el = $('deletePlayerMessage');
        el.textContent = text;
        el.hidden = !text;
    }

    function showListActionMessage(text, variant = 'success') {
        const el = $('playersActionMessage');
        el.textContent = text;
        el.classList.remove('is-error', 'is-info');
        if (variant === 'error') el.classList.add('is-error');
        else if (variant === 'info') el.classList.add('is-info');
        el.hidden = !text;
    }

    async function confirmDeletePlayer() {
        const modal = $('deletePlayerDialog');
        if (!modal.open || deleteInProgress || deleteTargetId === null) return;
        const razon = getDeletePlayerReason();
        const mensaje = $('deletePlayerDialogMessage');
        if (razon !== '' || !detail || !detail.jugador || deleteTargetId !== detailId || deleteTargetId !== detail.jugador.id) {
            mensaje.textContent = razon || 'El jugador seleccionado ya no coincide con la ficha actual.';
            mensaje.classList.add('is-error');
            mensaje.hidden = false;
            $('confirmDeletePlayerButton').disabled = true;
            return;
        }

        const targetId = deleteTargetId;
        const targetName = detail.jugador.nombre;
        showDetailDeleteError('');
        setDeleteLoading(true);

        try {
            const response = await fetch(`/api/admin/jugadores/${encodeURIComponent(targetId)}`, {
                method: 'DELETE',
                credentials: 'same-origin',
                cache: 'no-store'
            });
            if (response.status === 401 || response.status === 403) {
                window.location.replace(response.status === 401 ? '/login.html' : '/dashboard');
                return;
            }
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                const errMsg = data.message || 'No se ha podido eliminar el jugador.';
                mensaje.textContent = errMsg;
                mensaje.classList.add('is-error');
                mensaje.hidden = false;
                showDetailDeleteError(errMsg);
                return;
            }

            deleteInProgress = false;
            closeDeletePlayerDialog();
            closeDetail(false);
            showListActionMessage(data.message || `Jugador "${targetName}" eliminado correctamente.`, 'success');
            await loadPlayers();
            const firstButton = $('playersList').querySelector('.player-name');
            if (firstButton) firstButton.focus({ preventScroll: true });
            else if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
            main.scrollTop = 0;
        } catch (error) {
            console.error('Error al eliminar jugador:', error);
            const errMsg = 'Error de conexión al eliminar el jugador.';
            mensaje.textContent = errMsg;
            mensaje.classList.add('is-error');
            mensaje.hidden = false;
            showDetailDeleteError(errMsg);
        } finally {
            if (deleteInProgress) setDeleteLoading(false);
            else $('deletePlayerButtonText').textContent = 'Eliminar jugador';
        }
    }

    function initDeletePlayerDialog() {
        const modal = $('deletePlayerDialog');
        $('deletePlayerButton').addEventListener('click', openDeletePlayerDialog);
        $('cancelDeletePlayerButton').addEventListener('click', closeDeletePlayerDialog);
        $('confirmDeletePlayerButton').addEventListener('click', confirmDeletePlayer);
        modal.addEventListener('cancel', event => {
            event.preventDefault();
            if (!deleteInProgress) closeDeletePlayerDialog();
        });
        modal.addEventListener('close', () => {
            if (modal.open) return;
            resetDeletePlayerDialog();
            const boton = $('deletePlayerButton');
            if (detail && !$('playerDetailView').hidden && !boton.disabled && boton.getClientRects().length > 0) boton.focus();
        });
    }

    function confirmDiscard() {
        if (saveInProgress) return false;

        return !dirty() ||
            window.confirm(
                'Hay cambios sin guardar. ¿Quieres descartarlos?'
            );
    }
    function updateChanges() {
        const hasChanges = dirty();

        message(
            'playerDetailChangesMessage',
            saveInProgress
                ? 'Guardando cambios...'
                : hasChanges
                    ? 'Tienes cambios pendientes de guardar.'
                    : ''
        );

        $('savePlayerChangesButton').disabled =
            !hasChanges || saveInProgress || deleteInProgress;

        updateDeletePlayerAvailability();
    }
    async function savePlayerChanges() {
        if (
            saveInProgress ||
            deleteInProgress ||
            !detail ||
            !dirty()
        ) {
            return;
        }

        const jugadorId = detail.jugador.id;

        if (
            !Number.isInteger(jugadorId) ||
            jugadorId <= 0 ||
            jugadorId !== detailId
        ) {
            return;
        }

        const equipos = detail.equipos
            .filter(team => team.selected)
            .map(team => ({
                equipo_id: team.id,
                es_capitan: team.captain === true
            }));

        const saveButton = $('savePlayerChangesButton');
        const originalText = saveButton.textContent;

        let saved = false;
        let resultMessage = '';
        let resultType = '';

        saveInProgress = true;

        saveButton.textContent = 'Guardando...';

        $('backToPlayersButton').disabled = true;

        $('playerDetailTeams')
            .querySelectorAll('input')
            .forEach(input => {
                input.disabled = true;
            });

        showDetailDeleteError('');
        updateChanges();

        try {
            const response = await fetch(
                `/api/admin/jugadores/${encodeURIComponent(jugadorId)}/equipos`,
                {
                    method: 'PUT',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ equipos })
                }
            );

            if (response.status === 401) {
                window.location.replace('/login.html');
                return;
            }

            if (response.status === 403) {
                window.location.replace('/dashboard');
                return;
            }

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    data.message ||
                    'No se han podido guardar los cambios.'
                );
            }

            if (
                response.status !== 200 ||
                data.jugador_id !== jugadorId
            ) {
                throw new Error(
                    'No se ha podido confirmar el guardado. Recarga la ficha.'
                );
            }

            saved = true;

            // Obtener los datos actualizados del backend.
            await loadDetail(jugadorId);

            // Actualizar el listado y sus contadores.
            await loadPlayers();

            if (detail && detail.jugador.id === jugadorId) {
                resultMessage =
                    data.message ||
                    'Los cambios se han guardado correctamente.';

                resultType = 'success';
            } else {
                message(
                    'playerDetailMessage',
                    'Los cambios se han guardado, pero no se ha podido actualizar la ficha. Pulsa Reintentar.',
                    'error'
                );
            }

        } catch (error) {
            console.error(
                'Error al guardar los cambios del jugador:',
                error
            );

            resultMessage = saved
                ? 'Los cambios se han guardado, pero no se ha podido actualizar la información.'
                : error.message ||
                'No se han podido guardar los cambios.';

            resultType = 'error';

        } finally {
            saveInProgress = false;

            saveButton.textContent = originalText;

            $('backToPlayersButton').disabled = false;

            if (detail && detail.jugador.id === jugadorId) {
                renderDetail();
            }

            updateChanges();

            if (resultMessage) {
                message(
                    'playerDetailChangesMessage',
                    resultMessage,
                    resultType
                );
            }
        }
    }
    function closeDetail(restore = true) {
        equipoOrigenJugador = null;

        $('backToPlayersButton').textContent =
            '← Volver a jugadores';
        resetDeletePlayerUI();
        ++detailRequest;
        detail = null; detailId = null;
        $('playerDetailView').hidden = true;
        $('playerDetailContent').hidden = true;
        $('playersListView').hidden = false;
        $('playerDetailTeams').replaceChildren();
        message('playerDetailMessage'); message('playerDetailChangesMessage');
        if (restore) {
            if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
            main.scrollTop = previousScroll;
        }
    }
    function occupancy(team) {
        return {
            players: team.total_jugadores - Number(team.asignado) + Number(team.selected),
            captains: team.total_capitanes - Number(team.es_capitan) + Number(team.captain)
        };
    }
    function teamCard(team) {
        const card = node('div', 'player-team-card');
        const row = node('div', 'player-team-row');
        const label = node('label', 'player-team-option');
        const assigned = node('input'); assigned.type = 'checkbox';
        const title = node('span', 'player-team-option-text');
        title.append(node('span', 'player-team-name', team.nombre), node('span', 'player-team-type', teamType(team.tipo)));
        label.append(assigned, title);
        const playerCount = node('span', 'player-team-occupancy');
        row.append(label, playerCount);
        const progress = node('div', 'player-team-progress');
        progress.setAttribute('role', 'progressbar');
        progress.setAttribute('aria-label', `Ocupación de jugadores de ${team.nombre}`);
        progress.setAttribute('aria-valuemin', '0');
        progress.setAttribute('aria-valuemax', String(team.max_jugadores));
        const fill = node('div', 'player-team-progress-fill'); progress.append(fill);
        const capRow = node('div', 'player-team-row');
        const capLabel = node('label', 'player-team-option');
        const captain = node('input'); captain.type = 'checkbox';
        captain.setAttribute('aria-label', `Capitán de ${team.nombre}`);
        capLabel.append(captain, node('span', 'player-team-option-text', 'Capitán del equipo'));
        const capCount = node('span', 'player-team-occupancy');
        capRow.append(capLabel, capCount);
        const note = node('p', 'player-team-note is-warning');
        card.append(row, progress, capRow, note);
        function refresh() {
            const { players, captains } = occupancy(team);
            const full = players >= team.max_jugadores;
            const capFull = captains >= team.max_capitanes;
            assigned.checked = team.selected;
            assigned.disabled =
                saveInProgress ||
                (!team.selected && (!team.permite_asignacion || full));
            captain.checked = team.captain;
            captain.disabled =
                saveInProgress ||
                !team.selected ||
                (!team.captain && (!team.permite_capitania || capFull));
            card.classList.toggle('is-assigned', team.selected);
            playerCount.textContent = `${players}/${team.max_jugadores}`;
            capCount.textContent = `${captains}/${team.max_capitanes}`;
            playerCount.classList.toggle('is-full', full);
            capCount.classList.toggle('is-full', capFull);
            progress.classList.toggle('is-full', full);
            progress.setAttribute('aria-valuenow', String(Math.min(players, team.max_jugadores)));
            fill.style.width = `${Math.min(100, 100 * players / team.max_jugadores)}%`;
            note.textContent = [full ? 'Equipo completo.' : '', team.max_capitanes === 0 ? 'Este equipo no admite capitanes.' : capFull ? 'Capitanías completas.' : ''].filter(Boolean).join(' ');
            note.hidden = !note.textContent;
            updateChanges();
        }
        assigned.addEventListener('change', () => {
            if (assigned.checked && (assigned.disabled || !team.permite_asignacion || occupancy(team).players >= team.max_jugadores)) { refresh(); return; }
            team.selected = assigned.checked;
            if (!team.selected) team.captain = false;
            refresh();
        });
        captain.addEventListener('change', () => {
            if (captain.checked && (captain.disabled || !team.selected || !team.permite_capitania || occupancy(team).captains >= team.max_capitanes)) { refresh(); return; }
            team.captain = captain.checked && team.selected;
            refresh();
        });
        refresh();
        return card;
    }

    function renderDetail() {
        const p = detail.jugador;
        $('playerDetailName').textContent = p.nombre;
        $('playerDetailRole').textContent = p.rol === 'admin' ? (p.es_capitan ? 'Administrador · Capitán' : 'Administrador') : p.es_capitan ? 'Capitán' : 'Jugador';
        const active = p.estado === 'activo';
        $('playerDetailStatus').className = `player-status ${active ? 'activo' : 'pendiente'}`;
        $('playerDetailStatus').textContent = active ? 'Activo' : 'Pendiente';
        $('playerDetailFullName').textContent = p.nombre;
        $('playerDetailNickname').textContent = p.apodo || '—';
        $('playerDetailEmail').textContent = p.email;
        $('playerDetailGender').textContent = gender(p.genero);
        $('playerDetailPosition').textContent = position(p.posicion_preferida);
        $('playerDetailTeams').replaceChildren(...detail.equipos.map(teamCard));
        $('playerDetailTeamsEmpty').hidden = detail.equipos.length !== 0;
        updateChanges();
    }

    async function loadDetail(id) {
        resetDeletePlayerUI();
        detail = null;
        const request = ++detailRequest;
        $('playerDetailContent').hidden = true;
        $('retryPlayerDetailButton').hidden = true;
        message('playerDetailMessage', 'Cargando ficha del jugador...');
        try {
            const data = await getJSON(`/api/admin/jugadores/${encodeURIComponent(id)}`);
            if (request !== detailRequest) return;
            if (!data.jugador || String(data.jugador.id) !== String(id) || !Array.isArray(data.equipos)) throw new Error('Respuesta de ficha no válida.');
            detail = { jugador: data.jugador, equipos: [...data.equipos].sort(byName).map(t => ({ ...t, selected: t.asignado === true, captain: t.es_capitan === true })) };
            renderDetail();
            message('playerDetailMessage');
            $('playerDetailContent').hidden = false;
        } catch (error) {
            if (request !== detailRequest) return;
            detail = null;
            console.error('Error al cargar ficha:', error);
            message('playerDetailMessage', error.message || 'No se ha podido cargar la ficha.', 'error');
            $('retryPlayerDetailButton').hidden = false;
        }
    }
    function openDetail(id, focus) {
        previousScroll = main.scrollTop; previousFocus = focus;
        detailId = id; detail = null;
        $('playersListView').hidden = true;
        $('playerDetailView').hidden = false;
        $('backToPlayersButton').focus({ preventScroll: true });
        main.scrollTop = 0;
        loadDetail(id);
    }

    /* =====================================
    NAVEGACIÓN ENTRE EQUIPOS Y JUGADORES
    ===================================== */

    function abrirJugadorDesdeEquipo(
        jugadorId,
        equipoId
    ) {

        if (
            !Number.isInteger(jugadorId) ||
            jugadorId <= 0 ||
            !Number.isInteger(equipoId) ||
            equipoId <= 0
        ) {
            return;
        }

        if (
            saveInProgress ||
            deleteInProgress ||
            window.AdminEquipos.estaGuardando()
        ) {
            return;
        }

        // Proteger las modificaciones del equipo.

        if (!window.AdminEquipos.confirmarSalida()) {
            return;
        }

        // Cerrar la ficha del equipo.

        window.AdminEquipos.cerrarDetalle();

        // Cerrar una posible ficha de jugador anterior.

        if (detailId !== null) {

            closeDetail(false);
        }

        // Recordar el equipo de procedencia.

        equipoOrigenJugador = equipoId;

        // Abrir el desplegable Jugadores.

        toggles.forEach(button => {

            setPanel(button, false);
        });

        setPanel(
            $('toggleJugadores'),
            true
        );

        // Adaptar el botón de regreso.

        $('backToPlayersButton').textContent =
            '← Volver al equipo';

        // Reutilizar la ficha existente.

        openDetail(
            jugadorId,
            $('toggleEquipos')
        );
    }


    async function volverDesdeJugador() {

        if (
            saveInProgress ||
            deleteInProgress ||
            window.AdminEquipos.estaGuardando()
        ) {
            return;
        }

        if (!confirmDiscard()) {
            return;
        }

        // Acceso desde el listado de jugadores.

        if (equipoOrigenJugador === null) {

            closeDetail();

            return;
        }

        // Acceso desde la ficha de un equipo.

        const equipoId = equipoOrigenJugador;

        closeDetail(false);

        toggles.forEach(button => {

            setPanel(button, false);
        });

        setPanel(
            $('toggleEquipos'),
            true
        );

        // Actualizar los datos del listado y
        // las ocupaciones de los equipos.

        await window.AdminEquipos.cargarEquipos();

        // Comprobar que seguimos en Equipos
        // y no hemos abierto otra ficha.

        if (
            $('toggleEquipos')
                .getAttribute('aria-expanded') !== 'true' ||
            $('teamsListView').hidden ||
            detailId !== null
        ) {
            return;
        }

        // Consultar nuevamente la ficha del equipo.

        window.AdminEquipos.abrirDetalle(equipoId);
    }

    function setPanel(button, open) {
        button.setAttribute('aria-expanded', String(open));
        $(button.getAttribute('aria-controls')).hidden = !open;
        button.closest('.admin-section').classList.toggle('is-open', open);
    }
    function initPanels() {

        for (const button of toggles) {

            setPanel(button, false);

            button.addEventListener('click', () => {

                // Impedir cambios de panel durante
                // operaciones de escritura.

                if (
                    saveInProgress ||
                    deleteInProgress ||
                    window.AdminEquipos.estaGuardando()
                ) {
                    return;
                }

                // Comprobar los cambios de jugadores.

                if (
                    detailId !== null &&
                    !confirmDiscard()
                ) {
                    return;
                }

                // Comprobar los cambios de equipos.

                if (!window.AdminEquipos.confirmarSalida()) {
                    return;
                }

                const wasOpen =
                    button.getAttribute('aria-expanded')
                        === 'true';

                // Cerrar las vistas individuales.

                if (detailId !== null) {

                    closeDetail(false);
                }

                window.AdminEquipos.cerrarCreacion();

                // Mantener un único panel abierto.

                toggles.forEach(t => {

                    setPanel(t, false);
                });

                if (!wasOpen) {

                    setPanel(button, true);

                    if (button.id === 'toggleJugadores') {

                        loadPlayers();

                    } else if (
                        button.id === 'toggleEquipos'
                    ) {

                        window.AdminEquipos.cargarEquipos();
                    }
                }
            });
        }
    }
    function initDetail() {

        // Regresar al listado de jugadores
        // o al equipo de origen.

        $('backToPlayersButton').addEventListener(
            'click',
            volverDesdeJugador
        );

        // Reintentar la consulta del jugador.

        $('retryPlayerDetailButton').addEventListener(
            'click',
            () => {

                if (detailId !== null) {

                    loadDetail(detailId);
                }
            }
        );

        // Proteger recargas y cierre de pestaña.

        window.addEventListener(
            'beforeunload',
            event => {

                if (
                    dirty() ||
                    saveInProgress ||
                    deleteInProgress ||
                    window.AdminEquipos
                        .hayCambiosSinGuardar() ||
                    window.AdminEquipos
                        .estaGuardando()
                ) {

                    event.preventDefault();

                    event.returnValue = '';
                }
            }
        );

        // Proteger la navegación y el logout.

        document.addEventListener(
            'click',
            event => {

                const target = event.target.closest(
                    '#bottomNav a, #logoutButton'
                );

                if (!target) {
                    return;
                }

                // Bloquear operaciones en curso.

                if (
                    saveInProgress ||
                    deleteInProgress ||
                    window.AdminEquipos.estaGuardando()
                ) {

                    event.preventDefault();

                    event.stopImmediatePropagation();

                    return;
                }

                // Comprobar cambios de jugadores.

                if (dirty() && !confirmDiscard()) {

                    event.preventDefault();

                    event.stopImmediatePropagation();

                    return;
                }

                // Comprobar cambios de equipos.

                if (!window.AdminEquipos.confirmarSalida()) {

                    event.preventDefault();

                    event.stopImmediatePropagation();

                    return;
                }

                // Descartar los cambios confirmados.

                if (detailId !== null) {

                    closeDetail(false);
                }

                window.AdminEquipos.cerrarCreacion();

            },
            true
        );

        // Guardar cambios del jugador.

        $('savePlayerChangesButton').addEventListener(
            'click',
            savePlayerChanges
        );

        // Inicializar eliminación de jugadores.

        initDeletePlayerDialog();
    }
    async function init() {
        $('adminContent').hidden = true;
        try {
            const data = await getJSON('/api/auth/me');
            const user = data.usuario;
            if (!user) throw new Error('Usuario no disponible.');
            if (user.rol !== 'admin') { location.replace('/dashboard'); return; }
            inicializarLayout(user, 'admin');
            document.title = `Administración | ${user.club_nombre || 'Padel Roster'}`;
            initList();
            window.AdminEquipos.inicializar({
                abrirJugador: abrirJugadorDesdeEquipo
            });
            initPanels();
            initInvitation(user);
            initDetail();
            message('adminMessage');
            $('adminContent').hidden = false;
        } catch (error) {
            console.error('Error al cargar administración:', error);
            message('adminMessage', 'No se ha podido cargar el panel de administración.', 'error');
        }
    }
    init();
})();