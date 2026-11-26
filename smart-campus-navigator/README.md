# Context-Aware Smart Campus Navigation

A full-stack **web application** for BITS Pilani, K K Birla Goa Campus. The interface is branded **Campus Compass**. It recommends campus walks using distance, travel time, a student's weekly timetable, and admin-defined path conditions.

## Included

- React + TypeScript dashboard with Leaflet and OpenStreetMap tiles.
- Java 17 / Spring Boot backend, MySQL persistence and an optional embedded H2 demo database.
- Connected walking graph with **86 OpenStreetMap ways** and the campus-sourced B-Dome academic passage. The saved routes follow roads, footways, steps and the signed academic passage.
- **79 mapped campus locations**, including Main Gate, Placement Cell, Medical Centre, all seven CH hostels, nine AH hostels, six DH hostels, academic blocks, dining, sports and campus services. Placement Cell uses the B-Dome outdoor approach.
- Shortest, fastest and context-aware Dijkstra routing, walking directions, manual closures and opt-in live pedestrian congestion estimates.
- Live device GPS navigation, remaining distance/ETA, optional voice guidance, automatic off-route recalculation, accuracy handling and arrival detection.
- Local student accounts, section-based timetable generation from the first-semester BITS Goa timetable, next-class recommendations, and a time simulator.
- Maven Wrapper, Docker Compose, automated tests and runnable API examples.

Mapped routes end at an outdoor access point. Entrance approaches are approximate and explicitly identified; building entrances still need field surveys. See [walking navigation, coverage and phone setup](docs/walking-navigation.md).

## Quick start on Windows

**Docker is not required for the demo profile.** If the app was already running, stop and restart both servers to load the updated backend/map. The executable JAR has been rebuilt; from `backend`, run `java -jar target/navigation-1.0.0.jar --spring.profiles.active=demo`. To compile future changes, use the wrapper commands below.

Install **Java 17**, **Node.js 20.9+** (Node 22 LTS is also supported), and have an internet connection for the first dependency download. Maven is downloaded by the included wrapper; a global Maven installation is unnecessary.

From the project directory, open two PowerShell terminals:

**Terminal 1 — backend, embedded demo database:**

```powershell
.\scripts\start-backend.ps1
```

**Terminal 2 — frontend:**

```powershell
.\scripts\start-frontend.ps1
```

Open **http://127.0.0.1:5173**. The backend listens on **http://127.0.0.1:8080**. The frontend forwards `/api` requests to it. Stop each process with `Ctrl+C` in its terminal.

If your PowerShell policy blocks script files, use the equivalent commands directly:

```powershell
# Terminal 1
cd backend
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=demo"

# Terminal 2, starting from the project directory
cd frontend
npm ci
npm run dev
```

The demo database persists in `backend/data/campus.mv.db`. It is a separate database from MySQL; edits do not transfer between profiles. The footer identifies the active database.

For macOS/Linux, use `sh ./mvnw spring-boot:run -Dspring-boot.run.profiles=demo` inside `backend`, and the same npm commands inside `frontend`.

## Run with MySQL

### Option A: Entire stack in Docker

Start Docker Desktop with the Linux engine, then run from the project directory:

```powershell
docker compose up --build -d
docker compose logs -f backend
```

Open **http://localhost:3000**. Nginx serves the production React build and forwards API requests to Spring Boot. MySQL uses a named volume, `campus_mysql`, so records survive container restarts. Services bind to your local machine. Demo credentials in `compose.yaml` are for local development.

To stop the stack while retaining the database:

```powershell
docker compose down
```

The first build downloads Java, Node, MySQL, and Nginx images. Stop any locally running backend first because both configurations use port 8080. MySQL also needs port 3306 to be available.

If Docker reports a storage `input/output error` after running out of disk space, recover disk capacity and restart Docker Desktop before retrying. The local H2 demo is available independently of Docker.

### Option B: MySQL in Docker, Java/React on the host

```powershell
docker compose up -d mysql
docker compose ps
# Wait for mysql to report healthy, then:
.\scripts\start-backend.ps1 -Profile mysql
```

Start the frontend in another terminal with `scripts/start-frontend.ps1` as above. This is the requested React → Spring Boot → MySQL architecture with fast frontend development.

### Option C: Your own MySQL 8+ installation

Create the database and a local application account using a MySQL administrator:

```sql
CREATE DATABASE smart_campus CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'campus'@'localhost' IDENTIFIED BY 'campus_local';
GRANT ALL PRIVILEGES ON smart_campus.* TO 'campus'@'localhost';
```

Then set environment variables in the terminal that starts the backend:

```powershell
$env:DB_URL = 'jdbc:mysql://localhost:3306/smart_campus?serverTimezone=Asia/Kolkata'
$env:DB_USERNAME = 'campus'
$env:DB_PASSWORD = 'campus_local'
.\scripts\start-backend.ps1 -Profile mysql
```

