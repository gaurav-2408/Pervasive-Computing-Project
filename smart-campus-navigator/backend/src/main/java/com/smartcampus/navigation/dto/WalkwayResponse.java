package com.smartcampus.navigation.dto;
import java.util.List;
import com.smartcampus.navigation.entity.CongestionLevel;

public record WalkwayResponse(long id, String name, String highway, String surface,
        List<List<List<Double>>> coordinates, double distanceMeters, boolean blocked,
        CongestionLevel congestionLevel, String sourceUrl, String sourceNote,
        CongestionLevel liveCongestionLevel, CongestionLevel effectiveCongestionLevel) {}
