package com.smartcampus.navigation.dto;
import java.util.List;
public record RouteResponse(List<LocationResponse> route, List<EdgeResponse> edges,
        double totalDistanceMeters, double estimatedTimeMinutes, String reason,
        List<List<Double>> coordinates, RoutingMode routingMode, double score, boolean urgent,
        List<RouteStep> steps,List<Long> wayIds,double mappedDistanceMeters,
        double startAccessDistanceMeters,double destinationAccessDistanceMeters,
        List<String> warnings,String geometrySource,String mapUpdatedAt) {}

