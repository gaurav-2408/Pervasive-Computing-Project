package com.smartcampus.navigation.dto;
import jakarta.validation.constraints.*;
import java.time.OffsetDateTime;
public record RouteRequest(@NotNull @Positive Long sourceId, @NotNull @Positive Long destinationId,
        RoutingMode routingMode, @Positive Long studentId, OffsetDateTime at) {
    public RouteRequest {
        if (routingMode == null) routingMode = RoutingMode.CONTEXT_AWARE;
    }
}

