package com.smartcampus.navigation.controller;
import java.util.*;
import jakarta.validation.Valid;
import jakarta.servlet.http.HttpServletRequest;
import com.smartcampus.navigation.service.StudentSession;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.service.ScheduleService;
@RestController @RequestMapping("/api/schedules")
public class ScheduleController {
    private final ScheduleService schedules;
    public ScheduleController(ScheduleService schedules) { this.schedules = schedules; }
    @GetMapping("/student/{studentId}") public List<ScheduleResponse> list(@PathVariable Long studentId, HttpServletRequest request) {
        StudentSession.checkRead(request, studentId);
        return schedules.forStudent(studentId);
    }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public ScheduleResponse add(@Valid @RequestBody ScheduleRequest input, HttpServletRequest request) {
        return schedules.save(null, input, StudentSession.actor(request));
    }
    @PutMapping("/{id}") public ScheduleResponse update(@PathVariable Long id, @Valid @RequestBody ScheduleRequest input, HttpServletRequest request) {
        return schedules.save(id, input, StudentSession.actor(request));
    }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id, HttpServletRequest request) { schedules.delete(id, StudentSession.actor(request)); }
}

