# Verification record

## 26 November 2026 · Live pedestrian congestion

An isolated copy of the campus demo used the three saved manual reports and three independent Chrome sessions with simulated phone GPS. A fourth, read-only browser watched the map. These test observations stayed on the isolated server.

| Scenario | Result |
| --- | --- |
| Two participating sessions on Flag Lawns footpath | Coverage remained unknown. Repeated readings from one session count once. |
| Third participant walking at 0.42 m/s | The observer showed High in Live congestion. The walkway’s manual setting stayed Low. |
| AH-5 to D-Spine Entry, Shortest | Distance stayed 767.1 m. The ETA changed from 12.3 to 13.0 minutes. |
| Workshop to CC-Labs, Fastest | The selected walk changed from 547.4 m through the affected path to 602.8 m via another path. |
| Sharing disabled and readings aged out | New submissions stopped. After two minutes the server returned unknown and restored the original ETA. The observer cleared the estimate on its next refresh. |
| Sensor filtering and routing | Tests cover ambiguous paths, stationary and inaccurate fixes, missing device speed, session deduplication, a median with an outlier, a separate stair baseline, expired samples, manual closures and route updates during an active GPS watch. |

The source of a live estimate is optional GPS pace. It measures walking delays among participants. Physical campus measurements and threshold calibration remain open. [Map with simulated phone readings](screenshots/live-congestion-demo.png)

## 25 November 2026 · Flag Lawns crossing

Ten landmarks on the student-marked map placed the west end on the Flag Lawns road and the east end on the Library covered walkway. The north-up map fit had a 0.58-pixel RMS error. The previously mapped walk between the marked points was 222.9 m. With the 55.9 m reported footpath joined at both ends, the walk measures 57.2 m. The path alignment and access are based on the student report.

| Check | Observed result |
| --- | --- |
| AH-5 to D-Spine Entry with the three saved congestion reports | Shortest walk via Flag Lawns is 767.1 m, estimated at 12.3 minutes. The previous shortest was 859.6 m and 13.5 minutes. |
| Reverse trip and routing modes | The same crossing ranked first in both directions in Shortest, Fastest and Smart. |
| Simulated GPS on the crossing | The route started on the footpath and joined the covered walkway toward D-Spine. |
| Reported closure in a test database | All offered walks avoided the crossing. The shortest was 859.6 m. Reopening restored the 767.1 m route. |
| Campus-wide geometry check | 6,241 ordered pairs among 79 mapped places and 17,141 returned walk options. Distances matched path geometry plus the approach to each pin. |
| Build and automated tests | 43 backend tests and 18 frontend tests passed. The production frontend built and 13 read-only HTTP checks passed through the running app. |
| Enrolled student walkthrough | Registration, saved enrollment, generated and manual timetable entries, next-class navigation, both starting-location modes, simulated GPS guidance and arrival, closure and reopening passed. A class with an unmapped room such as C404 remains on the timetable and allows a walk to any other mapped destination. |
| Chrome map controls | Tapping a shared stretch kept the current route. A distinct branch, time badge and route row selected an alternative. **Use shortest** and **Find route** restored the preferred walk on desktop. The phone layout also supported selecting and restoring a walk. |

The live update preserved all 20 entries in the demo timetable and the three existing path reports. The map fit measures how closely the drawing matches the map. On-site access, surface and opening hours still need a field check. [Live map screenshot](screenshots/flag-lawns-crossing.png)

## 25 November 2026 · Walking alternatives and demo rehearsal

The local H2 demo passed 39 backend tests, 18 frontend tests and a production build. An isolated HTTP audit checked all 6,241 ordered pairs across 79 mapped places, including same-place journeys. All 17,025 returned walks were loop-free, followed open mapped segments and had geometry consistent with their reported distance. The audit found one practical option for 661 pairs, two for 376, and three for 5,204. Counts refer to a campus with all reported paths open.

