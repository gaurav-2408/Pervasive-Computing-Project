package com.smartcampus.navigation.service;

import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.entity.Schedule;
import com.smartcampus.navigation.exception.ApiException;
import com.smartcampus.navigation.repository.ScheduleRepository;
import java.time.*;
import java.util.*;
import java.util.stream.Stream;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ScheduleService {
    private static final Comparator<ScheduleResponse> BY_TIME = Comparator.comparing(ScheduleResponse::dayOfWeek)
        .thenComparing(ScheduleResponse::startTime).thenComparing(ScheduleResponse::id);
    private final ScheduleRepository schedules;
    private final CampusService campus;
    private final SemesterCatalog catalog;
    private final JdbcTemplate db;

    public ScheduleService(ScheduleRepository schedules, CampusService campus, SemesterCatalog catalog, JdbcTemplate db) {
        this.schedules = schedules;
        this.campus = campus;
        this.catalog = catalog;
        this.db = db;
    }

    private List<ScheduleResponse> manual(Long studentId) {
        return schedules.findByStudentId(studentId).stream().map(this::response).toList();
    }

    private ScheduleResponse response(Schedule schedule) {
        return ScheduleResponse.from(schedule, campus.location(schedule.getDestinationLocationId()));
    }

    public List<ScheduleResponse> forStudent(Long studentId) {
        campus.student(studentId);
        return Stream.concat(manual(studentId).stream(), generated(studentId, enrollments(studentId)).stream())
            .sorted(BY_TIME).toList();
    }

    public List<String> enrollments(long studentId) {
        return db.queryForList("SELECT section_id FROM student_enrollments WHERE student_id = ? AND semester = ? ORDER BY section_id",
            String.class, studentId, SemesterCatalog.TERM);
    }

    private List<ScheduleResponse> generated(Long studentId, List<String> sectionIds) {
        return catalog.choices(sectionIds).stream().flatMap(choice -> choice.section().meetings().stream().map(meeting -> {
            Long destinationId = catalog.destination(meeting.room());
            return new ScheduleResponse(-meeting.id(), studentId, meeting.dayOfWeek(), meeting.startTime(),
                meeting.endTime(), destinationId, choice.course().code() + " · " + choice.course().title(),
                destinationId == null ? null : campus.location(destinationId), meeting.room(),
                choice.section().component() + choice.section().number());
        })).toList();
    }

    @Transactional
    public List<String> replaceEnrollment(long studentId, List<String> requested) {
        lockStudent(studentId);
        List<String> sectionIds = catalog.validate(requested);
        List<ScheduleResponse> meetings = new ArrayList<>(manual(studentId));
        for (ScheduleResponse candidate : generated(studentId, sectionIds)) {
            rejectOverlap(meetings, candidate.dayOfWeek(), candidate.startTime(), candidate.endTime(), candidate.courseName());
            meetings.add(candidate);
        }
        db.update("DELETE FROM student_enrollments WHERE student_id = ? AND semester = ?", studentId, SemesterCatalog.TERM);
        db.batchUpdate("INSERT INTO student_enrollments (student_id, semester, section_id) VALUES (?, ?, ?)",
            sectionIds.stream().map(id -> new Object[] {studentId, SemesterCatalog.TERM, id}).toList());
        return enrollments(studentId);
    }

    @Transactional
    public ScheduleResponse save(Long id, ScheduleRequest request, long actor) {
        if (request.studentId() != actor) throw new ApiException(HttpStatus.FORBIDDEN, "You can edit your own timetable.");
        lockStudent(actor);
        campus.location(request.destinationLocationId());
        if (!request.endTime().isAfter(request.startTime())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "End time must be after start time on the same day.");
        }
        Schedule schedule = id == null ? new Schedule() : owned(id, actor);
        var other = forStudent(actor).stream().filter(s -> !Objects.equals(s.id(), id)).toList();
        rejectOverlap(other, request.dayOfWeek(), request.startTime(), request.endTime(), request.courseName());
        schedule.setStudentId(actor);
        schedule.setDayOfWeek(request.dayOfWeek());
        schedule.setStartTime(request.startTime());
        schedule.setEndTime(request.endTime());
        schedule.setDestinationLocationId(request.destinationLocationId());
        schedule.setCourseName(request.courseName().trim());
        return response(schedules.save(schedule));
    }

    @Transactional
    public void delete(Long id, long actor) {
        lockStudent(actor);
        schedules.delete(owned(id, actor));
    }

    private void lockStudent(long studentId) {
        campus.student(studentId);
        db.queryForObject("SELECT id FROM students WHERE id = ? FOR UPDATE", Long.class, studentId);
    }

    private Schedule owned(Long id, long actor) {
        return schedules.findById(id).filter(s -> s.getStudentId() == actor)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Schedule entry not found: " + id));
    }

    private void rejectOverlap(List<ScheduleResponse> meetings, DayOfWeek day, LocalTime start, LocalTime end, String name) {
        for (ScheduleResponse meeting : meetings) {
            if (meeting.dayOfWeek() == day && start.isBefore(meeting.endTime()) && end.isAfter(meeting.startTime())) {
                throw new ApiException(HttpStatus.CONFLICT,
                    name + " overlaps another timetable entry, " + meeting.courseName() + " (" + day + " "
                    + meeting.startTime() + "–" + meeting.endTime() + ").");
            }
        }
    }

    public Optional<NextDestinationResponse> next(Long studentId, ZonedDateTime now) {
        return forStudent(studentId).stream().map(schedule -> upcoming(schedule, now)).filter(Objects::nonNull)
            .min(Comparator.comparing(NextDestinationResponse::startsAt));
    }

    private NextDestinationResponse upcoming(ScheduleResponse schedule, ZonedDateTime now) {
        var semester = catalog.catalog();
        boolean generated = schedule.section() != null;
        ZonedDateTime startFrom = generated && now.toLocalDate().isBefore(semester.startsOn())
            ? semester.startsOn().atStartOfDay(now.getZone()) : now;
        int offset = Math.floorMod(schedule.dayOfWeek().getValue() - startFrom.getDayOfWeek().getValue(), 7);
        ZonedDateTime start = startFrom.toLocalDate().plusDays(offset).atTime(schedule.startTime()).atZone(now.getZone());
        if (start.isBefore(startFrom)) start = start.plusWeeks(1);
        if (generated && start.toLocalDate().isAfter(semester.endsOn())) return null;
        ZonedDateTime end = start.toLocalDate().atTime(schedule.endTime()).atZone(now.getZone());
        return new NextDestinationResponse(schedule, start, end, Duration.between(now, start).toSeconds() / 60.0);
    }
}
