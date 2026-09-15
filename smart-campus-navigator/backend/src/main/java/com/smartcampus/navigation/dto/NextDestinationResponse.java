package com.smartcampus.navigation.dto;
import java.time.ZonedDateTime;
public record NextDestinationResponse(ScheduleResponse schedule, ZonedDateTime startsAt,
        ZonedDateTime endsAt, double minutesUntilStart) {}

