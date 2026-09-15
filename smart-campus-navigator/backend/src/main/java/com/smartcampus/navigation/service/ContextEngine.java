package com.smartcampus.navigation.service;
import java.time.*;
import java.time.format.DateTimeFormatter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.exception.ApiException;

@Service @Transactional(readOnly = true)
public class ContextEngine {
    private final ScheduleService schedules;
    private final NavigationService navigation;
    private final CampusService campus;
    private final int safetyBuffer;
    public ContextEngine(ScheduleService schedules, NavigationService navigation, CampusService campus,
            @Value("${campus.safety-buffer-minutes}") int safetyBuffer) {
        if (safetyBuffer < 0 || safetyBuffer > 60) throw new IllegalArgumentException("Safety buffer must be between 0 and 60 minutes");
        this.schedules = schedules; this.navigation = navigation; this.campus = campus; this.safetyBuffer = safetyBuffer;
    }
    public ContextRecommendationResponse recommendation(Long studentId, Long sourceId, OffsetDateTime at) {
        ZonedDateTime now = navigation.now(at);
        campus.location(sourceId);
        NextDestinationResponse next = schedules.next(studentId, now).orElse(null);
        if (next == null) return new ContextRecommendationResponse(null, null, null, null, safetyBuffer,
            "NO_UPCOMING_CLASS", "Your timetable is clear. Add a class to get a departure recommendation.", now);
        RouteResponse route;
        try {
            route = navigation.calculate(sourceId, next.schedule().destinationLocationId(), RoutingMode.CONTEXT_AWARE,
                next.minutesUntilStart() <= 30);
        } catch (ApiException e) {
            if (e.status() != HttpStatus.UNPROCESSABLE_ENTITY) throw e;
            return new ContextRecommendationResponse(next, null, null, null, safetyBuffer, "NO_ROUTE",
                "Your next class is scheduled, but no open walking route is available from here.", now);
        }
        long travelSeconds = (long) Math.ceil(route.estimatedTimeMinutes() * 60);
        ZonedDateTime leave = next.startsAt().minusSeconds(travelSeconds).minusMinutes(safetyBuffer);
        ZonedDateTime arrival = now.plusSeconds(travelSeconds);
        String status = sourceId.equals(next.schedule().destinationLocationId()) ? "AT_DESTINATION"
            : arrival.isAfter(next.startsAt()) ? "LATE" : !now.isBefore(leave) ? "LEAVE_NOW" : "WAIT";
        String message = switch (status) {
            case "AT_DESTINATION" -> "You are already at the location of your next class.";
            case "LATE" -> "Leave now. Your estimated arrival is after the class starts.";
            case "LEAVE_NOW" -> "Time to head out for your next class.";
            default -> "Leave by " + leave.format(DateTimeFormatter.ofPattern("EEE, h:mm a", java.util.Locale.ENGLISH))
                + " for " + next.schedule().destination().name() + ".";
        };
        return new ContextRecommendationResponse(next, route, leave, arrival, safetyBuffer, status, message, now);
    }
}

