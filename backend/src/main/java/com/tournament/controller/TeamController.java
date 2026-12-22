package com.tournament.controller;

import com.tournament.dto.ApiDtos.*;
import com.tournament.service.TeamService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/teams")
public class TeamController {
    private final TeamService teams;

    public TeamController(TeamService teams) { this.teams = teams; }

    @GetMapping
    public List<TeamView> getTeams() { return teams.findAll(); }

    @GetMapping("/{id}")
    public TeamView getTeam(@PathVariable Long id) { return teams.findById(id); }

    @PostMapping
    public TeamView createTeam(@Valid @RequestBody TeamRequest request) { return teams.create(request); }

    @PostMapping("/{id}/players/batch")
    public TeamView addSquad(@PathVariable Long id, @Valid @RequestBody SquadRequest request) {
        return teams.addSquad(id, request);
    }

    @PostMapping("/{id}/players")
    public PlayerView addPlayer(@PathVariable Long id, @Valid @RequestBody PlayerRequest request) {
        return teams.addPlayer(id, request);
    }
}
