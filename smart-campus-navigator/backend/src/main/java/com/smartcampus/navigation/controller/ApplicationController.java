package com.smartcampus.navigation.controller;
import java.time.*;
import jakarta.servlet.http.HttpServletRequest;
import com.smartcampus.navigation.service.StudentSession;
import org.springframework.core.env.Environment;
import org.springframework.web.bind.annotation.*;
import com.smartcampus.navigation.service.CampusService;
@RestController @RequestMapping("/api")
public class ApplicationController {
    private final CampusService campus;
    private final Clock clock;
    private final Environment environment;
    public ApplicationController(CampusService campus, Clock clock, Environment environment) {
        this.campus = campus; this.clock = clock; this.environment = environment;
    }
    public record StudentResponse(Long id, String name, String program) {}
    public record AppInfo(String status, String database, String timezone, ZonedDateTime currentTime) {}
    @GetMapping("/students/{id}") public StudentResponse student(@PathVariable Long id, HttpServletRequest request) {
        StudentSession.checkRead(request, id);
        var s = campus.student(id); return new StudentResponse(s.getId(), s.getName(), s.getProgram());
    }
    @GetMapping("/health") public AppInfo health() {
        campus.locations(); // Include database availability in this local application's readiness check.
        boolean demo = java.util.Arrays.asList(environment.getActiveProfiles()).contains("demo");
        return new AppInfo("UP", demo ? "Embedded demo" : "MySQL", clock.getZone().toString(), ZonedDateTime.now(clock));
    }
}

