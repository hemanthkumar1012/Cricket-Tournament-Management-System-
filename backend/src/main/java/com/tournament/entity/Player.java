package com.tournament.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "players", indexes = @Index(name = "idx_players_team", columnList = "team_id"))
public class Player {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "player_role", nullable = false, length = 24)
    private PlayerRole role;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "team_id", nullable = false)
    private Team team;

    public Player() {}

    public Player(String name, PlayerRole role, Team team) {
        this.name = name;
        this.role = role;
        this.team = team;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public PlayerRole getRole() { return role; }
    public void setRole(PlayerRole role) { this.role = role; }
    public Team getTeam() { return team; }
    public void setTeam(Team team) { this.team = team; }
}
