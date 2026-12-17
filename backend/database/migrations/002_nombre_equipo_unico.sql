BEGIN;

CREATE UNIQUE INDEX equipos_club_nombre_unique
ON equipos (club_id, LOWER(TRIM(nombre)));

COMMIT;