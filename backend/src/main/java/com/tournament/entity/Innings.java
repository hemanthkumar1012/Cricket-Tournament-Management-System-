package com.tournament.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "innings", uniqueConstraints = @UniqueConstraint(name = "uk_innings_match_number", columnNames = {"match_id", "innings_number"}))
public class Innings {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "match_id", nullable = false)
    private Match match;

    @Column(name = "innings_number", nullable = false)
    private int number;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "batting_team_id", nullable = false)
    private Team battingTeam;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "bowling_team_id", nullable = false)
    private Team bowlingTeam;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "current_striker_id")
    private Player currentStriker;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "current_non_striker_id")
    private Player currentNonStriker;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "current_bowler_id")
    private Player currentBowler;

    @Column(nullable = false)
    private int runs;

    @Column(nullable = false)
    private int wickets;

    @Column(name = "legal_balls", nullable = false)
    private int legalBalls;

    @Column(nullable = false)
    private int extras;

    private Integer target;

    @Column(nullable = false)
    private boolean completed;

    public Innings() {}

    public Long getId() { return id; }
    public Match getMatch() { return match; }
    public void setMatch(Match match) { this.match = match; }
    public int getNumber() { return number; }
    public void setNumber(int number) { this.number = number; }
    public Team getBattingTeam() { return battingTeam; }
    public void setBattingTeam(Team battingTeam) { this.battingTeam = battingTeam; }
    public Team getBowlingTeam() { return bowlingTeam; }
    public void setBowlingTeam(Team bowlingTeam) { this.bowlingTeam = bowlingTeam; }
    public Player getCurrentStriker() { return currentStriker; }
    public void setCurrentStriker(Player currentStriker) { this.currentStriker = currentStriker; }
    public Player getCurrentNonStriker() { return currentNonStriker; }
    public void setCurrentNonStriker(Player currentNonStriker) { this.currentNonStriker = currentNonStriker; }
    public Player getCurrentBowler() { return currentBowler; }
    public void setCurrentBowler(Player currentBowler) { this.currentBowler = currentBowler; }
    @Column(name = "wicket_limit")
    private Integer wicketLimit;

    public Integer getWicketLimit() { return wicketLimit; }
    public void setWicketLimit(int limit) { wicketLimit = limit; }

    public int getRuns() { return runs; }
    public void setRuns(int runs) { this.runs = runs; }
    public int getWickets() { return wickets; }
    public void setWickets(int wickets) { this.wickets = wickets; }
    public int getLegalBalls() { return legalBalls; }
    public void setLegalBalls(int legalBalls) { this.legalBalls = legalBalls; }
    public int getExtras() { return extras; }
    public void setExtras(int extras) { this.extras = extras; }
    public Integer getTarget() { return target; }
    public void setTarget(Integer target) { this.target = target; }
    public boolean isCompleted() { return completed; }
    public void setCompleted(boolean completed) { this.completed = completed; }
}
