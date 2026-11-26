package com.smartcampus.navigation;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.entity.CongestionLevel;
import com.smartcampus.navigation.service.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.junit.jupiter.api.Assertions.*;
import java.util.*;

@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class WalkingNavigationTest {
    @Autowired WalkingNetwork network;
    @Autowired NavigationService navigation;
    @Autowired CampusService campus;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    private WalkingNetwork.Point point(List<Double> p){return new WalkingNetwork.Point(p.get(0),p.get(1));}
    private boolean onSegment(List<Double> p,List<List<Double>> s){
        double a=WalkingNetwork.distance(point(s.get(0)),point(p)),b=WalkingNetwork.distance(point(p),point(s.get(1))),c=WalkingNetwork.distance(point(s.get(0)),point(s.get(1)));
        return Math.abs(a+b-c)<.08;
    }
    @Test void everyOutputSegmentBelongsToTheActualImportedGeometry(){
        var result=navigation.calculate(1L,5L,RoutingMode.CONTEXT_AWARE,false);
        var ways=network.walkways();
        for(int i=1;i<result.coordinates().size();i++){
            var a=result.coordinates().get(i-1);var b=result.coordinates().get(i);
            assertTrue(ways.stream().flatMap(w->w.coordinates().stream()).anyMatch(s->onSegment(a,s)&&onSegment(b,s)),"No fabricated segment is allowed");
        }
        double measured=0;
        for(int i=1;i<result.coordinates().size();i++)measured+=WalkingNetwork.distance(point(result.coordinates().get(i-1)),point(result.coordinates().get(i)));
        assertEquals(measured,result.mappedDistanceMeters(),.11);
        assertEquals(result.mappedDistanceMeters()+result.startAccessDistanceMeters()+result.destinationAccessDistanceMeters(),result.totalDistanceMeters(),.2);
        assertEquals("ARRIVE",result.steps().get(result.steps().size()-1).maneuver());
    }
    @Test void gpsSourceIsProjectedOntoSegmentInsteadOfUsingSelectedLandmark() throws Exception {
        var planned=navigation.calculate(1L,5L,RoutingMode.SHORTEST,false);
        var coordinate=planned.coordinates().get(planned.coordinates().size()/2);
        var result=navigation.live(new LiveRouteRequest(coordinate.get(0),coordinate.get(1),5.0,5L,RoutingMode.SHORTEST,1L));
        assertEquals(0,result.route().get(0).id());
        assertEquals(0,result.startAccessDistanceMeters(),.2);
        assertTrue(result.totalDistanceMeters()<planned.totalDistanceMeters());
        mvc.perform(post("/api/routes/live").contentType("application/json").content(json.writeValueAsString(new LiveRouteRequest(coordinate.get(0),coordinate.get(1),5.0,5L,RoutingMode.SHORTEST,1L))))
            .andExpect(status().isOk()).andExpect(jsonPath("$.route[0].name").value("Your GPS position"));
    }
    @Test void detectedStartSupportsRoutePlanningAndTimetableRecommendations() throws Exception {
        var gate = campus.location(13L);
        var position = json.valueToTree(new GpsPosition(gate.latitude(), gate.longitude(), 5.0));
        var request = json.createObjectNode().put("destinationId", 5).put("studentId", 1)
            .put("at", "2026-09-07T13:42:00+05:30");
        request.set("position", position);

        mvc.perform(post("/api/routes/from-position").contentType("application/json").content(request.toString()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.route[0].id").value(0))
            .andExpect(jsonPath("$.route[0].latitude").value(gate.latitude()))
            .andExpect(jsonPath("$.route[0].longitude").value(gate.longitude()))
            .andExpect(jsonPath("$.urgent").value(true));
        mvc.perform(post("/api/context/recommendation/1").param("at", "2026-09-07T13:42:00+05:30")
                .contentType("application/json").content(position.toString()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.route.route[0].id").value(0))
            .andExpect(jsonPath("$.nextClass.schedule.destinationLocationId").value(5))
            .andExpect(jsonPath("$.recommendedLeaveTime").exists());
        request.remove("position");
        mvc.perform(post("/api/routes/from-position").contentType("application/json").content(request.toString()))
            .andExpect(status().isBadRequest());
        request.set("position", json.valueToTree(new GpsPosition(gate.latitude(), gate.longitude(), 80.0)));
        mvc.perform(post("/api/routes/from-position").contentType("application/json").content(request.toString()))
            .andExpect(status().isBadRequest());
        request.set("position", json.valueToTree(new GpsPosition(28.61, 77.2, 5.0)));
        mvc.perform(post("/api/routes/from-position").contentType("application/json").content(request.toString()))
            .andExpect(status().isUnprocessableEntity());
    }
    @Test void interiorOfSameSegmentRoutesDirectlyAlongThatSegment(){
        var segment=network.walkways().stream().flatMap(w->w.coordinates().stream()).filter(s->WalkingNetwork.distance(point(s.get(0)),point(s.get(1)))>30).findFirst().orElseThrow();
        var a=point(segment.get(0));var b=point(segment.get(1));
        var start=new WalkingNetwork.Point(a.lat()*.75+b.lat()*.25,a.lon()*.75+b.lon()*.25);
        var end=new WalkingNetwork.Point(a.lat()*.25+b.lat()*.75,a.lon()*.25+b.lon()*.75);
        var result=network.route(start,end,RoutingMode.SHORTEST,false,true);
        assertEquals(WalkingNetwork.distance(start,end),result.mappedDistance(),.2);
        assertEquals(2,result.coordinates().size());
    }
    @Test void allConfirmedPlacesCanBeReachedOnTheConnectedNetwork(){
        for(var location:campus.locations())if(location.mapped()){
            var route=navigation.calculate(1L,location.id(),RoutingMode.SHORTEST,false);
            assertNotNull(route);assertTrue(route.destinationAccessDistanceMeters()<=120);
        }
    }
    @Test void libraryUsesTheCoveredWalkwayToDSpineWhenItIsOpen() {
        long library = 1L, dSpine = 32L, coveredWalkway = 362800552L, spineWalkway = 1257351317L;
        for (RoutingMode mode : RoutingMode.values()) {
            var trip = navigation.calculate(library, dSpine, mode, false);
            assertEquals(List.of(coveredWalkway, spineWalkway), trip.wayIds());
            assertTrue(trip.totalDistanceMeters() < 170);
            assertTrue(trip.startAccessDistanceMeters() > 8);

            var reverse = navigation.calculate(dSpine, library, mode, false);
            assertEquals(List.of(spineWalkway, coveredWalkway), reverse.wayIds());
            assertEquals(trip.totalDistanceMeters(), reverse.totalDistanceMeters(), .1);
        }

        var southbound = navigation.calculate(library, 34L, RoutingMode.SHORTEST, false);
        assertEquals(362800541L, southbound.wayIds().get(0));

        network.update(coveredWalkway, new EdgeContextRequest(true, CongestionLevel.LOW));
        var detour = navigation.calculate(library, dSpine, RoutingMode.SHORTEST, false);
        assertFalse(detour.wayIds().contains(coveredWalkway));
        assertTrue(detour.totalDistanceMeters() > 300);
    }
    @Test void libraryToLt3UsesTheBDomePassageWhenItIsOpen() {
        long library = 1L, lt3 = 5L, passage = -1001L;
        var listed = network.walkways().stream().filter(w -> w.id() == passage).findFirst().orElseThrow();
        assertEquals("B-Dome academic passage", listed.name());
        assertNotNull(listed.sourceUrl());
        for (RoutingMode mode : RoutingMode.values()) {
            var route = navigation.calculate(library, lt3, mode, false);
            assertTrue(route.wayIds().contains(passage));
            assertTrue(route.totalDistanceMeters() < 350, "Use the passage instead of the road loop");
            assertEquals("OSM_AND_CAMPUS_WALKING_NETWORK", route.geometrySource());
            assertTrue(route.warnings().stream().anyMatch(warning -> warning.contains("drawn approximately")));
            assertEquals(1, route.steps().stream().filter(step -> Objects.equals(step.wayId(), passage)).count());
            assertTrue(navigation.calculate(lt3, library, mode, false).wayIds().contains(passage));
            assertTrue(navigation.calculate(2L, lt3, mode, false).wayIds().contains(passage));
        }
        network.update(passage, new EdgeContextRequest(true, CongestionLevel.LOW));
        var detour = navigation.calculate(library, lt3, RoutingMode.CONTEXT_AWARE, false);
        assertFalse(detour.wayIds().contains(passage));
        assertTrue(detour.totalDistanceMeters() > 600);
    }

    @Test void hostelToDSpineUsesTheReportedFlagLawnsCrossingInBothDirections() {
        long hostel = 44L, spine = 32L, crossing = -1003L;
        for (RoutingMode mode : RoutingMode.values()) {
            for (long source : List.of(hostel, spine)) {
                long destination = source == hostel ? spine : hostel;
                var options = navigation.options(new RouteRequest(source, destination, mode, null, null));
                var best = options.get(0);
                assertEquals("Flag Lawns footpath", best.label());
                assertEquals(767.1, best.route().totalDistanceMeters(), .5);
                assertTrue(best.route().wayIds().containsAll(List.of(362800528L, crossing, 362800552L)));
                assertTrue(best.route().steps().stream().anyMatch(step -> Objects.equals(step.wayId(), crossing)));
                assertTrue(best.route().warnings().stream().anyMatch(w -> w.contains("Student-reported")));
                assertTrue(best.route().warnings().stream().noneMatch(w -> w.contains("B-Dome")));
                assertTrue(options.stream().anyMatch(o -> !o.route().wayIds().contains(crossing)));
            }
        }
    }

    @Test void closingTheFlagLawnsFootpathRestoresTheDetourForAllOptions() {
        long crossing = -1003L;
        network.update(crossing, new EdgeContextRequest(true, CongestionLevel.LOW));
        for (RoutingMode mode : RoutingMode.values()) {
            var choices = navigation.options(new RouteRequest(44L, 32L, mode, null, null));
            assertTrue(choices.stream().noneMatch(o -> o.route().wayIds().contains(crossing)));
            assertTrue(choices.get(0).route().totalDistanceMeters() >= 859);
        }
        network.update(crossing, new EdgeContextRequest(false, CongestionLevel.LOW));
        assertTrue(navigation.calculate(44L, 32L, RoutingMode.SHORTEST, false).wayIds().contains(crossing));
    }

    @Test void liveGpsCanStartOnTheReportedOutdoorFootpath() {
        long crossing = -1003L;
        var way = network.walkways().stream().filter(w -> w.id() == crossing).findFirst().orElseThrow();
        assertEquals("footway", way.highway());
        assertTrue(way.sourceNote().contains("approximate"));
        var segment = way.coordinates().get(0);
        var a = point(segment.get(0));
        var b = point(segment.get(1));
        var trip = navigation.live(new LiveRouteRequest((a.lat() + b.lat()) / 2, (a.lon() + b.lon()) / 2,
            4.0, 32L, RoutingMode.SHORTEST, null));
        assertEquals(0L, trip.route().get(0).id());
        assertEquals(0.0, trip.startAccessDistanceMeters(), .2);
        assertEquals(crossing, trip.wayIds().get(0));
        assertEquals(List.of(crossing, 362800552L, 1257351317L), trip.wayIds());
    }

    @Test void dSidePlacesAreSelectableAndConnectToTheRestOfCampus() throws Exception {
        var expected=Set.of("D-Mess","DH-1","DH-2","DH-3","DH-4","DH-5","DH-6",
            "DLT-5","DLT-6","DLT-7","DLT-8","DLT-9","DLT-10","D-Spine Entry");
        var found=new HashSet<String>();
        for(var location:campus.locations())if(expected.contains(location.name())){
            found.add(location.name());assertTrue(location.mapped());
            assertTrue(location.mapSource().startsWith("OpenStreetMap"));
            var to=navigation.calculate(1L,location.id(),RoutingMode.CONTEXT_AWARE,false);
            var from=navigation.calculate(location.id(),1L,RoutingMode.SHORTEST,false);
            assertTrue(to.mappedDistanceMeters()>0);assertTrue(from.mappedDistanceMeters()>0);
        }
        assertEquals(expected,found);
        mvc.perform(post("/api/routes").contentType("application/json").content("{\"sourceId\":19,\"destinationId\":26}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.route[0].name").value("D-Mess"))
            .andExpect(jsonPath("$.route[1].name").value("DLT-5"));
    }
    @Test void ahAndChHostelsHaveMappedApproachesInBothDirections() {
        var expected = Set.of(
            "AH-1", "AH-2", "AH-3", "AH-4", "AH-5", "AH-6", "AH-7", "AH-8", "AH-9",
            "CH-1", "CH-2", "CH-3", "CH-4", "CH-5", "CH-6", "CH-7");
        var found = new HashSet<String>();
        for (var hostel : campus.locations()) {
            if (!expected.contains(hostel.name())) continue;
            found.add(hostel.name());
            assertTrue(hostel.mapped(), hostel.name());
            var to = navigation.calculate(5L, hostel.id(), RoutingMode.CONTEXT_AWARE, false);
            var from = navigation.calculate(hostel.id(), 5L, RoutingMode.CONTEXT_AWARE, false);
            assertTrue(to.mappedDistanceMeters() > 0, hostel.name());
            assertTrue(from.mappedDistanceMeters() > 0, hostel.name());
            assertTrue(to.destinationAccessDistanceMeters() < 45, hostel.name());
        }
        assertEquals(expected, found);
        var ch5 = campus.location(37L);
        var ch6 = campus.location(38L);
        assertNotEquals(ch5.latitude(), ch6.latitude());
        assertTrue(ch6.mapSource().contains("BITS Goa campus plan"));
    }

    @Test void mainGateAndPlacementCellRouteThroughVerifiedOutdoorApproaches() throws Exception {
        var gate = campus.location(13L);
        var placement = campus.location(49L);
        assertEquals("Main Gate", gate.name());
        assertEquals("Placement Cell", placement.name());
        assertTrue(gate.mapped());
        assertTrue(placement.mapped());
        assertTrue(gate.mapSource().contains("way/1479724986"));
        assertTrue(placement.mapSource().contains("BITS Goa virtual tour"));
        for (var mode : RoutingMode.values()) {
            var route = navigation.calculate(gate.id(), placement.id(), mode, false);
            assertTrue(route.mappedDistanceMeters() > 0);
            assertTrue(route.startAccessDistanceMeters() < 10);
            assertTrue(route.steps().get(route.steps().size() - 1).instruction().contains("Placement Unit lobby"));
            assertTrue(navigation.calculate(placement.id(), gate.id(), mode, false).mappedDistanceMeters() > 0);
        }
        var shared = navigation.calculate(2L, placement.id(), RoutingMode.SHORTEST, false);
        assertEquals(0, shared.totalDistanceMeters());
        assertTrue(shared.steps().get(0).instruction().contains("B-Dome"));

        mvc.perform(post("/api/routes/live").contentType("application/json")
                .content(json.writeValueAsString(new LiveRouteRequest(gate.latitude(), gate.longitude(), 5.0,
                    placement.id(), RoutingMode.CONTEXT_AWARE, null))))
            .andExpect(status().isOk()).andExpect(jsonPath("$.route[1].name").value("Placement Cell"));
    }

    @Test void unverifiedPinsAndOutsideCampusAndPoorGpsAreRejected() throws Exception {
        mvc.perform(post("/api/routes").contentType("application/json").content("{\"sourceId\":1,\"destinationId\":7}"))
            .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("unverified")));
        mvc.perform(post("/api/routes/live").contentType("application/json").content("{\"latitude\":28.61,\"longitude\":77.2,\"accuracyMeters\":5,\"destinationId\":5}"))
            .andExpect(status().isUnprocessableEntity());
        mvc.perform(post("/api/routes/live").contentType("application/json").content("{\"latitude\":15.392,\"longitude\":73.88,\"accuracyMeters\":500,\"destinationId\":5}"))
            .andExpect(status().isBadRequest());
        mvc.perform(post("/api/routes/live").contentType("application/json").content("{\"latitude\":95,\"longitude\":73.88,\"accuracyMeters\":5,\"destinationId\":5}"))
            .andExpect(status().isBadRequest());
    }
    @Test void congestionAffectsTravelAndNoLegacyClosureIsMistakenForRealMapCondition(){
        var original=navigation.calculate(1L,5L,RoutingMode.SHORTEST,false);
        original.wayIds().forEach(id->network.update(id,new EdgeContextRequest(false,CongestionLevel.HIGH)));
        var changed=navigation.calculate(1L,5L,RoutingMode.SHORTEST,false);
        assertTrue(changed.estimatedTimeMinutes()>original.estimatedTimeMinutes());
        assertEquals(original.mappedDistanceMeters(),changed.mappedDistanceMeters());
    }
    @Test void optionsOfferDistinctLoopFreeWalksWithThePreferredRouteFirst() throws Exception {
        for (RoutingMode mode : RoutingMode.values()) {
            for (boolean reverse : List.of(false, true)) {
                long start = reverse ? 5 : 1, end = reverse ? 1 : 5;
                var request = new RouteRequest(start, end, mode, null, null);
                var choices = navigation.options(request);
                assertEquals(3, choices.size());
                assertEquals(navigation.route(request).coordinates(), choices.get(0).route().coordinates());
                assertEquals(choices.size(), choices.stream().map(RouteOption::id).distinct().count());
                assertEquals(choices.size(), choices.stream().map(RouteOption::label).distinct().count());
                assertTrue(choices.stream().anyMatch(o -> o.route().wayIds().contains(-1002L)));
                assertTrue(choices.stream().anyMatch(o -> !o.route().wayIds().contains(-1001L)));
                double last = -1;
                for (var option : choices) {
                    var r = option.route();
                    assertTrue(r.score() >= last); last = r.score();
                    assertEquals(r.coordinates().size(), new HashSet<>(r.coordinates()).size());
                    assertEquals("ARRIVE", r.steps().get(r.steps().size()-1).maneuver());
                }
            }
        }
        mvc.perform(post("/api/routes/options").contentType("application/json").content("{\"sourceId\":1,\"destinationId\":1}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].route.totalDistanceMeters").value(0));
    }

    @Test void passageClosuresAndGpsApplyToEveryOfferedWalk() throws Exception {
        var request = new RouteRequest(1L, 5L, RoutingMode.CONTEXT_AWARE, null, null);
        var before = navigation.options(request);
        var point = before.get(0).route().coordinates().get(0);
        var body = json.createObjectNode().put("destinationId", 5);
        body.set("position", json.valueToTree(new GpsPosition(point.get(0), point.get(1), 5.0)));
        mvc.perform(post("/api/routes/from-position/options").contentType("application/json").content(body.toString()))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].route.route[0].id").value(0))
            .andExpect(jsonPath("$[1].route.coordinates").isArray());
        network.update(-1001L, new EdgeContextRequest(true, CongestionLevel.LOW));
        var after = navigation.options(request);
        assertFalse(after.isEmpty());
        assertTrue(after.stream().noneMatch(o -> o.route().wayIds().contains(-1001L)));
        assertTrue(after.get(0).route().totalDistanceMeters() > 600);
        assertTrue(after.stream().noneMatch(o -> o.id().equals(before.get(0).id())));
        body.set("position", json.valueToTree(new GpsPosition(28.6, 77.2, 5.0)));
        mvc.perform(post("/api/routes/from-position/options").contentType("application/json").content(body.toString()))
            .andExpect(status().isUnprocessableEntity());
        mvc.perform(post("/api/routes/options").contentType("application/json").content("{\"sourceId\":1,\"destinationId\":7}"))
            .andExpect(status().isUnprocessableEntity());
    }

    @Test void westernEntranceAndLectureTheatreSpineReachCampusDestinations() {
        var west = navigation.calculate(13L, 5L, RoutingMode.SHORTEST, false);
        assertTrue(west.wayIds().containsAll(List.of(-1002L, -1001L)));
        var classroom = navigation.calculate(1L, 26L, RoutingMode.SHORTEST, false);
        assertTrue(classroom.wayIds().contains(1257351317L));
        assertTrue(classroom.totalDistanceMeters() < 260);
        assertTrue(classroom.steps().stream().anyMatch(step -> step.instruction().contains("Covered walkway")));
    }


    @Test void unknownWayCannotBeSaved() throws Exception {
        mvc.perform(put("/api/walkways/999/context").contentType("application/json").content("{\"blocked\":true,\"congestionLevel\":\"LOW\"}"))
            .andExpect(status().isNotFound());
    }
}
