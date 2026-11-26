package com.smartcampus.navigation.service;

import com.smartcampus.navigation.exception.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.HttpStatus;

public final class StudentSession {
    private static final String STUDENT = StudentSession.class.getName();
    public static final long DEMO = 1L;

    private StudentSession() {}

    public static Long signedIn(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        return session == null ? null : (Long) session.getAttribute(STUDENT);
    }

    public static long actor(HttpServletRequest request) {
        Long student = signedIn(request);
        return student == null ? DEMO : student;
    }

    public static long requireAccount(HttpServletRequest request) {
        Long student = signedIn(request);
        if (student == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "Sign in to save your enrollment.");
        return student;
    }

    public static void checkRead(HttpServletRequest request, Long studentId) {
        if (studentId != null && studentId != DEMO && !studentId.equals(signedIn(request))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "This student timetable is private.");
        }
    }

    public static void signIn(HttpServletRequest request, long studentId) {
        signOut(request);
        request.getSession(true).setAttribute(STUDENT, studentId);
    }

    public static void signOut(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) session.invalidate();
    }
}
