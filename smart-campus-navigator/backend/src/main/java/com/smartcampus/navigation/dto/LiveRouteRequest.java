package com.smartcampus.navigation.dto;
import jakarta.validation.constraints.*;
public record LiveRouteRequest(@NotNull @DecimalMin("-90") @DecimalMax("90") Double latitude,
    @NotNull @DecimalMin("-180") @DecimalMax("180") Double longitude,
    @NotNull @DecimalMin("0") @DecimalMax("40") Double accuracyMeters,
    @NotNull @Positive Long destinationId,RoutingMode routingMode,@Positive Long studentId) {
    public LiveRouteRequest { if(routingMode==null) routingMode=RoutingMode.CONTEXT_AWARE; }
}
