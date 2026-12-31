package com.tournament.repository;

import com.tournament.entity.Innings;
import com.tournament.entity.MatchStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import java.util.List;
import java.util.Optional;

public interface InningsRepository extends JpaRepository<Innings, Long> {
    List<Innings> findByMatch_IdOrderByNumberAsc(Long matchId);
    @EntityGraph(attributePaths = "match")
    List<Innings> findByMatch_StatusAndMatch_CupNameIsNull(MatchStatus status);
    Optional<Innings> findByMatch_IdAndNumber(Long matchId, int number);
}
