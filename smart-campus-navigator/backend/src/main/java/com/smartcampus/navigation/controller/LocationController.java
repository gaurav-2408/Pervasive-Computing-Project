package com.smartcampus.navigation.controller;
import java.util.*;
import org.springframework.web.bind.annotation.*;
import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.service.CampusService;
@RestController @RequestMapping("/api/locations")
public class LocationController {
    private final CampusService campus;
    public LocationController(CampusService campus) { this.campus = campus; }
    @GetMapping public List<LocationResponse> all() { return campus.locations(); }
    @GetMapping("/{id}") public LocationResponse one(@PathVariable Long id) { return campus.location(id); }
}