Spring Boot runs `backend/src/main/resources/db/schema.sql` and `db/seed.sql` at startup, then validates the JPA mappings. These are also usable as standalone MySQL scripts after selecting `smart_campus` in your SQL client. Existing records are preserved. A `seed_history` marker prevents deleted timetable entries from reappearing on restart. Seed scripts are initialization, not a schema migration system; use versioned migrations when changing an existing schema.

`.env.example` documents configuration. **Docker Compose reads `.env`; Spring Boot run directly reads environment variables, not `.env` files.** Copy `.env.example` to `.env` only if you want to customize the Compose setup.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DB_URL` | Local `smart_campus` MySQL database | JDBC connection URL for a host-run backend |
| `DB_USERNAME` | `campus` | Database account |
| `DB_PASSWORD` | `campus_local` | Database password |
| `SERVER_PORT` | `8080` | Backend port |
| `SAFETY_BUFFER_MINUTES` | `3` | Departure buffer, from 0 to 60 minutes |
| `MYSQL_ROOT_PASSWORD` | `campus_root_local` | Compose MySQL root password |

If changing `SERVER_PORT`, update the frontend proxy in `frontend/vite.config.ts` too. Changing a MySQL environment password after its volume was initialized does not change the existing database account; update that account through MySQL.

## Set up a student timetable

On the sign-in screen, choose **Create an account**. Search by course code or title, add the courses you registered for, and pick one section per listed component. Single-section components are selected automatically. Select **Generate weekly timetable** to save your enrollment. Use **My schedule → Manage enrollment** to make changes. Manual entries remain separate and can still be edited. A time conflict keeps the previous selection and names the overlapping entries.

The bundled catalog was extracted from the supplied first-semester 2026–2027 PDF. It has 377 courses, 789 sections, and 1,266 weekly meetings. Numbered periods follow the PDF's hour key. Period 6 ends at 2:00 PM. Listed period 12 uses the next hour in the published sequence (7:00–7:50 PM). Repeated rows for the same course, component, and section are combined. Explicit time ranges are preserved.

The weekly schedule shows the room listed in the PDF. Lecture theatres, CC 219, the workshop, and the D-Spine approach have campus routing links. Rooms without a verified approach still appear in the schedule. Entries with times to be announced remain in **Manage enrollment**. Imported classes feed **Up Next** during the published classwork dates, 3 August through 27 November 2026. The import covers recurring teaching sessions. Refer to the source timetable for exams, holidays, and one-off changes.

**Explore demo** opens the existing sample timetable. Student accounts are local to the application. The H2 or MySQL database stores account and enrollment records. The campus registration portal is independent.

To reprocess this PDF, use Python with `pdfplumber` and run `python scripts/import-timetable.py <input.pdf> <output.json>`. The application reads `backend/src/main/resources/timetable/semester-2026-1.json`.

## Demonstrate the project

1. Choose **Library → LT-3**. The route follows the mapped footways and roads. Read the turn list and the explicit entrance-approach note.
2. Compare routing modes. With all reports at Low, modes can legitimately choose the same route.
3. Open **Context simulator**, click a mapped path or search by its OSM way ID, report congestion or a closure, and apply. All modes exclude a closed way; an unreachable journey reports no route. Restore the report after the demonstration.
4. Use **Try Monday, 1:42 PM** to demonstrate next-class/departure calculations. The seed class is at LT-3 at 2 PM. The departure time is calculated from the actual mapped route ETA and the three-minute buffer.
5. Add/edit a class under **My schedule**, or search **Campus locations**. Unverified locations cannot be chosen for navigation.
6. For real walking, select a confirmed destination and press **Start live navigation**, then allow precise location. This uses device GPS and current time. Walk outdoors on campus; desktop location or off-campus GPS may be too inaccurate or outside mapped coverage.

[Phone HTTPS setup and GPS behavior](docs/walking-navigation.md) explain how to use the laptop backend from a phone. Ordinary LAN HTTP URLs cannot provide browser geolocation. Planned routes refresh every 30 seconds; live pace estimates and reported conditions refresh every 15 seconds. Choose **Explore demo** for the shared sample timetable (student ID 1).

## Pervasive computing demonstration

Campus Compass uses phone GPS, campus time, a weekly timetable, and recent GPS pace estimates alongside reported path conditions to support the student's current task. The app finds the next scheduled class and calculates when to leave from the selected location. During live navigation it checks GPS accuracy, tracks progress, and recalculates if the walker goes off route. Leaflet displays OpenStreetMap tiles. The Java backend runs Dijkstra on the bundled campus walking graph.

For the classroom demo, set **7 September 2026 at 1:48 PM IST** in **Context simulator**. In **Navigation**, choose **AH-1** and **LT-3** with **Smart route**. The demo student has Operating Systems at 2:00 PM. With the passage open, the walk takes **6.0 minutes** and the app recommends leaving by **1:51 PM**. In the simulator, search for **Ice & Spice**, select **Show on map** for **Building passage near Ice & Spice** (way 346559956), close it and apply the report. The walk takes **10.4 minutes** and the app says **Time to head out for your next class**. Reopen the passage after the demo. These timings use the seeded map and timetable.

**Live congestion** under the map shows recent estimates from participating walkers. Turn on **Share my walking pace during live navigation** before walking. At least three browser sessions must contribute on one path within two minutes. The map labels paths without enough readings as unavailable. [How the estimates work](docs/walking-navigation.md#live-pedestrian-congestion)

## Routing and context model

Dijkstra uses OSM node connectivity, a priority queue and adjacency lists. Pedestrian direction restrictions are respected. Reported closed ways are omitted in every mode. All costs are nonnegative. Distance comes from the full segment geometry, with walking speeds of 75 m/min on ordinary paths and 45 m/min on steps. GPS and building access points are projected onto existing segments; missing links are never invented.

```text
adjustedTime = baseWalkingMinutes × congestionMultiplier
congestionMultiplier: LOW = 1.0, MEDIUM = 1.4, HIGH = 2.0