Chrome exercised account creation, section selection, weekly timetable generation, sign-in after a reload, navigation from the next class, directory search, selecting the map line and its time label, manual and detected starts, permission denial, live guidance for an alternative, a 390 px layout, and loss of external map tiles. The isolated demo also passed 15 HTTP checks, including class edits and a closure. The packaged backend also passed the 15 HTTP checks and an account-to-timetable test against an isolated MySQL 8.4 instance. The installed app passed all 13 read-only HTTP checks and the routing walkthrough. GPS positions were simulated. Indoor alignment and access hours still need checking on campus.

See the [route comparison from the running app](screenshots/walking-alternatives.png).

### A two-minute demonstration

1. Open **Explore demo**. Choose **Library → LT-3**. The selected B-Dome academic passage is 324.8 m and 4.3 min. Select the lobby alternative at 477.3 m or D Spine at 647.5 m to show the map, ETA and walking directions changing together.
2. Open **Context simulator**, search for **B-Dome academic passage**, toggle it to **Closed** and click **Apply**. Choose **View routes**. The preferred walk now follows D Spine. Reopen the passage and click **Apply** to restore the original options.
3. In **Context simulator**, choose **Try Monday, 1:42 PM**, then **View routes**. **Take me to class** connects the demo timetable to the LT-3 route and recommended departure. Use **Use current time** to end the simulation.

Run the full read-only audit against a local demo with normal open-path conditions:

```powershell
node scripts/verify-api.mjs http://127.0.0.1:5173/api --all-pairs
```

## 23 November 2026 · Student enrollment

- Extracted 377 courses, 789 sections, and 1,266 weekly meetings from the semester timetable. Checked grouped weekdays, split meeting blocks, explicit time ranges, repeated practical sections, and TBA rooms and times.
- Passed 32 backend tests, 16 frontend tests, and the production build. Chrome verified new-account onboarding, selection of a practical section, timetable generation, navigation to a mapped class, sign-out and re-login, and the 390 px layout.
- Accounts and enrollments survived an H2 restart. Registration, generation, and re-login passed against MySQL 8.4. The original localhost app passed the read-only API smoke checks after updating.

## 23 November 2026 · AH and CH hostel coverage

- Added AH-1 through AH-9 and CH-1 through CH-7. All 16 new destinations passed two-way routing to LT-3. The original 86 ways and 539 nodes were retained.
- Maven verify passed 29 backend tests. All 16 frontend tests, the production build, and 12 HTTP checks against a packaged demo backend passed.
- At simulated Monday 1:42 PM, the AH-1 to LT-3 route changed from 520.2 m and 6.9 min to 1,308.0 m and 17.4 min when mapped way 346559956 was closed. The recommendation changed from waiting until 1:50 PM to leaving immediately for the 2:00 PM class.
- These checks validate connected outdoor approaches. Door positions and the walk itself still need on-campus verification.

## 23 November 2026 · Windows relocation

The application was rebuilt and tested from the relocated D: drive project.

| Check | Result |
| --- | --- |
| Java 17 / Maven clean verify | 28 tests passed and a new executable JAR was built |
| TypeScript / React / Vite | 16 tests passed and the production bundle built |
| H2 demo via Vite | 11 HTTP checks and 10 Chrome workflow checks passed |
| Docker Compose with Nginx and MySQL 8.4.11 | Both images built. 11 HTTP checks and 10 Chrome workflow checks passed through Nginx |
| MySQL persistence | A timetable entry and a walkway report survived a full stack restart |
| Saved demo database | A temporary copy passed 9 read-only API checks. The original file's checksum matched before and after |
| Phone emulation | All four pages fit 320 px and 390 px widths. Chrome geolocation reached the live routing API from the HTTPS production preview with a temporary local certificate |
| Map tiles | Live OpenStreetMap tiles loaded in Chrome. A simulated tile outage preserved directions and saved walking geometry |
| Optional WebMCP tools | Both read-only tools registered and returned data in Chrome with a simulated tool registry |

