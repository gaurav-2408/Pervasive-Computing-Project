package com.smartcampus.navigation.dto;
import com.smartcampus.navigation.entity.*;
public record LocationResponse(Long id, String name, double latitude, double longitude,
                               LocationType type, String description, boolean mapped, String mapSource) {
    public static LocationResponse from(Location location) {
        return new LocationResponse(location.getId(), location.getName(), location.getLatitude(),
            location.getLongitude(), location.getType(), location.getDescription(), false, "Unverified demo pin");
    }
}

