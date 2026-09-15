package com.smartcampus.navigation.dto;
import com.smartcampus.navigation.entity.*;
public record EdgeResponse(Long id, Long sourceLocationId, Long destinationLocationId,
        double distanceMeters, double estimatedWalkingTimeMinutes, boolean blocked,
        CongestionLevel congestionLevel) {
    public static EdgeResponse from(CampusEdge edge) {
        return new EdgeResponse(edge.getId(), edge.getSourceLocationId(), edge.getDestinationLocationId(),
            edge.getDistanceMeters(), edge.getEstimatedWalkingTimeMinutes(), edge.isBlocked(), edge.getCongestionLevel());
    }
}

