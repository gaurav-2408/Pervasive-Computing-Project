package com.smartcampus.navigation;

import com.smartcampus.navigation.dto.EdgeContextRequest;
import com.smartcampus.navigation.dto.RoutingMode;
import com.smartcampus.navigation.entity.CongestionLevel;
import com.smartcampus.navigation.exception.ApiException;
import com.smartcampus.navigation.service.LiveCongestion;
import com.smartcampus.navigation.service.NavigationService;
import com.smartcampus.navigation.service.WalkingNetwork;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @DirtiesContext @Transactional
class LiveCongestionTest {
    @Autowired MockMvc mvc;
    @Autowired WalkingNetwork network;
    @Autowired NavigationService navigation;

    @Test void readingsExpireAndOneSessionCanOnlyRepresentOnePath() {
        Clock clock = mock(Clock.class);
        long now = 1_000_000;
        when(clock.millis()).thenReturn(now);
        var feed = new LiveCongestion(clock);
        UUID a = UUID.randomUUID(), b = UUID.randomUUID(), c = UUID.randomUUID();
        feed.record(a, 1, now - 1, .4, 1.25);
        feed.record(a, 1, now, .4, 1.25);
        feed.record(b, 1, now, .5, 1.25);
        assertTrue(feed.snapshot().isEmpty());
        feed.record(c, 1, now, 2.5, 1.25);
        assertEquals(CongestionLevel.HIGH, feed.snapshot().get(1L));
        feed.record(a, 2, now + 1, 1.25, 1.25);
        feed.record(a, 1, now, .4, 1.25);
        assertTrue(feed.snapshot().isEmpty());
        feed.record(a, 1, now + 2, .95, 1.25);
        assertEquals(CongestionLevel.MEDIUM, feed.snapshot().get(1L));
        feed.record(a, 1, now + 3, 1.25, 1.25);
        assertEquals(CongestionLevel.LOW, feed.snapshot().get(1L));
        when(clock.millis()).thenReturn(now + 120_000);
        assertTrue(feed.snapshot().isEmpty());
        assertThrows(ApiException.class, () -> feed.record(c, 1, now, .4, 1.25));
        assertThrows(ApiException.class, () -> feed.record(c, 1, now + 200_000, .4, 1.25));
    }

    @Test void regularStairPaceIsComparedWithTheStairBaseline() {
        Clock clock = Clock.fixed(java.time.Instant.ofEpochMilli(250_000), java.time.ZoneOffset.UTC);
        var feed = new LiveCongestion(clock);
        for (int n = 0; n < 3; n++) {
            feed.record(UUID.randomUUID(), 5, clock.millis(), .63, .75);
            feed.record(UUID.randomUUID(), 6, clock.millis(), .63, 1.25);
        }
        assertEquals(CongestionLevel.LOW, feed.snapshot().get(5L));
        assertEquals(CongestionLevel.HIGH, feed.snapshot().get(6L));
    }

    @Test void browserSessionsPublishASeparateLiveLevelAndAffectWalkingEstimates() throws Exception {
        long id = -1003;
        var normal = navigation.calculate(44L, 32L, RoutingMode.SHORTEST, false);
        assertTrue(normal.wayIds().contains(id));
        var sessionA = new MockHttpSession();
        var sessionB = new MockHttpSession();
        var sessionC = new MockHttpSession();
        String path = "/api/walkways/" + id + "/observations";
        String slow = "{\"metersPerSecond\":0.4,\"observedAt\":" + System.currentTimeMillis() + "}";
        for (var session : java.util.List.of(sessionA, sessionA, sessionB)) {
            mvc.perform(post(path).session(session).contentType("application/json").content(slow))
                .andExpect(status().isNoContent());
        }
        assertNull(network.walkways().stream().filter(w -> w.id() == id).findFirst().orElseThrow().liveCongestionLevel());
        mvc.perform(post(path).session(sessionC).contentType("application/json").content(slow))
            .andExpect(status().isNoContent());
        var way = network.walkways().stream().filter(w -> w.id() == id).findFirst().orElseThrow();
        assertEquals(CongestionLevel.LOW, way.congestionLevel());
        assertEquals(CongestionLevel.HIGH, way.liveCongestionLevel());
        assertEquals(CongestionLevel.HIGH, way.effectiveCongestionLevel());
        var slower = navigation.calculate(44L, 32L, RoutingMode.SHORTEST, false);
        assertEquals(normal.totalDistanceMeters(), slower.totalDistanceMeters());
        assertTrue(slower.estimatedTimeMinutes() > normal.estimatedTimeMinutes());
        assertTrue(slower.warnings().stream().anyMatch(note -> note.contains("GPS pace")));
        var reported = network.update(id, new EdgeContextRequest(false, CongestionLevel.MEDIUM));
        assertEquals(CongestionLevel.HIGH, reported.effectiveCongestionLevel());
        network.update(id, new EdgeContextRequest(true, CongestionLevel.LOW));
        for (RoutingMode mode : RoutingMode.values())
            assertFalse(navigation.calculate(44L, 32L, mode, false).wayIds().contains(id));
        mvc.perform(post(path).session(sessionC).contentType("application/json").content(slow))
            .andExpect(status().isConflict());
        mvc.perform(post("/api/walkways/9999999/observations").contentType("application/json").content(slow))
            .andExpect(status().isNotFound());
        mvc.perform(post(path).contentType("application/json").content("{\"observedAt\":1}"))
            .andExpect(status().isBadRequest());
    }
}
