package com.tournament.controller;

import com.tournament.dto.ApiDtos.AdvanceRequest;
import com.tournament.dto.ApiDtos.CupRequest;
import com.tournament.service.CupService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/cups")
public class CupController {
    private final CupService cups;

    public CupController(CupService cups) {
        this.cups = cups;
    }

    @PostMapping
    public void create(@Valid @RequestBody CupRequest request) {
        cups.create(request);
    }

    @PostMapping("/advance")
    public void advance(@Valid @RequestBody AdvanceRequest request) {
        cups.advance(request);
    }
}
