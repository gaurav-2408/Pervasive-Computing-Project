package com.smartcampus.navigation.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.entity.*;
import com.smartcampus.navigation.exception.ApiException;
import com.smartcampus.navigation.repository.WalkwayConditionRepository;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.io.IOException;
import com.smartcampus.navigation.service.WalkingPaths.Arc;
import java.util.*;

/** Routes on connected OSM ways and explicitly mapped campus passages. */
@Service
public class WalkingNetwork {
    public record Point(double lat,double lon) { public List<Double> coordinates(){return List.of(lat,lon);} }
    public record Node(long id,double lat,double lon) { Point point(){return new Point(lat,lon);} }
    public record Way(long id,String name,String highway,String surface,String footDirection,List<List<Long>> segments,String sourceUrl,boolean buildingPassage,String sourceNote) {
        boolean supplemental() { return sourceUrl != null || sourceNote != null; }
        boolean indoors() { return buildingPassage || "corridor".equals(highway); }
    }
    public record Place(String osmType,long osmId,String name,double latitude,double longitude,String nameSource) {}
    public record Data(String source,String license,String sourceUrl,String downloadedAt,List<Double> bounds,
                       List<List<Double>> campusBoundary,List<Node> nodes,List<Way> ways,List<Place> places) {}
    private record Segment(String key,long a,long b,Way way) {}
    private record Snap(Segment segment,Point point,double fraction,double offset,long node) {}
    private record Cut(long id,double fraction) {}
    public record Result(List<List<Double>> coordinates,List<RouteStep> steps,List<Long> wayIds,
        double distance,double minutes,double score,double mappedDistance,double startGap,double endGap,List<String> warnings,String geometrySource) {}

    // The covered Library walkway connects to D Spine at OSM node 3670523575.
    private static final long B_DOME_PASSAGE = -1001L;
    private static final List<Long> DOME_APPROACHES = List.of(B_DOME_PASSAGE, -1002L);
    private static final List<Long> D_SPINE = List.of(1257351317L);
    private static final Map<Long, List<Long>> ALTERNATE_APPROACHES = Map.ofEntries(
        Map.entry(1L, List.of(362800552L)), Map.entry(2L, DOME_APPROACHES),
        Map.entry(11L, DOME_APPROACHES), Map.entry(49L, DOME_APPROACHES),
        Map.entry(26L, D_SPINE), Map.entry(27L, D_SPINE), Map.entry(28L, D_SPINE),
        Map.entry(29L, D_SPINE), Map.entry(30L, D_SPINE));

