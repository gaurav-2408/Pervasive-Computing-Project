package com.smartcampus.navigation.controller;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.service.NavigationService;
@RestController @RequestMapping("/api/routes")
public class RouteController {
    private final NavigationService navigation;
    public RouteController(NavigationService navigation) { this.navigation = navigation; }
    @PostMapping public RouteResponse route(@Valid @RequestBody RouteRequest request) { return navigation.route(request); }
}

