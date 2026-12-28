package com.tournament.controller;

import org.springframework.dao.DataAccessException;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.CacheControl;
import com.tournament.repository.MatchRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ReadinessController {
    private final MatchRepository matches;

    public ReadinessController(MatchRepository matches) {
        this.matches = matches;
    }

    @GetMapping("/api/ready")
    public ResponseEntity<Void> ready() {
        try {
            // Use Hibernate’s configured schema, including the private PostgreSQL schema.
            matches.existsById(0L);
            return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
        } catch (DataAccessException | CannotCreateTransactionException unavailable) {
            return ResponseEntity.status(503).cacheControl(CacheControl.noStore()).build();
        }
    }
}