    private final Data data;
    private final List<Place> landmarkPlaces;
    private final Map<Long,Point> points=new LinkedHashMap<>();
    private final Map<Long,Way> ways=new LinkedHashMap<>();
    private final List<Segment> segments=new ArrayList<>();
    private final WalkwayConditionRepository conditions;
    private final LiveCongestion liveCongestion;
    // Only identifiable OSM places are enabled. Unverified legacy demo pins are never routed to.
    private final Map<Long,Long> placeIds=Map.ofEntries(Map.entry(1L,374521827L),Map.entry(2L,364881941L),
        Map.entry(3L,374527287L),Map.entry(4L,374527286L),Map.entry(5L,374535099L),Map.entry(6L,374535100L),
        Map.entry(9L,360813949L),Map.entry(10L,7393250735L),
        Map.entry(11L,364881941L),Map.entry(12L,5571267L),Map.entry(13L,1479724986L),Map.entry(16L,360813941L),
        Map.entry(17L,374518633L),Map.entry(18L,12308515370L),
        Map.entry(19L,969278392L),Map.entry(20L,969278388L),Map.entry(21L,969278389L),Map.entry(22L,969278391L),
        Map.entry(23L,969278390L),Map.entry(24L,1257351315L),Map.entry(25L,1257351316L),Map.entry(26L,1502383554L),
        Map.entry(27L,1257355130L),Map.entry(28L,1257355122L),Map.entry(29L,1502383555L),Map.entry(30L,1502383556L),
        Map.entry(31L,1257355121L),Map.entry(32L,13751877602L),
        Map.entry(33L,5571274L),Map.entry(34L,5571280L),Map.entry(35L,5571266L),
        Map.entry(36L,5571270L),Map.entry(37L,5571271L),Map.entry(38L,360816615L),
        Map.entry(39L,1257355131L),Map.entry(40L,5571273L),Map.entry(41L,5571275L),
        Map.entry(42L,5571276L),Map.entry(43L,5571268L),Map.entry(44L,5571269L),
        Map.entry(45L,5571279L),Map.entry(46L,5571277L),Map.entry(47L,5571272L),
        Map.entry(48L,1089934382L),
        Map.entry(49L,364881941L),Map.entry(50L,360816636L),Map.entry(51L,374518627L),Map.entry(52L,374535094L),
        Map.entry(53L,3641871574L),Map.entry(54L,4286110389L),Map.entry(55L,4286103891L),Map.entry(56L,346559952L),
        Map.entry(57L,362814523L),Map.entry(58L,402843826L),Map.entry(59L,1257355136L),Map.entry(60L,790847487L),
        Map.entry(61L,362814500L),Map.entry(62L,1257355134L),Map.entry(63L,374541874L),Map.entry(64L,374543872L),
        Map.entry(65L,12308518641L),Map.entry(66L,11690181854L),Map.entry(67L,12308518642L),Map.entry(68L,4286089692L),
        Map.entry(69L,4286089693L),Map.entry(70L,12308515371L),Map.entry(71L,1257355128L),Map.entry(72L,1489509108L),
        Map.entry(73L,1257355124L),Map.entry(74L,1257355125L),Map.entry(75L,13751863001L),Map.entry(76L,13751863201L),
        Map.entry(77L,13752030701L),Map.entry(78L,13751863101L),Map.entry(79L,13752030602L),Map.entry(80L,13742786901L),
        Map.entry(81L,13742634301L),Map.entry(82L,1043640479L),Map.entry(83L,360813949L));

    private record SharedApproach(String source, String arrivalInstruction) {}
    private static final Map<Long, SharedApproach> SHARED_APPROACHES = Map.of(
        11L, new SharedApproach("BITS Goa virtual tour identifies access via B-Dome",
            "Follow signs via B-Dome to the Auditorium."),
        49L, new SharedApproach("BITS Goa virtual tour identifies access via B-Dome",
            "Follow signs via B-Dome to the Placement Unit lobby."),
        83L, new SharedApproach("BITS Goa campus facilities lists the gym at SAC",
            "Follow signs inside the Student Activity Centre to the gym."));

