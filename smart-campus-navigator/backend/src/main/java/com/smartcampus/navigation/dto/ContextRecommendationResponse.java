package com.smartcampus.navigation.dto;
import java.time.ZonedDateTime;
public record ContextRecommendationResponse(NextDestinationResponse nextClass, RouteResponse route,
        ZonedDateTime recommendedLeaveTime, ZonedDateTime estimatedArrivalTime,
        int safetyBufferMinutes, String status, String message, ZonedDateTime currentTime) {}

