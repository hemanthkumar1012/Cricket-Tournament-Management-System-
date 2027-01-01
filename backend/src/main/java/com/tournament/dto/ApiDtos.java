package com.tournament.dto;

import com.tournament.entity.*;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;

public final class ApiDtos {
    private ApiDtos() {}

    public record LoginRequest(@NotBlank String username, @NotBlank String password) {}
    public record LoginResponse(String token, String tokenType, long expiresInSeconds) {}

    public record TeamRequest(@NotBlank @Size(max = 120) String name,
                              @Size(max = 12) String shortName,
                              @NotBlank @Size(max = 120) String captain) {}
    public record PlayerRequest(@NotBlank @Size(max = 120) String name, @NotNull PlayerRole role) {}
    public record SquadRequest(@NotEmpty @Size(max = 50) List<@NotNull @jakarta.validation.Valid PlayerRequest> players) {}
    public record PlayerView(Long id, String name, PlayerRole role) {}
    public record TeamView(Long id, String name, String shortName, String captain, List<PlayerView> players) {}

    public record MatchRequest(@NotNull Long team1Id, @NotNull Long team2Id,
                               @Size(max = 180) String venue, LocalDateTime scheduledAt,
                               @NotNull @Min(1) @Max(50) Integer oversPerInnings) {}
    public record ScheduleRequest(@NotBlank @Size(max = 180) String venue, @NotNull LocalDateTime scheduledAt,
                                  @Min(1) @Max(50) Integer oversPerInnings) {
        public ScheduleRequest(String venue, LocalDateTime scheduledAt) {
            this(venue, scheduledAt, null);
        }
    }
    public record CupRequest(@NotBlank @Size(max = 80) String name,
                             @NotNull @Size(min = 4, max = 16) List<@NotNull Long> teamIds,
                             @NotBlank @Size(max = 180) String venue, @NotNull LocalDateTime start,
                             @Min(1) @Max(50) int overs, @Min(1) @Max(1440) int interval) {}
    public record AdvanceRequest(@NotNull @Size(min = 1, max = 2) List<@NotNull Long> matchIds,
                                 @NotBlank @Size(max = 180) String venue, @NotNull LocalDateTime start,
                                 @Size(max = 2) List<@NotNull @Positive Long> expected) {
        public AdvanceRequest(List<Long> matchIds, String venue, LocalDateTime start) {
            this(matchIds, venue, start, null);
        }
    }
    public record TossRequest(@NotNull Long winnerTeamId, @NotNull TossDecision decision) {}
    public record StartMatchRequest(@NotNull Long strikerId, @NotNull Long nonStrikerId, @NotNull Long bowlerId) {}

    public record BallRequest(@NotNull Long strikerId, @NotNull Long nonStrikerId, @NotNull Long bowlerId,
                              @Min(0) @Max(6) int runsOffBat,
                              @NotNull ExtraType extraType, @Min(0) @Max(100) int extraRuns,
                              boolean wicket, DismissalType dismissalType, Long playerOutId,
                              @Size(max = 240) String commentary) {}

    public record BattingLine(Long playerId, String player, int runs, int balls, int fours, int sixes,
                              double strikeRate, String howOut, boolean onStrike, int dotsFaced,
                              int singles, int twos, int threes) {}
    public record BowlingLine(Long playerId, String player, String overs, int maidens, int runs,
                              int wickets, double economy, int legalBalls,
                              int dotBalls, int wides, int noBalls, int boundaryRuns,
                              int wideRuns, int noBallExtras) {}
    public record FallOfWicket(int wicket, int score, String overs, String batter, int overNumber, long sequence) {}
    public record InningsView(Long id, int number, TeamView battingTeam, TeamView bowlingTeam,
                              int runs, int wickets, String overs, int legalBalls, int extras,
                              double currentRunRate, Double requiredRunRate, Integer runsNeeded,
                              Integer ballsLeft, int partnershipRuns, int partnershipBalls,
                              List<BattingLine> battingCard, List<BowlingLine> bowlingCard,
                              List<FallOfWicket> fallOfWickets, List<String> lastBalls,
                              Long strikerId, String striker, Long nonStrikerId, String nonStriker,
                              Long bowlerId, String bowler, boolean completed, Integer target, Long previousBowler,
                              java.util.Map<ExtraType, Integer> extrasByType,
                              List<com.tournament.scoring.ScoringEngine.OverScore> overScores,
                              List<com.tournament.scoring.ScoringEngine.Partnership> partnerships,
                              int wicketLimit) {}
    public record BallView(long sequence, int overNumber, int ballInOver, String striker,
                           String nonStriker, String bowler, int runsOffBat, ExtraType extraType,
                           int extraRuns, boolean wicket, DismissalType dismissalType,
                           String playerOut, String commentary, Instant createdAt, String label,
                           Long strikerId, Long nonStrikerId, Long bowlerId) {}
    public record ScoreRevision(long nextSequence, Long advancedTo) {}
    public record MatchView(Long id, TeamView team1, TeamView team2, String venue,
                            LocalDateTime scheduledAt, int oversPerInnings, TeamView tossWinner,
                            TossDecision tossDecision, MatchStatus status, Integer currentInnings,
                            String result, TeamView winner, List<InningsView> innings, String cupName, Integer cupSlot,
                            Integer cupAttempt, Long advancedTo, long nextSequence) {}
    public record CommentaryView(List<BallView> events, boolean hasMore) {}
    public record LeagueResult(Long matchId, String outcome, Long opponentId, String opponent, String result) {}

    public record StandingsRow(Long teamId, String team, int played, int won, int lost,
                               int tiedNoResult, int points, double netRunRate,
                               long scored, long faced, long conceded, long bowled, int tied, int noResult,
                               List<LeagueResult> form, String shortName, long unusedBalls,
                               int battedFirst, int defended, int chased, int chaseWins,
                               long extrasReceived, long extrasGiven, long wicketsLost, long wicketsTaken,
                               int tossWins, int winsAfterToss, long unusedBowlingBalls) {}
}
