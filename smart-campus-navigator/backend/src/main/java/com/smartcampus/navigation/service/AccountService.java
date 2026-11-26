package com.smartcampus.navigation.service;

import com.smartcampus.navigation.entity.Student;
import com.smartcampus.navigation.exception.ApiException;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.Locale;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AccountService {
    private static final int ITERATIONS = 600_000;
    private static final HexFormat HEX = HexFormat.of();
    private final SecureRandom random = new SecureRandom();
    private final JdbcTemplate db;
    private final CampusService campus;

    private record Credential(long studentId, String salt, String hash) {}

    public AccountService(JdbcTemplate db, CampusService campus) {
        this.db = db;
        this.campus = campus;
    }

    @Transactional
    public Student register(String name, String email, String password) {
        long studentId = random.nextLong(1_000_000, 1L << 52);
        byte[] salt = new byte[16];
        random.nextBytes(salt);
        byte[] hash = derive(password, salt);
        db.update("INSERT INTO students (id, name, program) VALUES (?, ?, ?)", studentId,
            name.strip(), "BITS Pilani · Goa Campus");
        try {
            db.update("INSERT INTO student_accounts (student_id, email, salt, password_hash) VALUES (?, ?, ?, ?)",
                studentId, normalize(email), HEX.formatHex(salt), HEX.formatHex(hash));
        } catch (DuplicateKeyException e) {
            throw new ApiException(HttpStatus.CONFLICT, "An account already uses this email.");
        }
        return campus.student(studentId);
    }

    public Student authenticate(String email, String password) {
        Credential credential = db.query("SELECT student_id, salt, password_hash FROM student_accounts WHERE email = ?",
            (rs, row) -> new Credential(rs.getLong(1), rs.getString(2), rs.getString(3)), normalize(email))
            .stream().findFirst().orElse(null);
        byte[] derived = derive(password, credential == null ? new byte[16] : HEX.parseHex(credential.salt()));
        if (credential == null || !MessageDigest.isEqual(derived, HEX.parseHex(credential.hash()))) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Email or password is incorrect.");
        }
        return campus.student(credential.studentId());
    }

    private static String normalize(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    private static byte[] derive(String password, byte[] salt) {
        PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), salt, ITERATIONS, 256);
        try {
            return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Password hashing unavailable", e);
        } finally {
            spec.clearPassword();
        }
    }
}
