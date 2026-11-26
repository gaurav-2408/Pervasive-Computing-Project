package com.smartcampus.navigation.dto;
import java.time.*;
import com.smartcampus.navigation.entity.Schedule;
public record ScheduleResponse(Long id, Long studentId, DayOfWeek dayOfWeek, LocalTime startTime,
        LocalTime endTime, Long destinationLocationId, String courseName, LocationResponse destination, String room, String section) {
    public static ScheduleResponse from(Schedule s, LocationResponse location) {
        return new ScheduleResponse(s.getId(), s.getStudentId(), s.getDayOfWeek(), s.getStartTime(),
            s.getEndTime(), s.getDestinationLocationId(), s.getCourseName(), location, null, null);
    }
}

