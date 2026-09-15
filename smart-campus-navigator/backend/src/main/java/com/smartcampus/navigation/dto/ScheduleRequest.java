package com.smartcampus.navigation.dto;
import jakarta.validation.constraints.*;
import java.time.*;
public record ScheduleRequest(@NotNull @Positive Long studentId, @NotNull DayOfWeek dayOfWeek,
        @NotNull LocalTime startTime, @NotNull LocalTime endTime,
        @NotNull @Positive Long destinationLocationId, @NotBlank @Size(max = 120) String courseName) {}

