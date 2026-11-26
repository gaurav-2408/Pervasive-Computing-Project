# Mapped paths and live walking navigation

Campus Compass routes along OpenStreetMap roads, footways and steps and supplements them with campus-sourced academic passages and a student-reported outdoor footpath. The OpenStreetMap extract was downloaded on **15 October 2026** and contributes **539 connected nodes, 575 segments and 86 ways**. Routing uses the saved graph. Background map tiles still need internet.

## Coverage

The directory has 79 routable places. It includes lecture theatres, academic buildings, CC-Labs, the Library, SAC, hostels, dining, sports grounds, and the campus services directory. Routes end at mapped walking approaches. Building pins can sit beyond the walking graph, and the app reports the estimated distance between the arrival point and the pin.

Main Gate uses the gatehouse by the entrance roundabout. Medical Centre uses the footprint beside the Shopping Complex. Placement Cell and Auditorium use the B-Dome approach, with destination-specific instructions for the final approach. Campus Gym uses the SAC approach. The directory and map keep each of these destinations selectable even when they share an approach. See the [campus entrance map](https://www.bits-pilani.ac.in/wp-content/uploads/2024_11_30_Mhadei_Workshop_2.pdf#page=2), [campus masterplan](https://swd.bits-goa.ac.in/media/INFORMATION_BOOKLET-GENERAL_GUIDELINES-SWD.pdf#page=2), [official virtual tour](https://www.bits-goa.ac.in/bits-goa-campus/index.htm), and [campus facilities directory](https://www.bits-pilani.ac.in/goa/campus-facilities/).

Hostel coverage includes AH-1–AH-9, CH-1–CH-7, and DH-1–DH-6. CH-6 uses the southwest courtyard of the shared CH-5/CH-6 footprint, labeled 2.15 on the campus masterplan. AH-10 still needs a verified access point in the walking dataset.

A-Wing, C-Wing and the generic legacy Hostel A/B records are marked unverified. A recommendation for an unverified destination returns `NO_ROUTE` with the next class retained. Existing location IDs are preserved so saved timetables can retain their references.

The importer preserves shared OSM nodes, pedestrian direction restrictions and road bends, excludes forbidden pedestrian access and disconnected fragments, and retains the main connected campus network. Campus passages connect at explicit junctions. A closure that disconnects the trip returns HTTP 422. The graph includes steps and gives walking directions to mapped approaches. Check signs for campus access restrictions.

For the Library, the planner compares the road approach with the covered walkway that joins D Spine. It uses the route preference and current path conditions to choose between them. The map marks where the mapped walk starts when the building pin sits away from the route.

The Library–LT-3 route can use the **B-Dome academic passage**. Campus tour scenes show the Library lobby connecting to B-Dome and the passage toward the lecture-theatre lobbies. The conference map identifies the pedestrian connection from B-Dome toward D-Spine. The approximate bends follow the user’s marked route between the Library covered walkway and the LT-3 approach. The app gives a single instruction through the passage and labels its alignment approximate. A recorded passage closure restores the road detour. [BITS Goa virtual tour](https://www.bits-goa.ac.in/bits-goa-campus/index.htm) · [Campus pedestrian map](https://sites.google.com/goa.bits-pilani.ac.in/map-contacts-info-ismc26goa)

The **Flag Lawns footpath** connects the road east of the lawns to the Library covered walkway. A student marked this outdoor crossing on 25 November 2026. Ten campus landmarks place its endpoints on the two existing ways. The alignment is approximate and the surface and access hours have not been surveyed. A closure report for the footpath removes it from all route choices.

### Comparing walking routes

The planner shows up to three distinct mapped walks for the selected preference. Select a route line, a time label, or a row below the map to see that walk’s distance, ETA and directions. The green legend identifies the shortest, fastest or recommended walk until you select an alternative. Tap **Use shortest**, **Use fastest** or **Use recommended** to restore the first choice. Tapping a shared section keeps the current selection. **Find route** recalculates and selects the first choice. If only one practical mapped walk is available, it appears once. Live GPS checks a selected alternative against current conditions from the walker’s position.

The B-Dome lobby entrance connects the Flag Lawns side to the academic passage. Its approximate alignment uses the conference arrival point, registration entrance and start of the signed walk to D-Spine. DLT-5 through DLT-9 also use the D-Spine approach indicated by the organizers. The last metres from that corridor to the room are estimated. The local map distinguishes covered footways and building passages tagged in OpenStreetMap. [Conference pedestrian map](https://sites.google.com/goa.bits-pilani.ac.in/map-contacts-info-ismc26goa) · [BITS Goa virtual tour](https://www.bits-goa.ac.in/bits-goa-campus/index.htm)

For an unchanged set of conditions, ranking uses the selected distance, time or context score, including access distances. Alternatives come from loop-free walks through different junctions and a separate outdoor search when the preferred walk goes indoors. The planner filters highly overlapping paths, small variations under 18 m and long detours. Closure reports apply to every option. If external map tiles fail, saved campus and building outlines load from the app itself.


## Choose a starting location

In **Plan your walk**, **Choose manually** lets you select a mapped campus place. **Detect my location** shows the device’s position and reported accuracy on the map. It tries for up to 25 seconds to improve a rough first reading. A fresh reading with accuracy within 40 metres and a mapped path within 40 metres can start a route or a next-class estimate. A rough or off-network position stays visible. Choose **Refresh location** for a new reading, or **Choose manually** to start at a campus landmark. If the browser denies permission, enable location for the site and the device, then retry. A phone accessing the app over the campus network needs its trusted HTTPS address.

In **Context simulator**, search by a nearby landmark (for example, `CH-1`), a path type, or a way ID. Names such as “Service road near …” describe proximity to mapped landmarks. **Show on map** highlights the full geometry that a congestion or closure report will affect.

## Live navigation

Choose a confirmed destination and press **Start live navigation**. Grant precise location access. The source selector is replaced by device GPS, and simulated time is cleared. The app provides a moving position and accuracy circle, map following/recentering, directions, remaining distance, estimated arrival time and optional spoken instructions.

- Fixes must be at most 15 seconds old with reported accuracy within 40 metres. Weak, stale or implausibly jumping fixes pause guidance.
- GPS starts must be within 40 metres of a mapped path. An unmapped/off-campus start is rejected rather than connected with a fabricated route.
- Two consecutive off-route fixes trigger recalculation, with at least 10 seconds between route requests. The off-route threshold is the larger of 25 metres and 1.5 times reported GPS accuracy.
- Arrival requires two fixes within 18 metres of the mapped endpoint, at most 18 mapped metres remaining, and accuracy within 20 metres. Arrival means the mapped access point has been reached; entrance signs may still be needed.
- Stop, destination changes and leaving the app cancel outstanding requests and release the location watcher. Keep the browser page open: background or lock-screen navigation is not guaranteed by browser geolocation.
- Live navigation sends coordinates to the campus backend to calculate a route. **Share my walking pace during live navigation** is a separate, optional contribution to live congestion.

### Live pedestrian congestion

On participating phones, the app matches two accurate GPS fixes to the same unambiguous campus path. It uses the device's walking speed when available or estimates speed from displacement. It skips poor fixes, ambiguous intersections, closed ways, stationary readings and implausible speeds. The observation contains the way ID, a walking speed and a timestamp. The server keeps one recent observation per browser session in memory. Moving to another path replaces that session’s previous reading. Each reading expires after two minutes.

A path receives a live level when at least three distinct sessions have recent readings on it. The median pace is compared with the normal mapped walking pace (75 m/min on paths, 45 m/min on steps). Below 55% gives high congestion, below 80% gives medium, and the remaining speeds give low. These are initial slowdown thresholds. GPS pace estimates travel delay among participating walkers.

The map checks conditions every 15 seconds. GPS readings always use the real observation time. **Live congestion** lists paths with qualifying readings. Unknown coverage is labelled explicitly. Route time uses the higher of manual and live congestion. All modes exclude a closed path. The distance-first route can keep the same geometry with a different ETA. Fastest and Smart can select a different path, and next-class departure advice uses the updated ETA.

For an on-campus demonstration, open the same HTTPS deployment on three phones, enable sharing and start live navigation. Walk on the same mapped path with good GPS reception, away from ambiguous junctions. Open the live congestion list on another device to view the estimate. Ending sharing stops new contributions. The latest contribution ages out automatically. [Browser demonstration using simulated phone GPS](screenshots/live-congestion-demo.png)

## Test on a phone over HTTPS

Desktop `http://localhost:5173` or `http://127.0.0.1:5173` supports browser location. A phone opening an ordinary `http://192.168...` address does **not** have a secure context. Use HTTPS with a certificate trusted by that phone, and allow precise location. See [browser geolocation requirements](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/watchPosition).

For a local development test, keep the laptop and phone on the same trusted Wi-Fi and keep the backend running on port 8080. Configure a certificate that includes the laptop's LAN IP. [mkcert's official instructions](https://github.com/FiloSottile/mkcert#installation) explain installation and [mobile certificate trust](https://github.com/FiloSottile/mkcert#mobile-devices). Certificate trust changes are a manual setup step; this project does not install a root certificate. Never share the CA private key.

Once mkcert is installed, these commands are an example from the `frontend` directory. Replace `192.168.1.10` with your laptop's IPv4 address from `ipconfig`:

```powershell
New-Item -ItemType Directory -Force certs
mkcert -install
mkcert -cert-file certs/campus.pem -key-file certs/campus-key.pem localhost 127.0.0.1 192.168.1.10
$env:CAMPUS_HTTPS_CERT = (Resolve-Path certs/campus.pem).Path
$env:CAMPUS_HTTPS_KEY = (Resolve-Path certs/campus-key.pem).Path
npm run dev -- --host 0.0.0.0
```

Install/trust **only the root certificate** on your own phone as described by mkcert, then open `https://192.168.1.10:5173`. If Windows Firewall prompts, allow the development server on your private network. A certificate warning must be resolved for reliable secure-context operation. Certificates are ignored by Git. Stop the server after testing; walkway reports remain shared in this development deployment. For a deployed version, serve the built frontend and `/api` behind a trusted HTTPS reverse proxy.

## Map maintenance and attribution

Raw data: `backend/src/main/resources/map/bits-goa.osm`. Runtime network: `bits-goa-walkways.json` in that directory. The source is the [OpenStreetMap map API](https://api.openstreetmap.org/api/0.6/map?bbox=73.873,15.386,73.885,15.397), bounding box `73.873,15.386,73.885,15.397`. Data © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). Attribution and download metadata are retained in the snapshot and exposed by `/api/walkways/metadata`.

After obtaining an updated extract, rebuild the runtime network from the project root:

```powershell
python scripts/import-walkways.py backend/src/main/resources/map/bits-goa.osm backend/src/main/resources/map/bits-goa-walkways.json --basemap frontend/src/campus-base.json
cd backend
.\mvnw.cmd verify
```

Pass `--downloaded-at` with the original extract timestamp when rebuilding from the same downloaded file. Review changed geometry and place IDs before replacing a running map. `WalkingNetwork.placeIds` maps existing location IDs to confirmed OSM IDs. New locations need verified place coordinates and connected pedestrian access; do not substitute guessed coordinates. The legacy `/api/edges` endpoints remain for compatibility with old demo data, but changing them has no effect on the mapped router. Update `/api/walkways/{osmWayId}/context` instead.

The offline audit aligns a north-up marked screenshot with campus landmarks and measures the shortest walk between the marked endpoints. Running it without a trace lists nearby junctions with long walking detours for field review. A short straight-line distance alone cannot establish public access or a connection between floors.

```sh
python scripts/audit-walkways.py --trace docs/map-reports/flag-lawns.json
python scripts/audit-walkways.py --limit 10
```

## Field acceptance

Automated tests simulate GPS and verify routing geometry; a physical campus walk is still required. Test a mapped journey outdoors on a phone, compare turns with signs, intentionally take an alternate mapped path, check recalculation and arrival, deny/re-enable location, and confirm that loss of GPS or network pauses guidance without inventing a path. No one has surveyed the building entrances as part of this implementation.
