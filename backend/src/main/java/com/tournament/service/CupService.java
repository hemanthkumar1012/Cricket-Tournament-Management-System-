package com.tournament.service;

import com.tournament.dto.ApiDtos.AdvanceRequest;
import com.tournament.dto.ApiDtos.CupRequest;
import com.tournament.entity.Match;
import com.tournament.entity.MatchStatus;
import com.tournament.entity.Team;
import com.tournament.repository.MatchRepository;
import com.tournament.repository.PlayerRepository;
import com.tournament.repository.TeamRepository;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CupService {
    private final MatchRepository matches;
    private final TeamRepository teams;
    private final PlayerRepository players;

    public CupService(MatchRepository matches, TeamRepository teams, PlayerRepository players) {
        this.matches = matches;
        this.teams = teams;
        this.players = players;
    }

    @Transactional
    public void create(CupRequest request) {
        String name = request.name().strip();
        List<Long> ids = request.teamIds();
        if (!List.of(4, 8, 16).contains(ids.size()) || ids.stream().distinct().count() != ids.size()) {
            throw new IllegalArgumentException("Choose 4, 8 or 16 different teams.");
        }
        if (matches.existsByCupNameIgnoreCase(name)) {
            throw new IllegalArgumentException("A cup with this name already exists.");
        }
        List<Team> sides = ids.stream().map(id -> {
            Team team = teams.findById(id).orElseThrow(() -> new IllegalArgumentException("Team not found."));
            if (players.countByTeam_Id(id) < 2) {
                throw new IllegalArgumentException("Add at least two players to " + team.getName() + ".");
            }
            return team;
        }).toList();
        int count = sides.size() / 2;
        for (int i = 0; i < count; i++) {
            save(name, count + i, 1, sides.get(2 * i), sides.get(2 * i + 1),
                    request.venue(), request.start().plusMinutes((long) i * request.interval()), request.overs());
        }
    }

    @Transactional
    public void advance(AdvanceRequest request) {
        List<Long> ids = request.matchIds();
        if (ids.isEmpty() || ids.size() > 2 || ids.stream().distinct().count() != ids.size()
                || (request.expected() != null && request.expected().size() != ids.size())) {
            throw new IllegalArgumentException("Check the qualifying fixtures and their score versions.");
        }
        // Lock in ID order, then keep the left and right halves of the draw in seed order.
        List<Match> sources = request.matchIds().stream().sorted().map(id -> matches.findForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Match not found."))).toList();
        for (Match match : sources) {
            if (request.expected() != null &&
                    request.expected().get(ids.indexOf(match.getId())) != match.getNextSequence()) {
                throw new IllegalStateException("A qualifying score has changed. Refresh the draw before scheduling.");
            }
            if (match.getCupName() == null || match.getStatus() != MatchStatus.COMPLETED
                    || match.getAdvancedTo() != null) {
                throw new IllegalStateException("Refresh the draw and check the completed matches.");
            }
            if (match.getScheduledAt() == null || !request.start().isAfter(match.getScheduledAt())) {
                throw new IllegalArgumentException("Choose a time after the earlier fixtures.");
            }
        }
        List<Match> ordered = sources.stream().sorted(Comparator.comparing(Match::getCupSlot)).toList();
        Match first = ordered.getFirst();
        int slot = first.getCupSlot();
        Match next;
        if (ordered.size() == 1) {
            if (first.getWinner() != null) throw new IllegalArgumentException("Only a tie can be replayed.");
            next = save(first.getCupName(), slot, first.getCupAttempt() + 1, first.getTeam1(), first.getTeam2(),
                    request.venue(), request.start(), first.getOversPerInnings());
        } else {
            Match second = ordered.getLast();
            // The final is slot 1. Slots 2n and 2n + 1 feed slot n.
            if (slot % 2 != 0 || second.getCupSlot() != slot + 1
                    || !first.getCupName().equals(second.getCupName())
                    || first.getOversPerInnings() != second.getOversPerInnings()
                    || first.getWinner() == null || second.getWinner() == null
                    || first.getWinner().getId().equals(second.getWinner().getId())) {
                throw new IllegalArgumentException("Choose the two winners from the same part of the draw.");
            }
            next = save(first.getCupName(), slot / 2, 1, first.getWinner(), second.getWinner(),
                    request.venue(), request.start(), first.getOversPerInnings());
        }
        sources.forEach(match -> match.setAdvancedTo(next.getId()));
    }

    private Match save(String name, int slot, int attempt, Team home, Team away,
                       String venue, LocalDateTime start, int overs) {
        if (matches.countClashes(start, List.of(home.getId(), away.getId()), venue.strip()) > 0) {
            throw new IllegalArgumentException("A team or the ground is already booked for this start time.");
        }
        Match fixture = new Match();
        fixture.assignCup(name, slot, attempt);
        fixture.setTeam1(home);
        fixture.setTeam2(away);
        fixture.setVenue(venue.strip());
        fixture.setScheduledAt(start);
        fixture.setOversPerInnings(overs);
        return matches.save(fixture);
    }
}
