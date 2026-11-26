package com.smartcampus.navigation.service;

import com.smartcampus.navigation.entity.CongestionLevel;
import com.smartcampus.navigation.exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Short-lived walking pace observations. Each browser session occupies at most one slot. */
@Service
public class LiveCongestion {
    static final long WINDOW_MILLIS = 120_000;
    private static final int MIN_CONTRIBUTORS = 3;
    private record Reading(long wayId, long observedAt, double paceRatio) {}

    private final Clock clock;
    private final Map<UUID, Reading> latest = new HashMap<>();

    public LiveCongestion(Clock clock) { this.clock = clock; }

    public synchronized void record(UUID contributor, long wayId, long observedAt, double metersPerSecond,
                                    double usualMetersPerSecond) {
        long now = clock.millis();
        if (observedAt < now - 20_000 || observedAt > now + 2_000 || !Double.isFinite(metersPerSecond)
                || metersPerSecond < .15 || metersPerSecond > 3) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "A recent walking pace between 0.15 and 3 m/s is required.");
        }
        Reading previous = latest.get(contributor);
        if (previous != null && observedAt <= previous.observedAt()) return;
        latest.put(contributor, new Reading(wayId, observedAt, metersPerSecond / usualMetersPerSecond));
    }

    @Scheduled(fixedDelay = 30_000)
    public synchronized void expire() {
        long cutoff = clock.millis() - WINDOW_MILLIS;
        latest.values().removeIf(reading -> reading.observedAt() <= cutoff);
    }

    public synchronized Map<Long, CongestionLevel> snapshot() {
        expire();
        Map<Long, List<Double>> speeds = new HashMap<>();
        for (Reading reading : latest.values()) {
            speeds.computeIfAbsent(reading.wayId(), ignored -> new ArrayList<>()).add(reading.paceRatio());
        }
        Map<Long, CongestionLevel> levels = new HashMap<>();
        speeds.forEach((way, ratios) -> {
            if (ratios.size() < MIN_CONTRIBUTORS) return;
            ratios.sort(Double::compare);
            int middle = ratios.size() / 2;
            double median = (ratios.get((ratios.size() - 1) / 2) + ratios.get(middle)) / 2;
            CongestionLevel level = CongestionLevel.LOW;
            if (median < .55) level = CongestionLevel.HIGH;
            else if (median < .80) level = CongestionLevel.MEDIUM;
            levels.put(way, level);
        });
        return levels;
    }
}
