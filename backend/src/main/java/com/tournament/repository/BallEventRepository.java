package com.tournament.repository;

import com.tournament.entity.BallEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import java.util.List;
import java.util.Optional;

public interface BallEventRepository extends JpaRepository<BallEvent, Long> {
    List<BallEvent> findAllByOrderByInnings_IdAscSequenceAsc();
    boolean existsByInnings_Id(Long inningsId);
    List<BallEvent> findByInnings_IdOrderBySequenceAsc(Long inningsId);
    List<BallEvent> findByMatchIdAndSequenceGreaterThanOrderBySequenceAsc(Long matchId, long sequence);
    @EntityGraph(attributePaths = {"striker", "nonStriker", "bowler", "playerOut"})
    List<BallEvent> findTop101ByMatchIdAndInnings_NumberAndSequenceLessThanOrderBySequenceDesc(
            Long matchId, int number, long before);
    @EntityGraph(attributePaths = {"striker", "nonStriker", "bowler", "playerOut"})
    List<BallEvent> findTop100ByMatchIdOrderBySequenceDesc(Long matchId);
    @EntityGraph(attributePaths = {"striker", "nonStriker", "bowler", "playerOut"})
    List<BallEvent> findByMatchIdAndInnings_NumberAndOverNumberOrderBySequenceDesc(
            Long matchId, int number, int overNumber);
    Optional<BallEvent> findTopByMatchIdOrderBySequenceDesc(Long matchId);
    Optional<BallEvent> findTopByInnings_IdOrderBySequenceDesc(Long inningsId);
}
