BEGIN;

-- Incorporar el archivado lógico de equipos.

ALTER TABLE equipos
ADD COLUMN archivado BOOLEAN NOT NULL DEFAULT FALSE;


-- Eliminar el índice único anterior.

DROP INDEX equipos_club_nombre_unique;


-- Permitir reutilizar nombres de equipos archivados.
-- Solo los equipos no archivados deben tener
-- nombres únicos dentro de un mismo club.

CREATE UNIQUE INDEX equipos_club_nombre_unique
ON equipos (club_id, LOWER(TRIM(nombre)))
WHERE archivado = FALSE;

COMMIT;