Browser workflows covered recovery after a failed startup request, route comparison, location search, timetable editing and conflict handling, simulation time, walkway closure and congestion reports, location consent, voice callbacks, and simulated arrival. Switching pages during map zoom completed without uncaught browser errors.

GPS interruptions now pause guidance and reset arrival confirmation until fresh fixes arrive. The live ETA uses campus time (IST). Timetable entries at unverified places show their status and remain editable. Leaflet zoom animations are disabled so map controls can safely handle rapid page switches.

The mobile browser checks used emulated GPS. A physical campus walk and certificate trust on an actual phone still need field verification.

## 15–16 October 2026 · Walking navigation update

Navigation update: 15–16 October 2026. OSM extract downloaded 15 October 2026.

| Check | Result |
| --- | --- |
| Java 17 / Maven verify, executable JAR | Passed; rebuilt with the walking network |
| Backend tests | 28 passed: 7 legacy algorithm, 13 API integration, 8 walking network tests |
| React GPS/navigation tests | 14 passed using simulated positions and permission callbacks |
| Strict TypeScript and Vite production build | Passed |
| HTTP checks through frontend `/api` proxy | 11 passed against the rebuilt JAR and isolated in-memory H2 |
| D-side update on the saved demo database | 9 read-only HTTP checks passed; 14 added places are returned as mapped |
| Desktop browser | Verified mapped route, destination changes, path closure save/restore and next-class unavailable state |
| Phone layout | Inspected at 390 × 844; controls fit the viewport |
| Physical phone GPS / campus walk | Not performed; field acceptance remains necessary |
| Trusted HTTPS on the user's phone | Configuration and instructions supplied; certificate setup is not installed automatically |
| Optional WebMCP | Tool registration observed; invocation not tested in this update |
| MySQL and full Docker images | Not revalidated for this navigation update |

Backend checks confirm that each returned segment belongs to imported OSM geometry, route distance matches the polyline, all 25 mapped places are reachable, projected GPS starts work within a segment, congestion affects ETA, closed ways are omitted, invalid GPS is rejected and unverified pins cannot be routed to. D-side coverage checks verify D-Mess, DH-1–DH-6, DLT-5–DLT-10 and D-Spine Entry in both travel directions. Regression tests let service transactions complete, verifying that unavailable-route recommendations retain the next class without a rollback error.

Frontend tests cover bends and turn timing, stale/inaccurate GPS, permission denial, actual-coordinate requests, stopping and cancelling, destination changes, late responses, changing location or losing accuracy while a request is pending, off-route hysteresis, arrival confirmation and HTTPS requirements. They do not use or record the user's physical location.

HTTP tests cover readiness and provenance, all three routing modes, measured geometry, GPS inputs, unavailable destinations, next-class/departure arithmetic, closures and timetable CRUD/conflicts. Temporary classes and path reports were restored. Tests used an isolated database; the saved demo database was not reset or modified.

Browser checks found and resolved a transaction-boundary error for classes at unverified locations. The corrected UI displays the class and explains why routing is unavailable. Snapshot: [mapped navigation](screenshots/mapped-navigation.png).

The earlier 6 September 2026 version was tested with MySQL 8.4.11; its full Docker image build failed because the host disk filled up. Those historical results do not validate the new mapped router on MySQL. The updated schema adds `walkway_conditions` without replacing existing timetable/location data.

See [walking-navigation.md](walking-navigation.md) for coverage, HTTPS setup and physical field acceptance. No claim is made of surveyed entrances, live crowd sensing, background phone navigation or verified wheelchair accessibility.

## Expanded campus directory

All 79 mapped locations were reachable from the Library in backend tests. Main Gate and Placement Cell routed in both directions in all three modes. The live route API also accepted a simulated GPS start at Main Gate. Chrome verified the entrance and campus services filters, the shared B-Dome marker, the Main Gate to Placement Cell route, and the GPS start with lobby instructions. The packaged backend passed 13 HTTP smoke checks on the temporary database before the local app was updated.
