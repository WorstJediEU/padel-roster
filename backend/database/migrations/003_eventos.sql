BEGIN;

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