SHORTEST cost = distanceMeters
FASTEST cost = adjustedTime

CONTEXT_AWARE cost = distanceWeight × (distanceMeters / 100)
                   + timeWeight × (adjustedTime / 2)
                   + congestionPenalty × (baseWalkingMinutes / 2)

normal weights: distance = 0.55, time = 0.45
urgent weights: distance = 0.20, time = 0.80
congestionPenalty: LOW = 0, MEDIUM = 0.3, HIGH = 1.2
```

The constants 100 m and 2 min are fixed reference units. The congestion penalty is scaled by base traversal time so splitting one physical path into smaller edges does not create an artificial penalty. Scores are summed along a route; **scores from different routing modes have different units and should not be compared directly**. Compare distance, estimated time and selected path instead.

A journey is urgent if the student's **next upcoming class is at the selected destination and starts within 30 minutes**. Supply `studentId` on manual route requests to enable this rule. The context recommendation endpoint always applies student context. Congestion still affects the displayed ETA for the shortest-distance route, even though that mode minimizes only distance.

```text
recommendedLeaveTime = nextClassStart − estimatedTravelTime − safetyBuffer
estimatedArrivalTime = currentTime + estimatedTravelTime
```

All date/time calculations use `Asia/Kolkata`. API simulation inputs are ISO offset timestamps, e.g. `2026-09-07T13:42:00+05:30`. The current class at its exact start time is included; after its start, the next not-yet-started class is chosen. Classes must start and finish on the same day.

Recommendation statuses: `WAIT`, `LEAVE_NOW`, `LATE`, `AT_DESTINATION`, `NO_UPCOMING_CLASS`, and `NO_ROUTE`. A disconnected graph returns HTTP 422 for manual navigation. Recommendations retain the next-class information and return `NO_ROUTE`, without inventing a feasible route.

## API

The complete runnable examples are in [`docs/api.http`](docs/api.http), suitable for IntelliJ HTTP Client or the VS Code REST Client extension.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Backend + database readiness and campus time |
| GET | `/api/students/{id}` | Student DTO |
| GET | `/api/session` | Current signed-in student |
| POST | `/api/session/{register,login,logout}` | Local account session |
| GET | `/api/timetable/catalog` | Semester courses, sections, and weekly meeting times |
| GET, PUT | `/api/enrollments` | Read or replace the signed-in student's section choices |
| GET | `/api/locations` | Campus location DTOs |
| GET | `/api/locations/{id}` | One location |
| GET | `/api/walkways` | Mapped way geometries and reported conditions |
| GET | `/api/walkways/metadata` | Source, license, download date and coverage counts |
| POST | `/api/routes` | Plan a route between confirmed places |
| POST | `/api/routes/from-position` | Plan a route from detected coordinates, with optional simulated time |
| POST | `/api/routes/live` | Route from a current GPS position |
| GET | `/api/schedules/student/{studentId}` | Weekly timetable |
| POST | `/api/schedules` | Add a class; returns 201 |
| PUT | `/api/schedules/{id}` | Replace a class |
| DELETE | `/api/schedules/{id}` | Remove a class; returns 204 |
| GET | `/api/context/next-destination/{studentId}` | Next class; 204 if the timetable is empty |
| GET | `/api/context/recommendation/{studentId}?currentLocationId=1` | Next class, route and departure recommendation |
| POST | `/api/walkways/{id}/observations` | Submit one opt-in, recent pace sample for the browser session |
| PUT | `/api/walkways/{osmWayId}/context` | Update a mapped way's blocked/congestion report |

Both context endpoints accept an optional `at` query parameter. Encode `+` as `%2B` in URLs. Route requests accept optional `at`, `studentId`, and `routingMode` fields. The mode defaults to `CONTEXT_AWARE`. Live routing accepts `latitude`, `longitude`, `accuracyMeters`, `destinationId`, optional `studentId` and `routingMode`; it always uses current time. Route responses include detailed `coordinates`, `steps`, `wayIds`, mapped distance, separate access distances, warnings and map provenance. The legacy `edges` response array is empty; `/api/edges` is retained only for old demo compatibility and does not control mapped routes.

Example PowerShell request:

```powershell
Invoke-RestMethod -Method Post -Uri 'http://localhost:8080/api/routes' `
  -ContentType 'application/json' `
  -Body '{"sourceId":1,"destinationId":5,"routingMode":"CONTEXT_AWARE"}'