    public WalkingNetwork(ObjectMapper mapper, WalkwayConditionRepository conditions, LiveCongestion liveCongestion) throws IOException {
        this.liveCongestion = liveCongestion;
        this.conditions=conditions;
        try(var input=new ClassPathResource("map/bits-goa-walkways.json").getInputStream()) {
            data=mapper.readValue(input,Data.class);
        }
        var confirmedIds = Set.copyOf(placeIds.values());
        landmarkPlaces = data.places().stream().filter(p -> confirmedIds.contains(p.osmId())).toList();
        data.nodes().forEach(n->points.put(n.id(),n.point()));
        for(Way way:data.ways()) {
            ways.put(way.id(),way);
            for(int i=0;i<way.segments().size();i++) {
                var ids=way.segments().get(i);
                if(!points.containsKey(ids.get(0))||!points.containsKey(ids.get(1))) throw new IOException("Incomplete walkway topology");
                segments.add(new Segment(way.id()+":"+i,ids.get(0),ids.get(1),way));
            }
        }
        if(segments.isEmpty()) throw new IOException("Walking map is empty");
    }
    public String updatedAt(){return data.downloadedAt();}
    public Map<String,Object> metadata(){return Map.of("source",data.source(),"license",data.license(),
        "sourceUrl",data.sourceUrl(),"downloadedAt",data.downloadedAt(),"wayCount",ways.size(),
        "nodeCount",points.size(),"bounds",data.bounds(),"mappedLocationCount",placeIds.size());}
    public LocationResponse locate(Location location) {
        Long osmId=placeIds.get(location.getId());
        Place p=data.places().stream().filter(v->Objects.equals(v.osmId(),osmId)).findFirst().orElse(null);
        if(p==null) return LocationResponse.from(location);
        String name=switch(location.getId().intValue()) {case 16->"A-Mess";case 17->"CC-Labs";case 18->"Institute Cafeteria";default->location.getName();};
        String source = "OpenStreetMap " + p.osmType() + "/" + p.osmId();
        if (p.nameSource() != null) source += "; label from " + p.nameSource();
        SharedApproach approach = SHARED_APPROACHES.get(location.getId());
        String description = location.getDescription();
        if (approach != null) {
            source += "; " + approach.source();
            if (location.getId() == 11L) description += " Approach via B-Dome.";
            if (location.getId() == 49L) description = "Campus Placement Unit. Approach via B-Dome and follow signs to the Placement Unit lobby.";
        }
        return new LocationResponse(location.getId(),name,p.latitude(),p.longitude(),location.getType(),description,true,
            source + "; mapped walking approach, exact entrance not surveyed");
    }
    public Optional<String> arrivalInstruction(long locationId) {
        return Optional.ofNullable(SHARED_APPROACHES.get(locationId)).map(SharedApproach::arrivalInstruction);
    }
    private Map<Long,WalkwayCondition> savedConditions(){
        Map<Long,WalkwayCondition> result=new HashMap<>();conditions.findAll().forEach(c->result.put(c.getId(),c));return result;
    }
    @Transactional(readOnly=true)
    public List<WalkwayResponse> walkways(){
        var saved=savedConditions();
        var live = liveCongestion.snapshot();
        return ways.values().stream().map(w -> response(w, saved.get(w.id()), live.get(w.id()))).toList();
    }
    private static CongestionLevel effectiveLevel(WalkwayCondition condition, CongestionLevel observed) {
        CongestionLevel manual = condition == null ? CongestionLevel.LOW : condition.getCongestionLevel();
        return observed != null && observed.compareTo(manual) > 0 ? observed : manual;
    }

    @Transactional(readOnly = true)
    public void observe(UUID contributor, long id, long observedAt, double metersPerSecond) {
        Way way = ways.get(id);
        if (way == null) throw new ApiException(HttpStatus.NOT_FOUND, "Mapped walkway not found.");
        if (conditions.findById(id).map(WalkwayCondition::isBlocked).orElse(false))
            throw new ApiException(HttpStatus.CONFLICT, "This path is closed.");
        liveCongestion.record(contributor, id, observedAt, metersPerSecond, usualMetersPerMinute(way) / 60.0);
    }

    private static double usualMetersPerMinute(Way way) { return "steps".equals(way.highway()) ? 45 : 75; }

    private WalkwayResponse response(Way w, WalkwayCondition c, CongestionLevel observed) {
        var geometry=w.segments().stream().map(s->List.of(points.get(s.get(0)).coordinates(),points.get(s.get(1)).coordinates())).toList();
        double meters=w.segments().stream().mapToDouble(s->distance(points.get(s.get(0)),points.get(s.get(1)))).sum();
        return new WalkwayResponse(w.id(),w.name(),w.highway(),w.surface(),geometry,round(meters),c!=null&&c.isBlocked(),c==null?CongestionLevel.LOW:c.getCongestionLevel(),w.sourceUrl(),w.sourceNote(),observed,effectiveLevel(c,observed));
    }
    @Transactional
    public WalkwayResponse update(long id,EdgeContextRequest request){
        Way w=ways.get(id);if(w==null) throw new ApiException(HttpStatus.NOT_FOUND,"Mapped walkway not found");
        WalkwayCondition c=conditions.findById(id).orElseGet(WalkwayCondition::new);
        c.setId(id);c.setBlocked(request.blocked());c.setCongestionLevel(request.congestionLevel());
        return response(w, conditions.save(c), liveCongestion.snapshot().get(id));
    }
    public static double distance(Point a,Point b){
        double lat=Math.toRadians(b.lat()-a.lat()),lon=Math.toRadians(b.lon()-a.lon());
        double h=Math.pow(Math.sin(lat/2),2)+Math.cos(Math.toRadians(a.lat()))*Math.cos(Math.toRadians(b.lat()))*Math.pow(Math.sin(lon/2),2);
        return 6371000*2*Math.asin(Math.sqrt(Math.min(1,h)));
    }
    private Snap closestSnap(Point p, long virtualId, List<Segment> candidates) {
        Snap best=null;
        for(Segment segment:candidates){
            Point a=points.get(segment.a()),b=points.get(segment.b());
            double scale=Math.cos(Math.toRadians(p.lat()));
            double dx=(b.lon()-a.lon())*scale,dy=b.lat()-a.lat();
            double t=Math.max(0,Math.min(1,(((p.lon()-a.lon())*scale)*dx+(p.lat()-a.lat())*dy)/(dx*dx+dy*dy)));
            if(!Double.isFinite(t))continue;
            Point q=new Point(a.lat()+(b.lat()-a.lat())*t,a.lon()+(b.lon()-a.lon())*t);
            double gap=distance(p,q);
            if(best==null||gap<best.offset())best=new Snap(segment,q,t,gap,t<1e-8?segment.a():t>1-1e-8?segment.b():virtualId);
        }
        return best;
    }

