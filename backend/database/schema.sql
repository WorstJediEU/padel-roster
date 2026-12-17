BEGIN;


-- =========================
-- TABLA CLUBS
-- =========================

CREATE TABLE clubs (

    id SERIAL PRIMARY KEY,

    nombre VARCHAR(100) NOT NULL,

    sede VARCHAR(150) NOT NULL,

    slug VARCHAR(100) UNIQUE NOT NULL,

    registro_activo BOOLEAN NOT NULL DEFAULT TRUE,

    color_primario VARCHAR(7)
        NOT NULL DEFAULT '#FFD600',

    color_secundario VARCHAR(7)
        NOT NULL DEFAULT '#101010',

    logo_url TEXT,

    CONSTRAINT clubs_color_primario_check
        CHECK (color_primario ~ '^#[0-9A-Fa-f]{6}$'),

    CONSTRAINT clubs_color_secundario_check
        CHECK (color_secundario ~ '^#[0-9A-Fa-f]{6}$')

);


-- =========================
-- TABLA EQUIPOS
-- =========================

CREATE TABLE equipos (
    id SERIAL PRIMARY KEY,

    nombre VARCHAR(100) NOT NULL,

    club_id INTEGER NOT NULL
        REFERENCES clubs(id),

    horario_local VARCHAR(100),

    max_jugadores INTEGER NOT NULL
        CHECK (max_jugadores > 0),

    max_capitanes INTEGER NOT NULL DEFAULT 2,

    tipo VARCHAR(10) NOT NULL,
    archivado BOOLEAN NOT NULL DEFAULT FALSE,

    CONSTRAINT equipos_tipo_check
        CHECK (
            tipo IN (
                'masculino',
                'femenino',
                'mixto'
            )
        ),

    CONSTRAINT equipos_max_capitanes_check
        CHECK (
            max_capitanes >= 0
            AND max_capitanes <= max_jugadores
        ),

    UNIQUE (id, club_id)
);


-- =========================
-- TABLA USUARIOS
-- =========================

CREATE TABLE usuarios (

    id SERIAL PRIMARY KEY,

    nombre VARCHAR(100) NOT NULL,

    apodo VARCHAR(50),

    email VARCHAR(255) UNIQUE NOT NULL,

    password VARCHAR(255) NOT NULL,

    club_id INTEGER NOT NULL REFERENCES clubs(id),

    rol VARCHAR(30) NOT NULL DEFAULT 'jugador',

    genero VARCHAR(10) NOT NULL
        CHECK (genero IN ('masculino', 'femenino')),

    posicion_preferida VARCHAR(20) NOT NULL
        CHECK (posicion_preferida IN ('derecha', 'reves')),

    CONSTRAINT usuarios_rol_check
        CHECK (rol IN ('jugador', 'admin')),

    UNIQUE (id, club_id)

);


-- =========================
-- TABLA USUARIO_EQUIPOS
-- =========================

CREATE TABLE usuario_equipos (

    usuario_id INTEGER NOT NULL,

    equipo_id INTEGER NOT NULL,

    club_id INTEGER NOT NULL,

    es_capitan BOOLEAN NOT NULL DEFAULT FALSE,

    PRIMARY KEY (usuario_id, equipo_id),

    FOREIGN KEY (usuario_id, club_id)
        REFERENCES usuarios(id, club_id),

    FOREIGN KEY (equipo_id, club_id)
        REFERENCES equipos(id, club_id)

);

CREATE UNIQUE INDEX equipos_club_nombre_unique
ON equipos (club_id, LOWER(TRIM(nombre)))
WHERE archivado = FALSE;

-- =========================================
-- TABLA EVENTOS
-- =========================================

CREATE TABLE eventos (

    id SERIAL PRIMARY KEY,

    club_id INTEGER NOT NULL
        REFERENCES clubs(id),

    creado_por INTEGER,

    tipo VARCHAR(20) NOT NULL,

    titulo VARCHAR(150),

    ubicacion VARCHAR(255) NOT NULL,

    fecha_hora TIMESTAMPTZ NOT NULL,

    max_participantes INTEGER NOT NULL,

    observaciones TEXT,

    token_publico UUID NOT NULL
        DEFAULT gen_random_uuid(),

    creado_en TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    actualizado_en TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT eventos_tipo_check
        CHECK (
            tipo IN (
                'entrenamiento',
                'partido',
                'social'
            )
        ),

    CONSTRAINT eventos_max_participantes_check
        CHECK (max_participantes > 0),

    CONSTRAINT eventos_ubicacion_check
        CHECK (TRIM(ubicacion) <> ''),

    CONSTRAINT eventos_token_publico_unique
        UNIQUE (token_publico),

    CONSTRAINT eventos_id_club_unique
        UNIQUE (id, club_id),

    CONSTRAINT eventos_creador_fk
        FOREIGN KEY (creado_por, club_id)
        REFERENCES usuarios(id, club_id)
        ON DELETE SET NULL (creado_por)

);


-- =========================================
-- TABLA EVENTO_EQUIPOS
-- =========================================

CREATE TABLE evento_equipos (

    evento_id INTEGER NOT NULL,

    equipo_id INTEGER NOT NULL,

    club_id INTEGER NOT NULL,

    PRIMARY KEY (evento_id, equipo_id),

    CONSTRAINT evento_equipos_evento_fk
        FOREIGN KEY (evento_id, club_id)
        REFERENCES eventos(id, club_id)
        ON DELETE CASCADE,

    CONSTRAINT evento_equipos_equipo_fk
        FOREIGN KEY (equipo_id, club_id)
        REFERENCES equipos(id, club_id)
        ON DELETE RESTRICT

);


-- =========================================
-- TABLA EVENTO_INSCRIPCIONES
-- =========================================

CREATE TABLE evento_inscripciones (

    evento_id INTEGER NOT NULL,

    usuario_id INTEGER NOT NULL,

    club_id INTEGER NOT NULL,

    fecha_inscripcion TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (evento_id, usuario_id),

    CONSTRAINT evento_inscripciones_evento_fk
        FOREIGN KEY (evento_id, club_id)
        REFERENCES eventos(id, club_id)
        ON DELETE CASCADE,

    CONSTRAINT evento_inscripciones_usuario_fk
        FOREIGN KEY (usuario_id, club_id)
        REFERENCES usuarios(id, club_id)
        ON DELETE CASCADE

);


-- =========================================
-- ÍNDICES
-- =========================================

CREATE INDEX eventos_club_fecha_idx
    ON eventos (club_id, fecha_hora);

CREATE INDEX eventos_creador_idx
    ON eventos (creado_por, club_id);

CREATE INDEX evento_equipos_equipo_idx
    ON evento_equipos (equipo_id, club_id);

CREATE INDEX evento_inscripciones_usuario_idx
    ON evento_inscripciones (usuario_id, club_id);

COMMIT;