```

Errors return JSON with `status`, `message`, field-level `errors`, and `timestamp`. Invalid inputs use 400, missing records 404, schedule overlap 409, and disconnected routes 422. Controllers return DTOs, not JPA entities.

## Project layout

```text
backend/
  pom.xml, mvnw, mvnw.cmd, Dockerfile
  src/main/java/com/smartcampus/navigation/
    algorithm/       DijkstraRouter
    config/          Campus clock
    controller/      Locations, routes, schedules, context, admin, health
    dto/             REST request/response records and routing modes
    entity/          Location, CampusEdge, Student, Schedule, enums
    exception/       API errors, validation and exception handling
    repository/      Spring Data JPA repositories
    service/         WalkingNetwork, CampusService, NavigationService, ScheduleService, ContextEngine
  src/main/resources/
    application.yml, application-demo.yml
    db/schema.sql, db/seed.sql
    map/             Attributed OSM extract and connected walking network
  src/test/          Algorithm and API integration tests
frontend/
  src/               React pages, GPS hook, navigation math, map and API client
  tests/             GPS lifecycle and navigation tests
  vite.config.ts     Local API proxy
  nginx.conf         Production API proxy
  Dockerfile
docs/api.http
scripts/              Windows startup helpers
compose.yaml          React + Spring Boot + MySQL
```

## Build and test

```powershell
# Backend: tests and executable JAR
cd backend
.\mvnw.cmd verify

# Frontend: strict TypeScript check and production bundle
cd ..\frontend
npm ci
npm test
npm run build
npm run preview
```

The executable backend is `backend/target/navigation-1.0.0.jar`. Run it with `java -jar target/navigation-1.0.0.jar --spring.profiles.active=demo` from `backend`, or omit the profile for MySQL. `npm run preview` serves the frontend on **http://127.0.0.1:4173** and requires a running backend on port 8080.

The backend tests cover OSM geometry, all mapped destinations, two-way AH and CH hostel routes, virtual GPS starts, congestion, closed/disconnected routes, validation, timetable CRUD and recommendations. Frontend tests cover GPS quality, progress, turn timing, permission denial, cancellation, off-route rerouting and arrival. Tests use isolated H2 and simulated GPS; they do not alter the local demo database or physically validate a campus walk. See [verification results](docs/verification.md).

With the application running, execute the HTTP smoke checks from the project directory:

```powershell
node scripts/verify-api.mjs
# Optional CRUD checks against a local development database:
node scripts/verify-api.mjs http://127.0.0.1:5173/api --mutate
```

The optional mutation checks temporarily close an OSM way and create a Saturday 06:00 class, then restore the report and delete the class. Use a development database with the seed timetable. For the Docker frontend use `http://localhost:3000/api` as the base URL.

## Map data and extending the project

- [Walking navigation documentation](docs/walking-navigation.md) covers source attribution, map refresh, verified place IDs, GPS behavior, HTTPS setup and field acceptance.
- Existing timetable and legacy location records are preserved. Corrected place coordinates are supplied from the OSM snapshot at the API layer; new manual reports use the additive `walkway_conditions` table.
- Tune mapped routing costs in `WalkingNetwork`, congestion factors in `CongestionLevel`, and departure time with `SAFETY_BUFFER_MINUTES`.
- Optional WebMCP tools expose read-only locations (including their mapped status) and route comparisons in supporting browsers. Ordinary UI use does not depend on them; their registration has not been tested in a WebMCP-enabled browser.
- OSM tiles and Google Fonts need internet. The saved network and local system fonts still work without them. Respect the [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/) when hosting.
- Campus single sign-on, walkway administration access controls, verified accessibility and field calibration of congestion thresholds remain future work. Keep this shared demonstration on a trusted development network.
