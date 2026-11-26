package com.smartcampus.navigation;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.hamcrest.Matchers.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartcampus.navigation.repository.*;

@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class ApiIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired ScheduleRepository schedules;
    @Autowired CampusEdgeRepository edges;
    @Autowired WalkwayConditionRepository walkwayConditions;
    @Autowired com.smartcampus.navigation.service.WalkingNetwork network;

    @Test void campusIsSeeded() throws Exception {
        mvc.perform(get("/api/locations")).andExpect(status().isOk()).andExpect(jsonPath("$",hasSize(83)));
        mvc.perform(get("/api/edges")).andExpect(status().isOk()).andExpect(jsonPath("$",hasSize(30)));
        mvc.perform(get("/api/locations/999")).andExpect(status().isNotFound());
    }
    @Test void everyModeUsesMappedGeometryAndDirections() throws Exception {
        for(String mode:java.util.List.of("SHORTEST","FASTEST","CONTEXT_AWARE")) {
            mvc.perform(post("/api/routes").contentType("application/json").content("{\"sourceId\":1,\"destinationId\":5,\"routingMode\":\""+mode+"\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.geometrySource").value("OSM_AND_CAMPUS_WALKING_NETWORK"))
                .andExpect(jsonPath("$.coordinates.length()",greaterThan(10)))
                .andExpect(jsonPath("$.steps.length()",greaterThan(1)))
                .andExpect(jsonPath("$.mappedDistanceMeters",greaterThan(200.0)))
                .andExpect(jsonPath("$.startAccessDistanceMeters",greaterThan(0.0)));
        }
    }
    @Test void validationAndMissingResourcesReturnUsefulStatuses() throws Exception {
        mvc.perform(post("/api/routes").contentType("application/json").content("{}"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors.sourceId").exists());
        mvc.perform(post("/api/routes").contentType("application/json").content("{\"sourceId\":1,\"destinationId\":999}"))
            .andExpect(status().isNotFound());
        mvc.perform(put("/api/edges/1/context").contentType("application/json").content("{\"blocked\":false,\"congestionLevel\":\"INVALID\"}"))
            .andExpect(status().isBadRequest());
        mvc.perform(get("/api/context/recommendation/1")).andExpect(status().isBadRequest());
    }
    @Test void closingMappedWaysCannotLeaveAStaleRoute() throws Exception {
        String response=mvc.perform(post("/api/routes").contentType("application/json").content("{\"sourceId\":1,\"destinationId\":5}"))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        var wayIds = json.readTree(response).get("wayIds");
        long way = wayIds.get(wayIds.size() / 2).asLong();
        mvc.perform(put("/api/walkways/"+way+"/context").contentType("application/json").content("{\"blocked\":true,\"congestionLevel\":\"LOW\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.blocked").value(true));
        for(String mode:java.util.List.of("SHORTEST","FASTEST","CONTEXT_AWARE")) {
            var result=mvc.perform(post("/api/routes").contentType("application/json").content("{\"sourceId\":1,\"destinationId\":5,\"routingMode\":\""+mode+"\"}"))
                .andReturn().getResponse();
            org.junit.jupiter.api.Assertions.assertTrue(result.getStatus()==200||result.getStatus()==422);
            if(result.getStatus()==200) for(var id:json.readTree(result.getContentAsString()).get("wayIds")) org.junit.jupiter.api.Assertions.assertNotEquals(way,id.asLong());
        }
    }
    @Test void nextClassUsesCampusTimezoneAndWeekRollover() throws Exception {
        mvc.perform(get("/api/context/next-destination/1").param("at","2026-09-07T08:12:00Z"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.schedule.destinationLocationId").value(5)).andExpect(jsonPath("$.minutesUntilStart").value(18));
        mvc.perform(get("/api/context/next-destination/1").param("at","2026-09-11T18:00:00+05:30"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.startsAt",startsWith("2026-09-14T09:00")));
    }
    @Test void departureSubtractsTravelAndBuffer() throws Exception {
        var response=mvc.perform(get("/api/context/recommendation/1").param("currentLocationId","1").param("at","2026-09-07T13:42:00+05:30"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.route.urgent").value(true)).andExpect(jsonPath("$.status").value("WAIT"))
            .andReturn().getResponse().getContentAsString();
        var body=json.readTree(response);
        var expected=java.time.OffsetDateTime.parse("2026-09-07T14:00:00+05:30").minusMinutes(3).minusSeconds((long)Math.ceil(body.get("route").get("estimatedTimeMinutes").asDouble()*60));
        org.junit.jupiter.api.Assertions.assertEquals(expected,java.time.OffsetDateTime.parse(body.get("recommendedLeaveTime").asText()));
        mvc.perform(get("/api/context/recommendation/1").param("currentLocationId","1").param("at",expected.plusSeconds(1).toString()))
            .andExpect(jsonPath("$.status").value("LEAVE_NOW"));
        mvc.perform(get("/api/context/recommendation/1").param("currentLocationId","1").param("at","2026-09-07T13:59:00+05:30"))
            .andExpect(jsonPath("$.status").value("LATE"));
    }
    @Test void exactClassStartIsIncludedAndSameLocationNeedsNoTravel() throws Exception {
        mvc.perform(get("/api/context/recommendation/1").param("currentLocationId","5").param("at","2026-09-07T14:00:00+05:30"))
            .andExpect(jsonPath("$.status").value("AT_DESTINATION")).andExpect(jsonPath("$.route.estimatedTimeMinutes").value(0));
    }
    @Test void scheduleCrudPersistsAndRejectsOverlap() throws Exception {
        String body = "{\"studentId\":1,\"dayOfWeek\":\"SATURDAY\",\"startTime\":\"10:00\",\"endTime\":\"11:00\",\"destinationLocationId\":5,\"courseName\":\"Test course\"}";
        String response = mvc.perform(post("/api/schedules").contentType("application/json").content(body))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long id = json.readTree(response).get("id").asLong();
        mvc.perform(post("/api/schedules").contentType("application/json").content(body)).andExpect(status().isConflict());
        mvc.perform(put("/api/schedules/"+id).contentType("application/json").content(body.replace("Test course","Updated course")))
            .andExpect(status().isOk()).andExpect(jsonPath("$.courseName").value("Updated course"));
        mvc.perform(delete("/api/schedules/"+id)).andExpect(status().isNoContent());
        mvc.perform(delete("/api/schedules/"+id)).andExpect(status().isNotFound());
    }
    @Test void reversedScheduleTimesAreRejected() throws Exception {
        mvc.perform(post("/api/schedules").contentType("application/json").content("{\"studentId\":1,\"dayOfWeek\":\"SATURDAY\",\"startTime\":\"11:00\",\"endTime\":\"10:00\",\"destinationLocationId\":5,\"courseName\":\"Test\"}"))
            .andExpect(status().isBadRequest());
    }
    @Test void emptyTimetableIsAnExplicitEmptyState() throws Exception {
        schedules.deleteAll(); schedules.flush();
        mvc.perform(get("/api/context/next-destination/1")).andExpect(status().isNoContent());
        mvc.perform(get("/api/context/recommendation/1").param("currentLocationId","1"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("NO_UPCOMING_CLASS"));
    }
    @Test void isolatedSourceReturnsNoRouteButPreservesNextClass() throws Exception {
        network.walkways().forEach(e->network.update(e.id(),new com.smartcampus.navigation.dto.EdgeContextRequest(true,com.smartcampus.navigation.entity.CongestionLevel.LOW)));walkwayConditions.flush();
        mvc.perform(post("/api/routes").contentType("application/json").content("{\"sourceId\":1,\"destinationId\":5}"))
            .andExpect(status().isUnprocessableEntity());
        mvc.perform(get("/api/context/recommendation/1").param("currentLocationId","1").param("at","2026-09-07T13:42:00+05:30"))
            .andExpect(jsonPath("$.status").value("NO_ROUTE")).andExpect(jsonPath("$.nextClass.schedule.destinationLocationId").value(5));
    }

    // Let the real service transaction complete, so a caught routing exception cannot
    // be hidden by the test's usual rollback-only outer transaction.
    @Test @Transactional(propagation=org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    void unverifiedSourceReturnsNoRouteAfterTheServiceTransactionCompletes() throws Exception {
        mvc.perform(get("/api/context/recommendation/1").param("currentLocationId","7").param("at","2026-09-07T13:42:00+05:30"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("NO_ROUTE"))
            .andExpect(jsonPath("$.nextClass.schedule.destinationLocationId").value(5))
            .andExpect(jsonPath("$.message",containsString("unverified")));
    }

    @Test @Transactional(propagation=org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    void blockedNetworkReturnsNoRouteAfterTheServiceTransactionCompletes() throws Exception {
        var originals=network.walkways();
        try {
            originals.forEach(e->network.update(e.id(),new com.smartcampus.navigation.dto.EdgeContextRequest(true,com.smartcampus.navigation.entity.CongestionLevel.LOW)));
            mvc.perform(get("/api/context/recommendation/1").param("currentLocationId","1").param("at","2026-09-07T13:42:00+05:30"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("NO_ROUTE"))
                .andExpect(jsonPath("$.nextClass.schedule.destinationLocationId").value(5));
        } finally {
            originals.forEach(e->network.update(e.id(),new com.smartcampus.navigation.dto.EdgeContextRequest(e.blocked(),e.congestionLevel())));
        }
    }
}
