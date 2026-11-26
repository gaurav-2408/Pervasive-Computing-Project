package com.smartcampus.navigation.service;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.entity.*;
import com.smartcampus.navigation.repository.*;
import com.smartcampus.navigation.exception.ApiException;

@Service @Transactional(readOnly = true)
public class CampusService {
    private final LocationRepository locations;
    private final CampusEdgeRepository edges;
    private final StudentRepository students;
    private final WalkingNetwork network;
    public CampusService(LocationRepository locations, CampusEdgeRepository edges, StudentRepository students, WalkingNetwork network) {
        this.locations = locations; this.edges = edges; this.students = students; this.network=network;
    }
    public List<LocationResponse> locations() {
        return locations.findAll().stream().sorted(Comparator.comparing(Location::getId)).map(network::locate).toList();
    }
    public LocationResponse location(Long id) {
        return network.locate(locations.findById(id)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Campus location not found: " + id)));
    }
    public List<EdgeResponse> edges() {
        return edges.findAll().stream().sorted(Comparator.comparing(CampusEdge::getId)).map(EdgeResponse::from).toList();
    }
    public Student student(Long id) {
        return students.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Student not found: " + id));
    }
    @Transactional
    public EdgeResponse updateEdge(Long id, EdgeContextRequest context) {
        CampusEdge edge = edges.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Path not found: " + id));
        edge.setBlocked(context.blocked());
        edge.setCongestionLevel(context.congestionLevel());
        return EdgeResponse.from(edges.save(edge));
    }
}

