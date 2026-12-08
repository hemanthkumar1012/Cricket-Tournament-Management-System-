package com.tournament.service;

import com.tournament.dto.ApiDtos.*;
import com.tournament.entity.*;
import com.tournament.repository.*;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@Service
public class TeamService {
    private final TeamRepository teams;
    private final PlayerRepository players;

    public TeamService(TeamRepository teams, PlayerRepository players) {
        this.teams = teams;
        this.players = players;
    }

    @Transactional
    public TeamView create(TeamRequest request) {
        if (teams.findByNameIgnoreCase(request.name().trim()).isPresent()) {
            throw new IllegalStateException("A team with that name already exists");
        }
        Team team = teams.save(new Team(request.name().trim(), clean(request.shortName()), request.captain().trim()));
        return view(team);
    }

    @Transactional(readOnly = true)
    public List<TeamView> findAll() {
        return teams.findAll().stream().map(this::view).toList();
    }

    @Transactional(readOnly = true)
    public TeamView findById(Long id) {
        return view(requireTeam(id));
    }

    @Transactional
    public PlayerView addPlayer(Long teamId, PlayerRequest request) {
        Team team = requireTeam(teamId);
        Player player = players.save(new Player(request.name().trim(), request.role(), team));
        return new PlayerView(player.getId(), player.getName(), player.getRole());
    }

    @Transactional(readOnly = true)
    public Team requireTeam(Long id) {
        return teams.findById(id).orElseThrow(() -> new EntityNotFoundException("Team " + id + " was not found"));
    }

    @Transactional(readOnly = true)
    public Player requirePlayer(Long id) {
        return players.findById(id).orElseThrow(() -> new EntityNotFoundException("Player " + id + " was not found"));
    }

    @Transactional(readOnly = true)
    public List<Player> playersForTeam(Long teamId) {
        return players.findByTeam_IdOrderByIdAsc(teamId);
    }

    private TeamView view(Team team) {
        List<PlayerView> roster = players.findByTeam_IdOrderByIdAsc(team.getId()).stream()
                .map(p -> new PlayerView(p.getId(), p.getName(), p.getRole()))
                .toList();
        return new TeamView(team.getId(), team.getName(), team.getShortName(), team.getCaptain(), roster);
    }

    private String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
