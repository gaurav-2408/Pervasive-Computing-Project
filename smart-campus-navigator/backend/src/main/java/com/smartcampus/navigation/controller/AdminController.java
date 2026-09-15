package com.smartcampus.navigation.controller;
import java.util.*;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.service.CampusService;
@RestController @RequestMapping("/api/edges")
public class AdminController {
    private final CampusService campus;
    public AdminController(CampusService campus) { this.campus = campus; }
    @GetMapping public List<EdgeResponse> list() { return campus.edges(); }
    @PutMapping("/{id}/context")
    public EdgeResponse update(@PathVariable Long id, @Valid @RequestBody EdgeContextRequest request) {
        return campus.updateEdge(id, request);
    }
}

