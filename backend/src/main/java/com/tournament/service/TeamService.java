package com.tournament.service;

import com.tournament.dto.ApiDtos.*;
import com.tournament.entity.*;
import com.tournament.repository.*;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.data.domain.Sort;

@Service
public class TeamService {
    private final TeamRepository teams;
    private final PlayerRepository players;

    private final org.springframework.context.ApplicationEventPublisher events;

    public record TeamRegistered(Long id) {}

    public TeamService(TeamRepository teams, PlayerRepository players,
                       org.springframework.context.ApplicationEventPublisher events) {
        this.events = events;
        this.teams = teams;
        this.players = players;
    }

    @Transactional
    public TeamView create(TeamRequest request) {
        if (teams.findByNameIgnoreCase(request.name().trim()).isPresent()) {
            throw new IllegalStateException("A team with that name already exists");
        }
        Team team = teams.save(new Team(request.name().trim(), clean(request.shortName()), request.captain().trim()));
        events.publishEvent(new TeamRegistered(team.getId()));
        return view(team);
    }

    @Transactional(readOnly = true)
    public List<TeamView> findAll() {
        Map<Long, List<Player>> squads = players.findAll(Sort.by("id")).stream()
                .collect(Collectors.groupingBy(player -> player.getTeam().getId()));
        return teams.findAll(Sort.by("id")).stream()
                .map(team -> view(team, squads.getOrDefault(team.getId(), List.of()))).toList();
    }

    @Transactional(readOnly = true)
    public TeamView findById(Long id) {
        return view(requireTeam(id));
    }

    @Transactional
    public TeamView addSquad(Long teamId, SquadRequest request) {
        Team team = requireTeam(teamId);
        List<Player> additions = request.players().stream()
                .map(player -> new Player(player.name().strip(), player.role(), team)).toList();
        players.saveAll(additions);
        return view(team);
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

    Map<Long, TeamView> matchSquads(Team home, Team away) {
        var members = players.findByTeam_IdInOrderByIdAsc(List.of(home.getId(), away.getId())).stream()
                .collect(Collectors.groupingBy(player -> player.getTeam().getId()));
        return Map.of(home.getId(), view(home, members.getOrDefault(home.getId(), List.of())),
                away.getId(), view(away, members.getOrDefault(away.getId(), List.of())));
    }

    private TeamView view(Team team) {
        return view(team, players.findByTeam_IdOrderByIdAsc(team.getId()));
    }

    private TeamView view(Team team, List<Player> members) {
        List<PlayerView> roster = members.stream()
                .map(p -> new PlayerView(p.getId(), p.getName(), p.getRole()))
                .toList();
        return new TeamView(team.getId(), team.getName(), team.getShortName(), team.getCaptain(), roster);
    }

    private String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