    private List<Snap> approaches(Point point, long virtualId, double maxOffset, long locationId,
            Map<Long, WalkwayCondition> saved) {
        if (!Double.isFinite(point.lat()) || !Double.isFinite(point.lon())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid GPS coordinates");
        }
        // Keep building pins on their established approaches. GPS can start on
        // an open campus passage if the walker is already on it.
        var candidates = segments.stream().filter(segment -> {
            if (!segment.way().supplemental()) return true;
            var condition = saved.get(segment.way().id());
            return locationId == 0 && (condition == null || !condition.isBlocked());
        }).toList();
        Snap nearest = closestSnap(point, virtualId, candidates);
        if (nearest == null || nearest.offset() > maxOffset) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY,
                "No mapped campus walking path within " + (int) maxOffset + " m of this position. Move to a mapped path or choose a confirmed campus location.");
        }

        List<Snap> options = new ArrayList<>();
        options.add(nearest);
        for (long wayId : ALTERNATE_APPROACHES.getOrDefault(locationId, List.of())) {
            WalkwayCondition condition = saved.get(wayId);
            if (condition != null && condition.isBlocked()) continue;
            var nearby = segments.stream().filter(segment -> segment.way().id() == wayId).toList();
            Snap approach = closestSnap(point, virtualId, nearby);
            if (approach != null && approach.offset() <= maxOffset && !approach.point().equals(nearest.point())) {
                options.add(approach);
            }
        }
        return options;
    }

    @Transactional(readOnly = true, noRollbackFor = ApiException.class)
    public Result route(Point start, Point end, RoutingMode mode, boolean urgent, boolean gps) {
        return route(start, end, mode, urgent, gps, 0, 0);
    }

    @Transactional(readOnly = true, noRollbackFor = ApiException.class)
    public Result route(LocationResponse start, LocationResponse end, RoutingMode mode, boolean urgent, boolean gps) {
        return route(new Point(start.latitude(), start.longitude()), new Point(end.latitude(), end.longitude()),
            mode, urgent, gps, start.id(), end.id());
    }

    @Transactional(readOnly = true, noRollbackFor = ApiException.class)
    public List<Option> options(LocationResponse start, LocationResponse end, RoutingMode mode, boolean urgent, boolean gps) {
        return plan(new Point(start.latitude(), start.longitude()), new Point(end.latitude(), end.longitude()),
            mode, urgent, gps, start.id(), end.id(), true);
    }

    private Result route(Point start, Point end, RoutingMode mode, boolean urgent, boolean gps,
            long sourceId, long destinationId) {
        return plan(start, end, mode, urgent, gps, sourceId, destinationId, false).get(0).path();
    }

    public record Option(String id, String label, Result path) {}
    private record Candidate(Snap start, Snap end, List<Arc> arcs, Map<String,Double> lengths,
            double score, double meters, double minutes) {
        boolean indoors() { return arcs.stream().anyMatch(arc -> arc.way().indoors()); }
        double mappedMeters() { return meters - start.offset() - end.offset(); }
    }

    private List<Option> plan(Point start, Point end, RoutingMode mode, boolean urgent, boolean gps,
            long sourceId, long destinationId, boolean alternatives) {
        var saved = savedConditions();
        var live = liveCongestion.snapshot();
        var sources = approaches(start, -1, gps ? 40 : 120, sourceId, saved);
        var destinations = approaches(end, -2, 120, destinationId, saved);
        List<Candidate> candidates = new ArrayList<>();
        for (Snap source : sources) {
            for (Snap target : destinations) {
                WalkingPaths graph = graph(source, target, mode, urgent, saved, live);
                for (var arcs : graph.candidates(source.node(), target.node(), alternatives)) {
                    double access = source.offset() + target.offset();
                    double meters = access, minutes = access / 75;
                    double score = routeScore(mode, urgent, meters, minutes, 0);
                    Map<String, Double> lengths = new HashMap<>();
                    for (Arc arc : arcs) {
                        meters += arc.meters();
                        minutes += arc.minutes();
                        score += arc.score();
                        lengths.merge(arc.segment(), arc.meters(), Double::sum);
                    }
                    candidates.add(new Candidate(source, target, arcs, lengths, score, meters, minutes));
                }
            }
        }
        if (candidates.isEmpty()) throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY,
            "No connected open walking route exists in the mapped network. Check reported closures or choose another mapped access point.");
        candidates.sort(Comparator.comparingDouble(Candidate::score).thenComparingDouble(Candidate::meters));
        Candidate first = candidates.get(0);
        List<Candidate> choices = new ArrayList<>(List.of(first));
        if (alternatives && first.mappedMeters() > 0) {
            // A covered shortcut and an outdoor route are useful even when a third route is slightly quicker.
            var reasonable = candidates.stream().filter(p -> p.meters() <= first.meters() * 1.6 + 200
                && p.minutes() <= first.minutes() * 1.6 + 3).toList();
            if (first.indoors()) reasonable.stream().filter(p -> !p.indoors() && distinct(p, first)).findFirst().ifPresent(choices::add);
            for (Candidate p : reasonable) {
                if (choices.size() >= 3) break;
                if (choices.stream().allMatch(other -> distinct(p, other))) choices.add(p);
            }
            choices.sort(Comparator.comparingDouble(Candidate::score).thenComparingDouble(Candidate::meters));
        }
        List<String> labels = choices.stream().map(p -> label(p, choices)).toList();
        return choices.stream().map(p -> new Option(identifier(p), optionLabel(p, choices, labels), describe(p, live))).toList();
    }

    private static boolean distinct(Candidate a, Candidate b) {
        double shorter = Math.min(a.mappedMeters(), b.mappedMeters());
        double shared = a.lengths().entrySet().stream().mapToDouble(entry ->
            Math.min(entry.getValue(), b.lengths().getOrDefault(entry.getKey(), 0.0))).sum();
        // Ignore pin offsets and tiny forks. Shared hostel approaches are common on longer campus walks.
        return shorter - shared >= Math.max(18, Math.min(95, shorter * .16));
    }

    private static String identifier(Candidate p) {
        StringBuilder path = new StringBuilder();
        for (Arc arc : p.arcs()) path.append(arc.segment()).append('/').append(arc.to()).append(',');
        return UUID.nameUUIDFromBytes(path.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8)).toString();
    }

    private static String label(Candidate p, List<Candidate> choices) {
        if (p.arcs().isEmpty()) return "Mapped arrival point";
        Map<String, Double> names = new LinkedHashMap<>();
        for (Arc arc : p.arcs()) {
            Way way = arc.way();
            double weight = arc.meters();
            boolean shared = choices.stream().anyMatch(other -> other != p && other.lengths().containsKey(arc.segment()));
            if (shared) weight *= .12;
            if (way.name().startsWith("Campus ")) weight *= .15;
            if (way.highway().equals("corridor")) weight *= 2;
            names.merge(way.name(), weight, Double::sum);
        }
        String name = names.entrySet().stream().max(Map.Entry.comparingByValue()).orElseThrow().getKey();
        if (name.startsWith("Campus ")) {
            // A named crossing gives clearer directions than a generic road on the approach.
            return p.arcs().stream().map(Arc::way).filter(way -> way.sourceNote() != null)
                .map(Way::name).findFirst().orElse(name);
        }
        return name;
    }

    private String optionLabel(Candidate path, List<Candidate> choices, List<String> labels) {
        String base = labels.get(choices.indexOf(path));
        if (choices.size() < 2 || (!base.startsWith("Campus ") && Collections.frequency(labels, base) == 1)) return base;
        // Name generic roads and same-named alternatives using a landmark beside their diverging stretch.
        List<Arc> longest = List.of(), run = new ArrayList<>();
        double length = 0, longestLength = 0;
        for (Arc arc : path.arcs()) {
            boolean shared = choices.stream().anyMatch(other -> other != path && other.lengths().containsKey(arc.segment()));
            if (shared) { run = new ArrayList<>(); length = 0; continue; }
            run.add(arc);
            length += arc.meters();
            if (length > longestLength) { longest = run; longestLength = length; }
        }
        double remaining = longestLength / 2;
        for (Arc arc : longest) {
            if (remaining > arc.meters()) { remaining -= arc.meters(); continue; }
            Point a = coordinate(arc.from(), path.start(), path.end()), b = coordinate(arc.to(), path.start(), path.end());
            double t = arc.meters() == 0 ? 0 : remaining / arc.meters();
            Point middle = new Point(a.lat() + (b.lat() - a.lat()) * t, a.lon() + (b.lon() - a.lon()) * t);
            Place nearest = null;
            double radius = 80;
            for (Place place : landmarkPlaces) {
                double meters = distance(middle, new Point(place.latitude(), place.longitude()));
                if (meters < radius) { radius = meters; nearest = place; }
            }
            if (nearest != null) return base + " near " + nearest.name();
            break;
        }
        return base;
    }

    private static double routeScore(RoutingMode mode, boolean urgent, double meters, double minutes, double congestionPenalty) {
        return switch (mode) {
            case SHORTEST -> meters;
            case FASTEST -> minutes;
            case CONTEXT_AWARE -> (urgent ? .2 : .55) * meters / 100
                + (urgent ? .8 : .45) * minutes / 2 + congestionPenalty;
        };
    }

    private Point coordinate(long node, Snap source, Snap target) {
        if (node == -1) return source.point();
        if (node == -2) return target.point();
        return points.get(node);
    }

    private WalkingPaths graph(Snap source, Snap target, RoutingMode mode, boolean urgent, Map<Long,WalkwayCondition> saved,
                               Map<Long,CongestionLevel> live) {
        var graph = new WalkingPaths();
        for (Segment s : segments) {
            WalkwayCondition condition = saved.get(s.way().id());
            if (condition != null && condition.isBlocked()) continue;
            var level = effectiveLevel(condition, live.get(s.way().id()));
            List<Cut> cuts = new ArrayList<>(List.of(new Cut(s.a(), 0), new Cut(s.b(), 1)));
            if (source.node() == -1 && s.key().equals(source.segment().key())) cuts.add(new Cut(-1, source.fraction()));
            if (target.node() == -2 && s.key().equals(target.segment().key())) cuts.add(new Cut(-2, target.fraction()));
            cuts.sort(Comparator.comparingDouble(Cut::fraction));
            for (int i = 1; i < cuts.size(); i++) {
                long a = cuts.get(i - 1).id(), b = cuts.get(i).id();
                double meters = distance(coordinate(a, source, target), coordinate(b, source, target));
                double base = meters / usualMetersPerMinute(s.way());
                double minutes = base * level.timeMultiplier();
                double score = routeScore(mode, urgent, meters, minutes, level.penalty() * base / 2);
                String direction = s.way().footDirection();
                if (!direction.equals("-1")) graph.add(new Arc(a, b, s.key(), meters, minutes, score, s.way()));
                if (!Set.of("yes", "1", "true").contains(direction)) graph.add(new Arc(b, a, s.key(), meters, minutes, score, s.way()));
            }
        }
        return graph;
    }

    private Result describe(Candidate path, Map<Long, CongestionLevel> live) {
        Snap source = path.start(), target = path.end();
        List<Point> geometry = new ArrayList<>(List.of(source.point()));
        for (Arc arc : path.arcs()) geometry.add(coordinate(arc.to(), source, target));
        List<String> warnings = new ArrayList<>();
        if (source.offset() > 8) warnings.add("Start is " + Math.round(source.offset()) + " m from the mapped path. Follow signs to join it.");
        if (target.offset() > 8) warnings.add("The destination pin is " + Math.round(target.offset()) + " m from the mapped arrival point. Follow signs for the final approach.");
        var campusWays = path.arcs().stream().map(Arc::way).filter(Way::supplemental).distinct().toList();
        for (Way way : campusWays) {
            if (way.sourceNote() != null) warnings.add(way.sourceNote());
        }
        if (campusWays.stream().anyMatch(way -> way.indoors() && way.sourceUrl() != null)) warnings.add("The B-Dome passages are drawn approximately. Follow building signs through the academic block.");
        if (path.arcs().stream().anyMatch(arc -> live.containsKey(arc.way().id())))
            warnings.add("Walking time includes recent GPS pace estimates and reported path conditions.");
        else warnings.add("Walking time uses reported conditions and typical walking pace.");
        return new Result(geometry.stream().map(Point::coordinates).toList(), instructions(geometry, path.arcs()),
            path.arcs().stream().map(a -> a.way().id()).distinct().toList(), round(path.meters()), round(path.minutes()),
            round(path.score()), round(path.mappedMeters()), round(source.offset()), round(target.offset()), warnings,
            campusWays.isEmpty() ? "OSM_WALKING_NETWORK" : "OSM_AND_CAMPUS_WALKING_NETWORK");
    }

    private List<RouteStep> instructions(List<Point> geometry,List<Arc> arcs){
        List<RouteStep> result=new ArrayList<>();
        if(arcs.isEmpty())return List.of(new RouteStep("ARRIVE","You are at the mapped arrival point",0,0,geometry.get(0).coordinates(),null));
        double offset=0,lastTurn=-100;
        for(int i=0;i<arcs.size();i++){
            double angle=i==0?0:((bearing(geometry.get(i),geometry.get(i+1))-bearing(geometry.get(i-1),geometry.get(i))+540)%360)-180;
            Way way = arcs.get(i).way();
            boolean turn=i>0&&!way.supplemental()&&Math.abs(angle)>35&&offset-lastTurn>8;
            boolean change=i>0&&!way.name().equals(arcs.get(i-1).way().name());
            if(i==0||turn||change){
                boolean adjacentToPassage = way.supplemental() || (i > 0 && arcs.get(i - 1).way().supplemental());
                String maneuver=adjacentToPassage?"CONTINUE":i==0?"DEPART":Math.abs(angle)>150?"UTURN":angle>35?"RIGHT":angle< -35?"LEFT":"CONTINUE";
                String action=switch(maneuver){case "DEPART"->"Head "+cardinal(bearing(geometry.get(i),geometry.get(i+1)))+" on ";case "RIGHT"->"Turn right onto ";case "LEFT"->"Turn left onto ";case "UTURN"->"Turn back onto ";default->"Continue on ";};
                String instruction = way.supplemental() ? "Follow the " + way.name() : action + way.name();
                result.add(new RouteStep(maneuver,instruction,round(offset),0,geometry.get(i).coordinates(),way.id()));lastTurn=offset;
            }
            offset+=arcs.get(i).meters();
        }
        result.add(new RouteStep("ARRIVE","Reach the mapped arrival point; follow signs to the entrance",round(offset),0,geometry.get(geometry.size()-1).coordinates(),null));
        for(int i=0;i<result.size()-1;i++){
            var s=result.get(i);result.set(i,new RouteStep(s.maneuver(),s.instruction(),s.distanceFromStartMeters(),round(result.get(i+1).distanceFromStartMeters()-s.distanceFromStartMeters()),s.coordinate(),s.wayId()));
        }
        return List.copyOf(result);
    }
    private static double bearing(Point a,Point b){return (Math.toDegrees(Math.atan2((b.lon()-a.lon())*Math.cos(Math.toRadians(a.lat())),b.lat()-a.lat()))+360)%360;}
    private static String cardinal(double bearing){return new String[]{"north","northeast","east","southeast","south","southwest","west","northwest"}[(int)Math.round(bearing/45)%8];}
    private static double round(double n){return Math.round(n*10)/10.0;}
}
