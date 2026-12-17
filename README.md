Padel Roster
Versión 1.0.0 (MVP)
Padel Roster es una aplicación web para la gestión de clubes y equipos de pádel. Permite centralizar el registro de jugadores, organizar equipos, gestionar capitanías y planificar entrenamientos y sus inscripciones.
La aplicación está diseñada para su uso desde dispositivos móviles y ordenadores. Cada club dispone de su propia identidad visual y de un espacio de gestión independiente.
Funcionalidades disponibles
Jugadores
Registro mediante el enlace del club, sin código de invitación.
Inicio y cierre de sesión.
Consulta de equipos asignados y estado del jugador.
Dashboard con acciones pendientes y próximos eventos personales.
Consulta del calendario y de las fichas de entrenamiento.
Inscripción y cancelación de la propia inscripción dentro de los límites establecidos.
Capitanes
Todas las funcionalidades de los jugadores.
Creación de entrenamientos para los equipos que capitanean.
Gestión de entrenamientos e inscripciones dentro de los permisos de sus equipos.
Consulta de los participantes.
Posibilidad de compartir entrenamientos por WhatsApp.
Administradores
Gestión de jugadores y enlace de registro del club.
Búsqueda y filtrado de jugadores registrados, asignados y pendientes.
Creación, edición y archivado de equipos.
Asignación y desasignación de jugadores y capitanes.
Gestión de límites de jugadores y capitanes por equipo.
Gestión de entrenamientos de su club.
Reglas principales
Un usuario pertenece a un club y puede estar asignado a varios equipos de ese mismo club.
Un jugador está pendiente mientras no tenga ningún equipo asignado y pasa a activo al contar con al menos uno.
Los equipos pueden ser masculinos, femeninos o mixtos. La asignación respeta el género y la capacidad del equipo.
La capitanía se define por equipo. Un jugador puede ser capitán de varios equipos y un capitán también ocupa una plaza de jugador.
Un equipo sin jugadores ni eventos futuros asociados puede archivarse, conservando el historial correspondiente.
Las inscripciones a entrenamientos dependen de la pertenencia al equipo, de la disponibilidad de plazas y de la fecha del evento.
En los entrenamientos asociados a varios equipos, un capitán necesita permisos de capitanía sobre todos ellos para editarlos o eliminarlos.
Los administradores actúan dentro de su propio club.
Tecnología
Componente	Tecnología
Frontend	HTML5, CSS3 y JavaScript
Backend	Node.js y Express
Base de datos	PostgreSQL
Acceso a la base de datos	`pg`
Autenticación	`bcrypt`, `express-session` y `connect-pg-simple`
Configuración	`dotenv`
Estructura del proyecto
```text
padel-roster/
├── backend/
│   ├── config/                # Conexión a PostgreSQL y sesiones
│   ├── controllers/           # Lógica de negocio
│   ├── database/
│   │   ├── migrations/        # Migraciones de versiones anteriores
│   │   └── schema.sql         # Esquema completo de la versión actual
│   ├── middleware/            # Autenticación y autorización
│   ├── routes/                # Rutas de la API
│   ├── package.json
│   ├── package-lock.json
│   ├── server.js
│   └── test-db.js
├── frontend/
│   ├── public/                # Inicio, login y registro
│   │   └── assets/            # CSS, JavaScript e imágenes
│   └── private/               # Dashboard, calendario, eventos y administración
└── README.md
```
La carpeta `frontend/public/assets/img/` está reservada para los logos y demás imágenes. Puede estar vacía en esta versión.
Instalación y configuración local
1. Requisitos
Node.js (entorno de desarrollo original: versión 22.22.1).
npm.
PostgreSQL (entorno de desarrollo original: versión 18.6).
Git, si se obtiene el código desde el repositorio.
Abre un terminal situado en la raíz del proyecto.
2. Instalar dependencias
```bash
cd backend
npm ci
```
3. Preparar PostgreSQL
Si ya dispones de la base de datos del proyecto, reutilízala y omite la creación del esquema.
Para una instalación nueva en Ubuntu, accede a PostgreSQL como administrador:
```bash
sudo -u postgres psql
```
Crea un usuario y una base de datos dedicados a la aplicación. Los siguientes nombres son ejemplos:
```sql
CREATE ROLE padel_roster_app LOGIN;
\password padel_roster_app
CREATE DATABASE padel_roster OWNER padel_roster_app;
\q
```
PostgreSQL solicitará la contraseña del nuevo usuario mediante el comando `\password`.
Desde la carpeta `backend`, carga el esquema completo en la base de datos recién creada:
```bash
psql -h 127.0.0.1 -U padel_roster_app -d padel_roster -v ON_ERROR_STOP=1 -f database/schema.sql
```
> **Importante:** `schema.sql` es el esquema completo de esta versión. No ejecutes también todas las migraciones sobre una base de datos recién inicializada con ese archivo, ya que las migraciones contienen cambios históricos que el esquema actual ya incorpora.
4. Configurar las variables de entorno
Crea un archivo `backend/.env` con los datos de conexión de tu entorno:
```dotenv
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=padel_roster
DB_USER=padel_roster_app
DB_PASSWORD=REEMPLAZAR_POR_TU_CONTRASEÑA
PORT=3000
SESSION_SECRET=REEMPLAZAR_POR_UN_SECRETO_ALEATORIO
NODE_ENV=development
```
Genera un secreto de sesión aleatorio desde el terminal y copia el resultado en `SESSION_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
No compartas ni subas el archivo `.env` al repositorio.
5. Comprobar la conexión e iniciar el servidor
Desde `backend`:
```bash
node test-db.js
node server.js
```
Abre http://localhost:3000 en el navegador (ajusta el puerto si lo has cambiado).
La tabla de sesiones `session` se crea automáticamente cuando se necesita, siempre que el usuario de PostgreSQL disponga de los permisos necesarios.
6. Crear el primer club y administrador
Esta operación solo es necesaria en una instalación nueva, sin clubes ni usuarios.
Conecta a la base de datos:
```bash
psql -h 127.0.0.1 -U padel_roster_app -d padel_roster
```
Inserta un club con su nombre, sede, slug y colores. Este es un ejemplo que puedes adaptar:
```sql
INSERT INTO clubs (nombre, sede, slug, color_primario, color_secundario)
VALUES ('Penwins', 'Sede de ejemplo', 'penwins', '#FFD600', '#101010');
\q
```
Con el servidor iniciado, accede a `http://localhost:3000/registro/penwins` y registra la cuenta que administrarás.
Como responsable de la instalación, vuelve a conectar a PostgreSQL y asigna el rol `admin` a esa cuenta. Sustituye el correo de ejemplo por el correo que acabas de registrar:
```sql
UPDATE usuarios
SET rol = 'admin'
WHERE email = 'admin@example.invalid'
  AND club_id = (SELECT id FROM clubs WHERE slug = 'penwins')
RETURNING id, nombre, rol;
```
Comprueba que se ha actualizado exactamente el usuario previsto. Inicia sesión con esa cuenta y accede al apartado Admin para crear equipos e invitar a otros jugadores. El alta se realiza a través del formulario de registro, por lo que la contraseña se almacena como hash y no en texto plano.
Rutas principales
Ruta	Descripción
`/`	Página de inicio
`/login.html`	Inicio de sesión
`/registro/:slug`	Registro asociado a un club
`/dashboard`	Inicio privado
`/calendario`	Calendario de eventos
`/calendario/evento/:id`	Ficha individual del evento
`/ranking`	Pantalla reservada para el futuro ranking
`/admin`	Administración del club
`/api/status`	Estado de la aplicación
`/api/db-status`	Comprobación de PostgreSQL
La API de gestión está organizada bajo `/api/auth`, `/api/clubs`, `/api/admin` y `/api/eventos`. Las rutas privadas y de administración comprueban la autenticación y, cuando corresponde, los permisos del usuario.
Identidad visual
Las páginas de inicio y login utilizan los colores de Padel Roster: amarillo, negro y blanco. El registro y el área privada adaptan su identidad visual al club correspondiente.
Cada club puede configurar sus colores corporativos y una ruta de logo. Cuando no existe una imagen válida, se muestran las iniciales del club en su lugar. Los logos definitivos están pendientes de incorporación.
Estado de desarrollo
La versión 1.0.0 corresponde al primer MVP funcional. La gestión operativa de eventos se centra actualmente en los entrenamientos.
Funcionalidades previstas para próximas versiones:
Incorporación y validación de los logos definitivos.
Creación y gestión de partidos y eventos sociales.
Gestión de competiciones y activación del estado de los equipos en función de ellas.
Ranking y estadísticas.
Notificaciones.
Mejoras en seguridad, pruebas automatizadas y despliegue en producción.
Seguridad y publicación
Mantén `backend/.env`, `node_modules/`, datos personales, copias de bases de datos y credenciales fuera de Git.
Conserva `package-lock.json` para reproducir la instalación de dependencias.
No publiques scripts de prueba que contengan credenciales o datos personales. Si conservas un script local de creación de usuarios de prueba, exclúyelo de Git o elimina sus valores sensibles antes de subirlo.
Utiliza una contraseña de base de datos y un secreto de sesión únicos por entorno.
Antes de poner la aplicación en Internet, revisa HTTPS, gestión de sesiones, configuración del proxy si procede, protección frente a intentos de acceso abusivos y copias de seguridad.
GitHub almacena y versiona el código del proyecto. El servidor Node.js y PostgreSQL deben alojarse en un entorno adecuado para que la aplicación sea accesible desde Internet. Los enlaces compartidos desde `localhost` solo funcionan en el entorno local.
Proyecto
Padel Roster — versión inicial de una aplicación de gestión de equipos de pádel.
