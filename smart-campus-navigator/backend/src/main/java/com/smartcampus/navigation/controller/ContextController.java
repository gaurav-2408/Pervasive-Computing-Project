package com.smartcampus.navigation.controller;
import java.time.OffsetDateTime;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.*;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.service.*;
@RestController @RequestMapping("/api/context")
public class ContextController {
    private final ContextEngine context;
    private final ScheduleService schedules;
    private final NavigationService navigation;
    public ContextController(ContextEngine context, ScheduleService schedules, NavigationService navigation) {
        this.context = context; this.schedules = schedules; this.navigation = navigation;
    }
    @GetMapping("/next-destination/{studentId}")
    public ResponseEntity<NextDestinationResponse> next(@PathVariable Long studentId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime at, HttpServletRequest request) {
        StudentSession.checkRead(request, studentId);
        return schedules.next(studentId, navigation.now(at)).map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }
    @GetMapping("/recommendation/{studentId}")
    public ContextRecommendationResponse recommend(@PathVariable Long studentId, @RequestParam Long currentLocationId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime at, HttpServletRequest request) {
        StudentSession.checkRead(request, studentId);
        return context.recommendation(studentId, currentLocationId, at);
    }

    @PostMapping("/recommendation/{studentId}")
    public ContextRecommendationResponse recommendFromPosition(@PathVariable Long studentId,
            @Valid @RequestBody GpsPosition position,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime at,
            HttpServletRequest request) {
        StudentSession.checkRead(request, studentId);
        return context.recommendation(studentId, position, at);
    }
}

