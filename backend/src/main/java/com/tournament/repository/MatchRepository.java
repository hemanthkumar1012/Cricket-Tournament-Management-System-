package com.tournament.repository;

import com.tournament.entity.Match;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MatchRepository extends JpaRepository<Match, Long> {
    @Query("select m from Match m where m.cupName is null and m.status in "
            + "(com.tournament.entity.MatchStatus.COMPLETED, com.tournament.entity.MatchStatus.ABANDONED) "
            + "order by m.scheduledAt desc nulls last, m.id desc")
    java.util.List<Match> leagueResults();

    boolean existsByCupNameIgnoreCase(String cupName);

    @Query("""
        select count(m) from Match m
        where m.scheduledAt = :start and (:excluded is null or m.id <> :excluded)
          and m.status <> com.tournament.entity.MatchStatus.ABANDONED
          and (m.team1.id in :sides or m.team2.id in :sides or lower(trim(m.venue)) = lower(:venue))
        """)
    long countClashes(@Param("start") java.time.LocalDateTime start,
                      @Param("sides") java.util.List<Long> sides, @Param("venue") String venue,
                      @Param("excluded") Long excluded);

    default long countClashes(java.time.LocalDateTime start, java.util.List<Long> sides, String venue) {
        return countClashes(start, sides, venue, null);
    }

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select m from Match m where m.id = :id")
    Optional<Match> findForUpdate(@Param("id") Long id);
}
