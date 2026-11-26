package com.smartcampus.navigation.dto;
import java.util.List;
public record RouteStep(String maneuver,String instruction,double distanceFromStartMeters,
    double distanceMeters,List<Double> coordinate,Long wayId) {}
