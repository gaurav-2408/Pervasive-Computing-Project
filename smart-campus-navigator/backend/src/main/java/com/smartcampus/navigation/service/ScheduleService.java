package com.smartcampus.navigation.service;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.entity.Schedule;
import com.smartcampus.navigation.repository.ScheduleRepository;
import com.smartcampus.navigation.exception.ApiException;

@Service @Transactional(readOnly = true)
public class ScheduleService {
    private final ScheduleRepository schedules;
    private final CampusService campus;
    public ScheduleService(ScheduleRepository schedules, CampusService campus) {
        this.schedules = schedules; this.campus = campus;
    }
    private ScheduleResponse response(Schedule s) {
        return ScheduleResponse.from(s, campus.location(s.getDestinationLocationId()));
    }
    public List<ScheduleResponse> forStudent(Long studentId) {
        campus.student(studentId);
        return schedules.findByStudentId(studentId).stream()
            .sorted(Comparator.comparing(Schedule::getDayOfWeek).thenComparing(Schedule::getStartTime))
            .map(this::response).toList();
    }
    @Transactional
    public ScheduleResponse save(Long id, ScheduleRequest request) {
        campus.student(request.studentId());
        campus.location(request.destinationLocationId());
        if (!request.endTime().isAfter(request.startTime()))
            throw new ApiException(HttpStatus.BAD_REQUEST, "End time must be after start time on the same day.");
        boolean overlaps = schedules.findByStudentId(request.studentId()).stream().anyMatch(s ->
            !Objects.equals(s.getId(), id) && s.getDayOfWeek() == request.dayOfWeek()
            && request.startTime().isBefore(s.getEndTime()) && request.endTime().isAfter(s.getStartTime()));
        if (overlaps) throw new ApiException(HttpStatus.CONFLICT, "This class overlaps another timetable entry.");
        Schedule s = id == null ? new Schedule() : schedules.findById(id)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Schedule entry not found: " + id));
        s.setStudentId(request.studentId()); s.setDayOfWeek(request.dayOfWeek());
        s.setStartTime(request.startTime()); s.setEndTime(request.endTime());
        s.setDestinationLocationId(request.destinationLocationId()); s.setCourseName(request.courseName().trim());
        return response(schedules.save(s));
    }
    @Transactional
    public void delete(Long id) {
        Schedule s = schedules.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Schedule entry not found: " + id));
        schedules.delete(s);
    }
    public Optional<NextDestinationResponse> next(Long studentId, ZonedDateTime now) {
        return forStudent(studentId).stream().map(s -> {
            int dayOffset = Math.floorMod(s.dayOfWeek().getValue() - now.getDayOfWeek().getValue(), 7);
            ZonedDateTime start = now.toLocalDate().plusDays(dayOffset).atTime(s.startTime()).atZone(now.getZone());
            if (start.isBefore(now)) start = start.plusWeeks(1);
            ZonedDateTime end = start.toLocalDate().atTime(s.endTime()).atZone(now.getZone());
            double minutes = Duration.between(now, start).toSeconds() / 60.0;
            return new NextDestinationResponse(s, start, end, minutes);
        }).min(Comparator.comparing(NextDestinationResponse::startsAt));
    }
}

