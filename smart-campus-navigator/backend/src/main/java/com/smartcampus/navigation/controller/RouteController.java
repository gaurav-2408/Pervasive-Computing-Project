package com.smartcampus.navigation.controller;
import jakarta.validation.Valid;
import java.util.List;
import jakarta.servlet.http.HttpServletRequest;
import com.smartcampus.navigation.service.StudentSession;
import org.springframework.web.bind.annotation.*;
import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.service.NavigationService;
@RestController @RequestMapping("/api/routes")
public class RouteController {
    private final NavigationService navigation;
    public RouteController(NavigationService navigation) { this.navigation = navigation; }
    @PostMapping public RouteResponse route(@Valid @RequestBody RouteRequest input, HttpServletRequest request) {
        StudentSession.checkRead(request, input.studentId());
        return navigation.route(input);
    }
    @PostMapping("/from-position")
    public RouteResponse fromPosition(@Valid @RequestBody GpsRouteRequest input, HttpServletRequest request) {
        StudentSession.checkRead(request, input.studentId());
        return navigation.routeFromPosition(input);
    }
    @PostMapping("/options")
    public List<RouteOption> options(@Valid @RequestBody RouteRequest input, HttpServletRequest request) {
        StudentSession.checkRead(request, input.studentId());
        return navigation.options(input);
    }
    @PostMapping("/from-position/options")
    public List<RouteOption> optionsFromPosition(@Valid @RequestBody GpsRouteRequest input, HttpServletRequest request) {
        StudentSession.checkRead(request, input.studentId());
        return navigation.optionsFromPosition(input);
    }
    @PostMapping("/live") public RouteResponse live(@Valid @RequestBody LiveRouteRequest input, HttpServletRequest request) {
        StudentSession.checkRead(request, input.studentId());
        return navigation.live(input);
    }
}

