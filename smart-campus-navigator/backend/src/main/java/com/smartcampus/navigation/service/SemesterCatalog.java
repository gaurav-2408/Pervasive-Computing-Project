package com.smartcampus.navigation.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartcampus.navigation.exception.ApiException;
import java.io.IOException;
import java.time.*;
import java.util.*;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class SemesterCatalog {
    public static final String TERM = "2026-1";
    private final Catalog catalog;
    private final Map<String, Choice> sections = new HashMap<>();

    public record Catalog(String name, LocalDate startsOn, LocalDate endsOn, List<Course> courses) {}
    public record Course(String code, String title, List<Section> sections) {}
    public record Section(String id, String component, String number, List<Meeting> meetings) {}
    public record Meeting(long id, DayOfWeek dayOfWeek, LocalTime startTime, LocalTime endTime, String room) {}
    public record Choice(Course course, Section section) {}

    private static final Map<String, Long> ROUTABLE_ROOMS = Map.ofEntries(
        Map.entry("LT1", 3L), Map.entry("LT2", 4L), Map.entry("LT3", 5L), Map.entry("LT4", 6L),
        Map.entry("DLT5", 26L), Map.entry("DLT6", 27L), Map.entry("DLT7", 28L), Map.entry("DLT8", 29L),
        Map.entry("CC219", 17L), Map.entry("WS", 10L),
        Map.entry("D101", 32L), Map.entry("D102", 32L), Map.entry("D103", 32L), Map.entry("D104", 32L)
    );

    public SemesterCatalog(ObjectMapper json) throws IOException {
        try (var stream = new ClassPathResource("timetable/semester-2026-1.json").getInputStream()) {
            catalog = json.readValue(stream, Catalog.class);
        }
        for (Course course : catalog.courses()) {
            for (Section section : course.sections()) {
                sections.put(section.id(), new Choice(course, section));
            }
        }
    }

    public Catalog catalog() { return catalog; }

    public Long destination(String room) {
        return room == null ? null : ROUTABLE_ROOMS.get(room.replace(" ", ""));
    }

    public List<Choice> choices(List<String> ids) {
        return ids.stream().map(sections::get).filter(Objects::nonNull).toList();
    }

    public List<String> validate(List<String> ids) {
        var selected = new LinkedHashMap<Course, Set<String>>();
        for (String id : ids) {
            Choice choice = sections.get(id);
            if (choice == null) throw new ApiException(HttpStatus.BAD_REQUEST, "A selected section is missing from this semester.");
            if (!selected.computeIfAbsent(choice.course(), course -> new HashSet<>()).add(choice.section().component())) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Choose one section per component for " + choice.course().code() + ".");
            }
        }
        for (var entry : selected.entrySet()) {
            long required = entry.getKey().sections().stream().map(Section::component).distinct().count();
            if (entry.getValue().size() != required) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Choose all components for " + entry.getKey().code() + ".");
            }
        }
        return List.copyOf(ids);
    }
}
