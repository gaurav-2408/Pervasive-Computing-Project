package com.smartcampus.navigation.controller;

import com.smartcampus.navigation.service.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class EnrollmentController {
    private final SemesterCatalog catalog;
    private final ScheduleService schedules;

    public record Enrollment(@NotNull @Size(max = 100) List<@NotBlank @Size(max = 80) String> sectionIds) {}

    public EnrollmentController(SemesterCatalog catalog, ScheduleService schedules) {
        this.catalog = catalog;
        this.schedules = schedules;
    }

    @GetMapping("/timetable/catalog")
    public SemesterCatalog.Catalog catalog() {
        return catalog.catalog();
    }

    @GetMapping("/enrollments")
    public Enrollment enrollments(HttpServletRequest request) {
        return new Enrollment(schedules.enrollments(StudentSession.requireAccount(request)));
    }

    @PutMapping("/enrollments")
    public Enrollment save(@Valid @RequestBody Enrollment input, HttpServletRequest request) {
        return new Enrollment(schedules.replaceEnrollment(StudentSession.requireAccount(request), input.sectionIds()));
    }
}
