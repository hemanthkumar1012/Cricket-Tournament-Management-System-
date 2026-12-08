package com.tournament.repository;

import com.tournament.entity.Innings;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface InningsRepository extends JpaRepository<Innings, Long> {
    List<Innings> findByMatch_IdOrderByNumberAsc(Long matchId);
    Optional<Innings> findByMatch_IdAndNumber(Long matchId, int number);
}
