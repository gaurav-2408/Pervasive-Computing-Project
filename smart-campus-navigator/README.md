# Context-Aware Smart Campus Navigation

A full-stack **web application** for BITS Pilani, K K Birla Goa Campus. The interface is branded **Campus Compass**. It recommends campus walks using distance, travel time, a student's weekly timetable, and admin-defined path conditions.

## Included

- React + TypeScript dashboard with Leaflet and OpenStreetMap tiles.
- Java 17 / Spring Boot REST backend with Spring Data JPA and Bean Validation.
- MySQL schema and restart-safe seed scripts: **18 locations, 30 bidirectional paths, 20 example classes, and one demo student**.
- Dijkstra routing in `SHORTEST`, `FASTEST`, and `CONTEXT_AWARE` modes, with comparisons and ordered map coordinates.
- Timetable creation, editing and deletion, with overlap validation.
- Next-class detection, campus timezone handling, urgency-aware routing and departure recommendations.
- Path blocking, low/medium/high congestion, and a date/time simulator.
- An optional persistent H2 demo profile for trying the same application without installing MySQL.
- Maven Wrapper, Docker Compose, tests, and sample HTTP requests.

All campus coordinates, path lengths, walking times, courses and conditions are demonstration data. Routes are schematic straight connections between seeded points, not surveyed footpaths or indoor navigation. No live crowd sensing, authentication, positioning, college integration, or ML is included.

## Quick start on Windows

**Verification on this machine (6 September 2026):** the backend's 18 automated tests pass, the production React build succeeds, and all 9 HTTP checks pass against both embedded H2 and MySQL 8.4.11. The full Docker image build was attempted but stopped when drive C: filled up, producing Docker storage `input/output error` messages. Temporary build downloads were removed to recover some space. Free additional space or move Docker Desktop's disk image to a drive with capacity before retrying the full Docker build. No existing personal files or Docker volumes were deleted. Browser interaction/visual checks were not run.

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

## Demonstrate the project

1. Open **Navigation**. Select **Library → LT-3**. Compare the three route cards.
2. With the original seed conditions, shortest is **Library → B-Dome → LT-3**, **400 m / 7.9 min**. Smart and fastest take **Library → C-Wing → LT-3**, **480 m / 6 min**, because the direct B-Dome connection is highly congested.
3. Open **Context simulator**. Find **B-Dome ↔ LT-3**, change congestion from **High** to **Low**, and click **Apply**. The smart route now takes B-Dome, **400 m / 5.1 min**.
4. Block that same path and apply. Every routing mode excludes it. Restore it to **Open / High** to return to the baseline.
5. In the simulator, click **Try Monday, 1:42 PM**. This uses **7 September 2026, 13:42 IST**. The next class is Operating Systems at LT-3 at **14:00**. From Library, the baseline smart walk takes **6 minutes**, so **leave by 13:51** with a **3-minute buffer**.
6. Set time to **13:52** to demonstrate `LEAVE_NOW`, or **13:59** to demonstrate `LATE`. Click **Use current time** when finished. Simulated time is shown in a banner and is session-only.
7. Add or edit a class under **My schedule**. The next-class card updates automatically. Try an overlapping class to see validation. Timetables repeat weekly; after the week's last class, the next class is detected in the following week.
8. Use **Campus locations** to search/filter places, focus the map, or set a destination.

Normal routes and recommendations refresh every 30 seconds and after local context or timetable changes. Time simulation applies to both routing urgency and next-class recommendations. Students are seeded as ID `1`; this MVP has a shared demo workspace and does not authenticate users.

## Routing and context model

All edges are **undirected**. Dijkstra uses a priority queue and adjacency lists. Blocked edges are omitted before search, in every mode. All edge costs are nonnegative.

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
| GET | `/api/locations` | Campus location DTOs |
| GET | `/api/locations/{id}` | One location |
| GET | `/api/edges` | Current path graph and conditions |
| POST | `/api/routes` | Calculate a route |
| GET | `/api/schedules/student/{studentId}` | Weekly timetable |
| POST | `/api/schedules` | Add a class; returns 201 |
| PUT | `/api/schedules/{id}` | Replace a class |
| DELETE | `/api/schedules/{id}` | Remove a class; returns 204 |
| GET | `/api/context/next-destination/{studentId}` | Next class; 204 if the timetable is empty |
| GET | `/api/context/recommendation/{studentId}?currentLocationId=1` | Next class, route and departure recommendation |
| PUT | `/api/edges/{edgeId}/context` | Update blocked/congestion state |

Both context endpoints accept an optional `at` query parameter. Encode `+` as `%2B` in URLs. Route requests accept optional `at`, `studentId`, and `routingMode` fields. The mode defaults to `CONTEXT_AWARE`.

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
    service/         CampusService, NavigationService, ScheduleService, ContextEngine
  src/main/resources/
    application.yml, application-demo.yml
    db/schema.sql, db/seed.sql
  src/test/          Algorithm and API integration tests
frontend/
  src/               React pages, map, API client, shared types and CSS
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
npm run build
npm run preview
```

The executable backend is `backend/target/navigation-1.0.0.jar`. Run it with `java -jar target/navigation-1.0.0.jar --spring.profiles.active=demo` from `backend`, or omit the profile for MySQL. `npm run preview` serves the frontend on **http://127.0.0.1:4173** and requires a running backend on port 8080.

The test suite covers all three routing modes, congestion, urgency, blocked/disconnected paths, bidirectionality, zero-distance journeys, Dijkstra relaxation, REST validation, timetable CRUD and conflicts, timezone conversion, week rollover, departure recommendations, late arrival and empty timetables. Tests run on an isolated H2 database in MySQL compatibility mode; they do not alter the local demo database.

With the application running, execute the HTTP smoke checks from the project directory:

```powershell
node scripts/verify-api.mjs
# Optional CRUD checks against a local development database:
node scripts/verify-api.mjs http://127.0.0.1:5173/api --mutate
```

The optional mutation checks temporarily block path 2 and create a Saturday 06:00 class, then restore the path and delete the temporary class. They assume the supplied seed timetable and an available route. For the Docker frontend, use `http://localhost:3000/api` as the base URL.

The optional WebMCP enhancement exposes read-only `list_campus_locations` and `compare_campus_routes` tools in supporting browsers. It is feature-detected and not required for any UI feature. No supported WebMCP validation context was available during implementation; registration and tool invocation remain unverified in such a browser. Browser interaction and visual QA were not run.

## Changing seed data and extending the project

- Edit `db/seed.sql` to replace the approximate coordinates, distances, base walking times and example courses for a fresh database. To modify existing records, use SQL updates; changing the seed file intentionally does not overwrite saved data.
- Modify the graph's source/destination IDs and measurements together. A map segment directly connects its two locations; accurate footpath geometry is future work.
- Tune scoring in `DijkstraRouter`, congestion factors in `CongestionLevel`, and urgency in `NavigationService` / `ContextEngine`.
- Configure departure safety time with `SAFETY_BUFFER_MINUTES`.
- Authentication, access-controlled administration, live campus datasets, real positioning, and sensing are intentionally outside this MVP. Keep this unprotected demo local.
- OpenStreetMap tiles and Google Fonts require internet. Location markers, routes and local system fonts continue to work without those external assets, while unavailable map tiles show a notice. Respect the [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/) before hosting publicly.

Reference documentation: [Spring Boot](https://docs.spring.io/spring-boot/3.5/index.html), [Leaflet quick start](https://leafletjs.com/examples/quick-start/).
