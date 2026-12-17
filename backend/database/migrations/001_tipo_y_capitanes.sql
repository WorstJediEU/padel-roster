BEGIN;

-- 1. Incorporar los nuevos campos

ALTER TABLE equipos
    ADD COLUMN tipo VARCHAR(10),
    ADD COLUMN max_capitanes INTEGER NOT NULL DEFAULT 2;


-- 2. Clasificar los equipos existentes
-- según el género de sus integrantes

UPDATE equipos e
SET tipo = CASE

    WHEN EXISTS (
        SELECT 1
        FROM usuario_equipos ue
        JOIN usuarios u ON u.id = ue.usuario_id
        WHERE ue.equipo_id = e.id
        AND u.genero = 'masculino'
    )
    AND EXISTS (
        SELECT 1
        FROM usuario_equipos ue
        JOIN usuarios u ON u.id = ue.usuario_id
        WHERE ue.equipo_id = e.id
        AND u.genero = 'femenino'
    )
    THEN 'mixto'

    WHEN EXISTS (
        SELECT 1
        FROM usuario_equipos ue
        JOIN usuarios u ON u.id = ue.usuario_id
        WHERE ue.equipo_id = e.id
        AND u.genero = 'masculino'
    )
    THEN 'masculino'

    WHEN EXISTS (
        SELECT 1
        FROM usuario_equipos ue
        JOIN usuarios u ON u.id = ue.usuario_id
        WHERE ue.equipo_id = e.id
        AND u.genero = 'femenino'
    )
    THEN 'femenino'

    ELSE 'mixto'

END;


-- 3. Comprobar las capacidades existentes

DO $$
BEGIN

    IF EXISTS (
        SELECT 1
        FROM equipos
        WHERE max_jugadores < 2
    ) THEN
        RAISE EXCEPTION
            'Existen equipos con capacidad inferior a 2 jugadores.';
    END IF;

    IF EXISTS (
        SELECT equipo_id
        FROM usuario_equipos
        WHERE es_capitan = TRUE
        GROUP BY equipo_id
        HAVING COUNT(*) > 2
    ) THEN
        RAISE EXCEPTION
            'Existen equipos con más de 2 capitanes.';
    END IF;

END $$;


-- 4. Establecer el tipo como obligatorio

ALTER TABLE equipos
    ALTER COLUMN tipo SET NOT NULL;


-- 5. Restringir los tipos permitidos

ALTER TABLE equipos
    ADD CONSTRAINT equipos_tipo_check
    CHECK (
        tipo IN ('masculino', 'femenino', 'mixto')
    );


-- 6. Restringir el máximo de capitanes

ALTER TABLE equipos
    ADD CONSTRAINT equipos_max_capitanes_check
    CHECK (
        max_capitanes >= 0
        AND max_capitanes <= max_jugadores
    );


COMMIT;