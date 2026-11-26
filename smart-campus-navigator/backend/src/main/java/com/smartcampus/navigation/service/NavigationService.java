package com.smartcampus.navigation.service;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.entity.LocationType;
import com.smartcampus.navigation.exception.ApiException;

@Service @Transactional(readOnly=true, noRollbackFor=ApiException.class)
public class NavigationService {
    private final CampusService campus;
    private final ScheduleService schedules;
    private final WalkingNetwork network;
    private final Clock clock;
    public NavigationService(CampusService campus,ScheduleService schedules,WalkingNetwork network,Clock clock){
        this.campus=campus;this.schedules=schedules;this.network=network;this.clock=clock;
    }
    public ZonedDateTime now(OffsetDateTime at){return at==null?ZonedDateTime.now(clock):at.atZoneSameInstant(clock.getZone());}
    private boolean urgent(Long studentId,Long destinationId,OffsetDateTime at){
        return studentId!=null&&schedules.next(studentId,now(at)).filter(n->Objects.equals(n.schedule().destinationLocationId(), destinationId))
            .filter(n->n.minutesUntilStart()<=30).isPresent();
    }
    public RouteResponse route(RouteRequest request) {
        return calculate(request.sourceId(), request.destinationId(), request.routingMode(),
            urgent(request.studentId(), request.destinationId(), request.at()));
    }
    public List<RouteOption> options(RouteRequest request) {
        return options(confirmed(request.sourceId()), confirmed(request.destinationId()), request.routingMode(),
            urgent(request.studentId(), request.destinationId(), request.at()), false);
    }
    public List<RouteOption> optionsFromPosition(GpsRouteRequest request) {
        return options(gpsStart(request.position()), confirmed(request.destinationId()), request.routingMode(),
            urgent(request.studentId(), request.destinationId(), request.at()), true);
    }
    public RouteResponse routeFromPosition(GpsRouteRequest request) {
        return calculate(request.position(), request.destinationId(), request.routingMode(),
            urgent(request.studentId(), request.destinationId(), request.at()));
    }
    public RouteResponse live(LiveRouteRequest request) {
        var position = new GpsPosition(request.latitude(), request.longitude(), request.accuracyMeters());
        return calculate(position, request.destinationId(), request.routingMode(),
            urgent(request.studentId(), request.destinationId(), null));
    }
    public RouteResponse calculate(GpsPosition position, Long destinationId, RoutingMode mode, boolean urgent) {
        return calculate(gpsStart(position), confirmed(destinationId), mode, urgent, true);
    }
    private LocationResponse gpsStart(GpsPosition position) {
        return new LocationResponse(0L, "Your GPS position", position.latitude(), position.longitude(),
            LocationType.LANDMARK, "Current device location", true, "Device GPS");
    }
    private LocationResponse confirmed(Long id){
        var l=campus.location(id);
        if(!l.mapped())throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY,l.name()+" still has an unverified demo pin. Choose a confirmed map location; navigation is unavailable until its position is verified.");
        return l;
    }
    public RouteResponse calculate(Long sourceId,Long destinationId,RoutingMode mode,boolean urgent){
        return calculate(confirmed(sourceId),confirmed(destinationId),mode,urgent,false);
    }
    private RouteResponse calculate(LocationResponse start,LocationResponse end,RoutingMode mode,boolean urgent,boolean gps){
        var arrival = sharedArrival(start, end, mode, urgent, gps);
        if (arrival != null) return arrival;
        return response(start, end, mode, urgent, network.route(start, end, mode, urgent, gps), null);
    }
    private List<RouteOption> options(LocationResponse start, LocationResponse end, RoutingMode mode, boolean urgent, boolean gps) {
        var arrival = sharedArrival(start, end, mode, urgent, gps);
        if (arrival != null) return List.of(new RouteOption("arrival", "Shared arrival point", arrival));
        var options = network.options(start, end, mode, urgent, gps);
        List<RouteOption> result = new ArrayList<>();
        for (var option : options) {
            String alternative = result.isEmpty() ? null : option.label();
            result.add(new RouteOption(option.id(), option.label(), response(start, end, mode, urgent, option.path(), alternative)));
        }
        return List.copyOf(result);
    }
    private RouteResponse sharedArrival(LocationResponse start, LocationResponse end, RoutingMode mode, boolean urgent, boolean gps) {
        if(!gps&&start.id().equals(end.id()))return new RouteResponse(List.of(start),List.of(),0,0,"Start and destination are the same place.",
            List.of(List.of(start.latitude(),start.longitude())),mode,0,urgent,
            List.of(new RouteStep("ARRIVE","Start and destination are the same place",0,0,List.of(start.latitude(),start.longitude()),null)),
            List.of(),0,0,0,List.of(),"OSM_WALKING_NETWORK",network.updatedAt());
        if (!gps && start.latitude() == end.latitude() && start.longitude() == end.longitude()) {
            var coordinate = List.of(end.latitude(), end.longitude());
            String instruction = network.arrivalInstruction(end.id()).orElse("Follow signs to " + end.name() + ".");
            return new RouteResponse(List.of(start, end), List.of(), 0, 0, "Both places share the same mapped walking approach.",
                List.of(coordinate), mode, 0, urgent, List.of(new RouteStep("ARRIVE", instruction, 0, 0, coordinate, null)),
                List.of(), 0, 0, 0, List.of(), "OSM_WALKING_NETWORK", network.updatedAt());
        }
        return null;
    }
    private RouteResponse response(LocationResponse start, LocationResponse end, RoutingMode mode, boolean urgent,
            WalkingNetwork.Result path, String alternative) {
        String reason=switch(mode){case SHORTEST->"Shortest connected walking route on mapped campus paths and roads.";
            case FASTEST->"Fastest mapped walking route using reported conditions and a slower pace on steps.";
            case CONTEXT_AWARE->urgent?"Your class starts within 30 minutes. Mapped routing prioritizes walking time and avoids reported closures.":"Balances walking distance and time on mapped paths, with penalties for reported congestion.";};
        if (alternative != null) reason = "This alternative uses " + alternative + " and follows open mapped paths.";
        List<RouteStep> steps = network.arrivalInstruction(end.id()).map(instruction -> {
            var updated = new ArrayList<>(path.steps());
            int arrivalIndex = updated.size() - 1;
            var arrival = updated.get(arrivalIndex);
            updated.set(arrivalIndex, new RouteStep(arrival.maneuver(), instruction, arrival.distanceFromStartMeters(),
                arrival.distanceMeters(), arrival.coordinate(), arrival.wayId()));
            return List.copyOf(updated);
        }).orElse(path.steps());
        return new RouteResponse(List.of(start,end),List.of(),path.distance(),path.minutes(),reason,path.coordinates(),mode,path.score(),urgent,
            steps,path.wayIds(),path.mappedDistance(),path.startGap(),path.endGap(),path.warnings(),path.geometrySource(),network.updatedAt());
    }
}
