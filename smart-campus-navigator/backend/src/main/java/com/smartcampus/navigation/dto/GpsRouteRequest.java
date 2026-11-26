package com.smartcampus.navigation.dto;

import java.time.OffsetDateTime;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record GpsRouteRequest(@NotNull @Valid GpsPosition position, @NotNull @Positive Long destinationId,
        RoutingMode routingMode, @Positive Long studentId, OffsetDateTime at) {
    public GpsRouteRequest {
        if (routingMode == null) routingMode = RoutingMode.CONTEXT_AWARE;
    }
}
