package com.smartcampus.navigation.dto;
import java.util.List;
public record RouteResponse(List<LocationResponse> route, List<EdgeResponse> edges,
        double totalDistanceMeters, double estimatedTimeMinutes, String reason,
        List<List<Double>> coordinates, RoutingMode routingMode, double score, boolean urgent) {}

