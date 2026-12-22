package com.tournament.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "matches")
public class Match {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "team1_id", nullable = false)
    private Team team1;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "team2_id", nullable = false)
    private Team team2;
    @Column(length = 180)
    private String venue;
    @Column(name = "scheduled_at")
    private LocalDateTime scheduledAt;
    @Column(name = "overs_per_innings", nullable = false)
    private int oversPerInnings = 20;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "toss_winner_id")
    private Team tossWinner;
    @Enumerated(EnumType.STRING)
    @Column(name = "toss_decision", length = 8)
    private TossDecision tossDecision;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private MatchStatus status = MatchStatus.SCHEDULED;
    @Column(name = "current_innings")
    private Integer currentInnings = 0;
    @Column(length = 180)
    private String result;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "winner_id")
    private Team winner;
    @Column(name = "next_sequence", nullable = false)
    private long nextSequence = 1L;

    @Column(name = "cup_name", length = 80)
    private String cupName;
    @Column(name = "cup_slot")
    private Integer cupSlot;
    @Column(name = "cup_attempt")
    private Integer cupAttempt;
    @Column(name = "advanced_to")
    private Long advancedTo;

    public void assignCup(String name, int slot, int attempt) {
        cupName = name;
        cupSlot = slot;
        cupAttempt = attempt;
    }

    public String getCupName() { return cupName; }
    public Integer getCupSlot() { return cupSlot; }
    public Integer getCupAttempt() { return cupAttempt; }
    public Long getAdvancedTo() { return advancedTo; }
    public void setAdvancedTo(Long id) { advancedTo = id; }

    public Match() {}
    public Long getId() { return id; }
    public Team getTeam1() { return team1; }
    public void setTeam1(Team team1) { this.team1 = team1; }
    public Team getTeam2() { return team2; }
    public void setTeam2(Team team2) { this.team2 = team2; }
    public String getVenue() { return venue; }
    public void setVenue(String venue) { this.venue = venue; }
    public LocalDateTime getScheduledAt() { return scheduledAt; }
    public void setScheduledAt(LocalDateTime scheduledAt) { this.scheduledAt = scheduledAt; }
    public int getOversPerInnings() { return oversPerInnings; }
    public void setOversPerInnings(int oversPerInnings) { this.oversPerInnings = oversPerInnings; }
    public Team getTossWinner() { return tossWinner; }
    public void setTossWinner(Team tossWinner) { this.tossWinner = tossWinner; }
    public TossDecision getTossDecision() { return tossDecision; }
    public void setTossDecision(TossDecision tossDecision) { this.tossDecision = tossDecision; }
    public MatchStatus getStatus() { return status; }
    public void setStatus(MatchStatus status) { this.status = status; }
    public Integer getCurrentInnings() { return currentInnings; }
    public void setCurrentInnings(Integer currentInnings) { this.currentInnings = currentInnings; }
    public String getResult() { return result; }
    public void setResult(String result) { this.result = result; }
    public Team getWinner() { return winner; }
    public void setWinner(Team winner) { this.winner = winner; }
    public long getNextSequence() { return nextSequence; }
    public void setNextSequence(long nextSequence) { this.nextSequence = nextSequence; }
}
