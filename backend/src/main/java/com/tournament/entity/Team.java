package com.tournament.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "teams")
public class Team {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "team_name", nullable = false, unique = true, length = 120)
    private String name;

    @Column(name = "short_name", length = 12)
    private String shortName;

    @Column(nullable = false, length = 120)
    private String captain;

    public Team() {}

    public Team(String name, String shortName, String captain) {
        this.name = name;
        this.shortName = shortName;
        this.captain = captain;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getShortName() { return shortName; }
    public void setShortName(String shortName) { this.shortName = shortName; }
    public String getCaptain() { return captain; }
    public void setCaptain(String captain) { this.captain = captain; }
}
