package com.tournament.controller;

import com.tournament.dto.ApiDtos.LoginRequest;
import com.tournament.dto.ApiDtos.LoginResponse;
import com.tournament.security.JwtService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final JwtService jwt;
    private final PasswordEncoder encoder;
    private final String adminUsername;
    private final String passwordHash;
    private final long expirationMs;

    public AuthController(JwtService jwt, PasswordEncoder encoder,
                          @Value("${app.admin.username}") String adminUsername,
                          @Value("${app.admin.password-hash}") String passwordHash,
                          @Value("${app.jwt.expiration-ms}") long expirationMs) {
        this.jwt = jwt;
        this.encoder = encoder;
        this.adminUsername = adminUsername;
        this.passwordHash = passwordHash;
        this.expirationMs = expirationMs;
    }

    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest request) {
        if (passwordHash == null || passwordHash.isBlank()
                || !adminUsername.equals(request.username())
                || !encoder.matches(request.password(), passwordHash)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid username or password");
        }
        return new LoginResponse(jwt.issue(adminUsername), "Bearer", expirationMs / 1000);
    }
}
