package com.tournament.controller;

import org.springframework.dao.DataAccessException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.CacheControl;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ReadinessController {
    private final JdbcTemplate database;

    public ReadinessController(JdbcTemplate database) {
        this.database = database;
    }

    @GetMapping("/api/ready")
    public ResponseEntity<Void> ready() {
        try {
            database.queryForList("SELECT next_sequence FROM matches WHERE 1 = 0");
            return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
        } catch (DataAccessException unavailable) {
            return ResponseEntity.status(503).cacheControl(CacheControl.noStore()).build();
        }
    }
}
