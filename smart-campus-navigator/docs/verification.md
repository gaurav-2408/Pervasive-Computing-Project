# Verification record

Date: 6 September 2026

| Check | Result |
| --- | --- |
| Java 17 compilation and executable JAR packaging | Passed |
| Dijkstra unit tests | 7 passed |
| Spring Boot/JPA/REST integration tests, isolated H2 database | 11 passed |
| Strict TypeScript compilation | Passed |
| Vite production build | Passed; approximately 394 kB JavaScript / 119 kB gzipped |
| HTTP smoke checks through the frontend API proxy, H2 demo | 9 passed |
| MySQL 8.4.11 startup, schema, seed and JPA validation | Passed |
| HTTP smoke checks against the MySQL-backed executable JAR | 9 passed |
| Full Docker Compose image build | Environment blocked: C: ran out of space; Docker failed writing image layers |
| Browser interaction and visual QA | Not performed |
| Optional WebMCP tool registration/invocation | Not verified in a supporting browser |

HTTP checks covered readiness, seeded graph reads, all routing modes, route totals and coordinates, request validation, next-class and departure calculations, immediate rerouting after changing a blocked edge, and timetable create/update/read/delete with conflict rejection. Temporary records and edge changes were restored after these checks.

The MySQL checks completed before the disk-space failure during the later full Docker build. That failure left the Docker database service unresponsive; restart Docker after recovering disk capacity before using MySQL again. The application can use its embedded demo profile independently.

The source, compiled backend JAR, React production bundle, SQL scripts, Maven Wrapper, Dockerfiles, Compose setup and local startup instructions are present. Docker image packaging remains to be verified after the host storage issue is resolved.
