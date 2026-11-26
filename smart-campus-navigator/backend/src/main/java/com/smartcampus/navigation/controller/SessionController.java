package com.smartcampus.navigation.controller;

import com.smartcampus.navigation.controller.ApplicationController.StudentResponse;
import com.smartcampus.navigation.entity.Student;
import com.smartcampus.navigation.service.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/session")
public class SessionController {
    private final AccountService accounts;
    private final CampusService campus;

    public record Registration(@NotBlank @Size(max = 100) String name,
        @NotBlank @Email @Size(max = 254) String email,
        @NotBlank @Size(min = 8, max = 128) String password) {}
    public record Login(@NotBlank @Email @Size(max = 254) String email,
        @NotBlank @Size(max = 128) String password) {}

    public SessionController(AccountService accounts, CampusService campus) {
        this.accounts = accounts;
        this.campus = campus;
    }

    @GetMapping
    public ResponseEntity<StudentResponse> current(HttpServletRequest request) {
        Long id = StudentSession.signedIn(request);
        return id == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(response(campus.student(id)));
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public StudentResponse register(@Valid @RequestBody Registration input, HttpServletRequest request) {
        Student student = accounts.register(input.name(), input.email(), input.password());
        StudentSession.signIn(request, student.getId());
        return response(student);
    }

    @PostMapping("/login")
    public StudentResponse login(@Valid @RequestBody Login input, HttpServletRequest request) {
        Student student = accounts.authenticate(input.email(), input.password());
        StudentSession.signIn(request, student.getId());
        return response(student);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpServletRequest request) {
        StudentSession.signOut(request);
    }

    private static StudentResponse response(Student student) {
        return new StudentResponse(student.getId(), student.getName(), student.getProgram());
    }
}
