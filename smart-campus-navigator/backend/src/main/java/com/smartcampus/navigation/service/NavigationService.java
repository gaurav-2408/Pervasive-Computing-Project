package com.smartcampus.navigation.service;
import java.time.*;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.algorithm.DijkstraRouter;

@Service @Transactional(readOnly = true)
public class NavigationService {
    private final CampusService campus;
    private final ScheduleService schedules;
    private final DijkstraRouter router;
    private final Clock clock;
    public NavigationService(CampusService campus, ScheduleService schedules, DijkstraRouter router, Clock clock) {
        this.campus = campus; this.schedules = schedules; this.router = router; this.clock = clock;
    }
    public ZonedDateTime now(OffsetDateTime at) {
        return at == null ? ZonedDateTime.now(clock) : at.atZoneSameInstant(clock.getZone());
    }
    public RouteResponse route(RouteRequest request) {
        boolean urgent = request.studentId() != null && schedules.next(request.studentId(), now(request.at()))
            .filter(n -> n.schedule().destinationLocationId().equals(request.destinationId()))
            .filter(n -> n.minutesUntilStart() <= 30).isPresent();
        return calculate(request.sourceId(), request.destinationId(), request.routingMode(), urgent);
    }
    public RouteResponse calculate(Long sourceId, Long destinationId, RoutingMode mode, boolean urgent) {
        campus.location(sourceId); campus.location(destinationId);
        List<EdgeResponse> allEdges = campus.edges();
        DijkstraRouter.Path path = router.route(sourceId, destinationId, allEdges, mode, urgent);
        Map<Long, LocationResponse> locations = campus.locations().stream()
            .collect(Collectors.toMap(LocationResponse::id, Function.identity()));
        List<LocationResponse> stops = path.locationIds().stream().map(locations::get).toList();
        double distance = path.edges().stream().mapToDouble(EdgeResponse::distanceMeters).sum();
        double time = path.edges().stream().mapToDouble(router::adjustedMinutes).sum();
        String reason = switch (mode) {
            case SHORTEST -> "The shortest open path by total walking distance.";
            case FASTEST -> "The quickest open path using congestion-adjusted walking times.";
            case CONTEXT_AWARE -> urgent
                ? "Your next class starts within 30 minutes. Travel time has a higher weight, with penalties for congestion."
                : "Balances walking distance and travel time, with extra penalties for congested paths.";
        };
        long blocked = allEdges.stream().filter(EdgeResponse::blocked).count();
        if (blocked > 0) reason += " " + blocked + " blocked campus path(s) excluded.";
        if (sourceId.equals(destinationId)) reason = "You are already at your destination.";
        return new RouteResponse(stops, path.edges(), round(distance), round(time), reason,
            stops.stream().map(l -> List.of(l.latitude(), l.longitude())).toList(), mode, round(path.score()), urgent);
    }
    private double round(double value) { return Math.round(value * 10.0) / 10.0; }
}

