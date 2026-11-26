package com.smartcampus.navigation;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class EnrollmentIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    private record Account(MockHttpSession session, long studentId, String email) {}

    private Account register() throws Exception {
        String email = UUID.randomUUID() + "@example.test";
        var result = mvc.perform(post("/api/session/register").contentType("application/json")
            .content(json.writeValueAsString(Map.of("name", "Timetable Student", "email", email, "password", "sample-pass-2026"))))
            .andExpect(status().isCreated()).andReturn();
        long student = json.readTree(result.getResponse().getContentAsString()).get("id").asLong();
        return new Account((MockHttpSession) result.getRequest().getSession(false), student, email);
    }

    private ResultActions enroll(Account account, String... ids) throws Exception {
        return mvc.perform(put("/api/enrollments").session(account.session()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("sectionIds", List.of(ids)))));
    }

    @Test void accountEnrollmentGeneratesClassesAndFeedsNavigation() throws Exception {
        mvc.perform(get("/api/timetable/catalog")).andExpect(status().isOk())
            .andExpect(jsonPath("$.courses", hasSize(377)));
        Account account = register();
        enroll(account, "CS F372/L/1", "CS F372/T/1").andExpect(status().isOk());
        mvc.perform(get("/api/schedules/student/{id}", account.studentId()).session(account.session()))
            .andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(4)))
            .andExpect(jsonPath("$[0].room").value("LT1"))
            .andExpect(jsonPath("$[0].startTime", startsWith("09:00")))
            .andExpect(jsonPath("$[1].room").value("CC 219"))
            .andExpect(jsonPath("$[1].endTime", startsWith("15:50")));
        mvc.perform(get("/api/context/recommendation/{id}", account.studentId()).session(account.session())
            .param("currentLocationId", "1").param("at", "2026-09-07T08:50:00+05:30"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.nextClass.schedule.destination.name").value("LT-1"))
            .andExpect(jsonPath("$.route").isMap());
        mvc.perform(get("/api/context/recommendation/{id}", account.studentId()).session(account.session())
            .param("currentLocationId", "1").param("at", "2026-11-28T08:50:00+05:30"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("NO_UPCOMING_CLASS"));
    }

    @Test void incompleteAndConflictingChangesPreservePreviousEnrollment() throws Exception {
        Account account = register();
        enroll(account, "CS F372/L/1", "CS F372/T/1").andExpect(status().isOk());
        enroll(account, "BIO F212/L/1").andExpect(status().isBadRequest());
        // Engineering Design practical 1 and Operating Systems lecture meet on Monday at 09:00.
        enroll(account, "CS F372/L/1", "CS F372/T/1", "ME U103/L/1", "ME U103/P/1")
            .andExpect(status().isConflict());
        mvc.perform(get("/api/enrollments").session(account.session()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.sectionIds", contains("CS F372/L/1", "CS F372/T/1")));

        enroll(account, "BIO F212/L/1", "BIO F212/P/2").andExpect(status().isOk());
        mvc.perform(get("/api/context/recommendation/{id}", account.studentId()).session(account.session())
            .param("currentLocationId", "1").param("at", "2026-09-07T10:50:00+05:30"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.nextClass.schedule.room").value("C404"))
            .andExpect(jsonPath("$.status").value("NO_ROUTE"));
    }

    @Test void aClassWithAnUnmappedRoomStillAllowsPlanningWalksToMappedDestinations() throws Exception {
        Account account = register();
        enroll(account, "BIO F212/L/1", "BIO F212/P/2").andExpect(status().isOk());
        String at = "2026-09-07T10:50:00+05:30";
        mvc.perform(get("/api/context/recommendation/{id}", account.studentId()).session(account.session())
            .param("currentLocationId", "44").param("at", at))
            .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("NO_ROUTE"))
            .andExpect(jsonPath("$.nextClass.schedule.room").value("C404"));

        var manual = Map.of("sourceId", 44, "destinationId", 32, "routingMode", "SHORTEST",
            "studentId", account.studentId(), "at", at);
        mvc.perform(post("/api/routes/options").session(account.session()).contentType("application/json")
            .content(json.writeValueAsBytes(manual)))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].route.urgent").value(false))
            .andExpect(jsonPath("$[0].route.route[1].name").value("D-Spine Entry"));

        var gps = Map.of("position", Map.of("latitude", 15.3918753, "longitude", 73.8805349, "accuracyMeters", 5),
            "destinationId", 32, "routingMode", "SHORTEST", "studentId", account.studentId(), "at", at);
        mvc.perform(post("/api/routes/from-position/options").session(account.session()).contentType("application/json")
            .content(json.writeValueAsBytes(gps)))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].route.urgent").value(false))
            .andExpect(jsonPath("$[0].route.route[0].name").value("Your GPS position"));
    }

    @Test void privateSchedulesRequireTheAccountAndSurviveLogout() throws Exception {
        Account first = register();
        Account second = register();
        enroll(first, "ME U103/L/1", "ME U103/P/1").andExpect(status().isOk());
        mvc.perform(get("/api/schedules/student/{id}", first.studentId()).session(second.session()))
            .andExpect(status().isForbidden());
        mvc.perform(get("/api/context/next-destination/{id}", first.studentId())).andExpect(status().isForbidden());
        mvc.perform(post("/api/session/logout").session(first.session())).andExpect(status().isNoContent());
        var resumed = mvc.perform(post("/api/session/login").contentType("application/json")
            .content(json.writeValueAsString(Map.of("email", first.email().toUpperCase(), "password", "sample-pass-2026"))))
            .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(first.studentId())).andReturn();
        var session = (MockHttpSession) resumed.getRequest().getSession(false);
        mvc.perform(get("/api/schedules/student/{id}", first.studentId()).session(session))
            .andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(4)))
            .andExpect(jsonPath("$[1].room").value("CC 219")).andExpect(jsonPath("$[3].room").value("WS"));
    }
}

