# Campus Compass presentation

## Faculty presentation and speaking plan

Use the [nine-slide Campus Compass deck](output/Campus_Compass_Pervasive_Computing.pptx). The timings allow 7 minutes 20 seconds before questions.

| Slides | Presenter | Time | What the audience should see |
| --- | --- | --- | --- |
| 1–2 · Campus Compass and the problem | Piyush Verma | 1 min 45 sec | Follow a student at AH-1 with a 2 PM class in LT-3. Show how selecting course sections gives the app a destination and a deadline. |
| 3 · How Campus Compass plans a walk | Gaurav Jain | 1 min | Trace the route through the campus graph. Explain how a closure removes a path and how an approaching class gives walking time more weight. |
| 4 · GPS and live walking pace | Yashraj Verma | 1 min | Explain the two 40 m checks for a GPS start, manual selection, and how opt-in pace readings become a live estimate. |
| 5–6 · Dataset and user study | Gaurav Jain | 1 min 35 sec | Introduce the timetable and map datasets. Trace the blue Flag Lawns crossing to its two junctions. Describe the three annotations as feedback from one reviewer. |
| 7–8 · Evaluation and lessons | Yashraj Verma | 1 min 30 sec | Show the 6.0 to 10.4 minute change, the 92.5 m shortcut saving and the three-session congestion result. Distinguish simulated GPS from an on-campus walk. |
| 9 · Team contributions | Piyush Verma | 30 sec | Introduce the three responsibilities. Close by connecting timetable, path choice and live context to the student’s departure decision. |

### Piyush Verma · Timetable and departure advice

Open the departure calculation on slide 2. In the open-passage example, a 2 PM class minus a six-minute walk and a three-minute buffer gives 1:51 PM. The route estimate enters the calculation here. [ContextEngine.recommendation, line 53](../backend/src/main/java/com/smartcampus/navigation/service/ContextEngine.java#L53)

```java
long travelSeconds = (long) Math.ceil(route.estimatedTimeMinutes() * 60);
ZonedDateTime leave = next.startsAt().minusSeconds(travelSeconds).minusMinutes(safetyBuffer);
```

The timetable importer reads the semester PDF. The selection screen saves section IDs. The service expands each selected section into weekly meetings and finds the next class. [PDF import](../scripts/import-timetable.py#L68) · [Save selected sections](../frontend/src/EnrollmentPage.tsx#L68) · [Generate meetings](../backend/src/main/java/com/smartcampus/navigation/service/ScheduleService.java#L51) · [Find the next class](../backend/src/main/java/com/smartcampus/navigation/service/ScheduleService.java#L122)

For a reproducible example, the enrollment test selects the lecture and tutorial for CS F372, checks four timetable entries, and requests a route to the next class in LT-1. [Enrollment integration test](../backend/src/test/java/com/smartcampus/navigation/EnrollmentIntegrationTest.java#L42)

### Gaurav Jain · Campus map and pedestrian routing

Open the search on slide 3. Each time Dijkstra finds a cheaper way to a junction, it records the incoming path and puts the junction back in the priority queue. These are the lines that do it. [WalkingPaths.search, line 33](../backend/src/main/java/com/smartcampus/navigation/service/WalkingPaths.java#L33)

```java
double cost = current.cost() + arc.score();
if (cost >= costs.getOrDefault(next, Double.POSITIVE_INFINITY)) continue;
costs.put(next, cost);
links.put(next, arc);
queue.add(new Visit(next, cost));
```

For slide 6, show the student-reported Flag Lawns footpath in the map data. The router excludes closed segments and retains up to three distinct walks. The regression test checks the 767.1 m hostel route in both directions and checks that an alternative exists. [Flag Lawns crossing](../backend/src/main/resources/map/campus-passages.json#L76) · [Closures](../backend/src/main/java/com/smartcampus/navigation/service/WalkingNetwork.java#L378) · [Route alternatives](../backend/src/main/java/com/smartcampus/navigation/service/WalkingNetwork.java#L277) · [Crossing test](../backend/src/test/java/com/smartcampus/navigation/WalkingNavigationTest.java#L137)

### Yashraj Verma · Device location, live congestion and evaluation

Open the congestion calculation on slide 4. Each session contributes its latest valid reading. A path needs at least three distinct sessions in a two-minute window. The server classifies the median pace relative to the usual walking speed for that path. [LiveCongestion.snapshot, line 54](../backend/src/main/java/com/smartcampus/navigation/service/LiveCongestion.java#L54)

```java
if (ratios.size() < MIN_CONTRIBUTORS) return;
ratios.sort(Double::compare);
int middle = ratios.size() / 2;
double median = (ratios.get((ratios.size() - 1) / 2) + ratios.get(middle)) / 2;
```

The location watcher requests a fix, the sampler filters movement on a mapped path, and the simulator lets a presenter set a manual path condition. For slide 7, the session test and browser evaluation show why two sessions gave unknown coverage and a third slow session produced High. [Device location](../frontend/src/deviceLocation.ts#L24) · [Pace sampler](../frontend/src/useWalkingPace.ts#L33) · [Simulator update](../frontend/src/SimulatorPage.tsx#L18) · [Session test](../backend/src/test/java/com/smartcampus/navigation/LiveCongestionTest.java#L69) · [Browser evaluation](../docs/verification.md#L5)

Use the D-drive working copy for the code demo. The walking graph and live congestion source files are untracked, and the timetable service has local edits. The local Git history records Gaurav Jain on the earlier commit `af202cf`. Slide 9 assigns proposed responsibilities. The team can confirm individual authorship from its own work record.

## Earlier presentation files

- `output/Campus_Compass_Updated_r4.pptx`: nine slides updated to reflect the implemented application, with editable text, diagrams and comparison table.
- `output/Original_Extracted_Slides_r4.pptx`: the nine supplied image panels, one per slide in reading order.
- `output/Extracted_Images.zip`: all nine individual PNG panels. They are also available in `extracted-images/`.

The extracted images retain the resolution of the supplied collage, approximately 500 by 330 pixels per panel. The updated presentation rebuilds the text and uses captured application output for its map and navigation example.

The demonstration uses Monday, 7 September 2026 at 1:42 PM IST, with the original seeded path conditions. The next class is Operating Systems at LT-3 at 2:00 PM. The recommended route is Library via C-Wing to LT-3, 480 m and 6 minutes. A 3-minute buffer gives a 1:51 PM departure time. Campus locations and path measurements are approximate demonstration data.

Private authoring files and review renders are in `.build/`.
