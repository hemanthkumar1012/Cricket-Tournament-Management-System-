package com.tournament.repository;

import com.tournament.entity.Player;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PlayerRepository extends JpaRepository<Player, Long> {
    List<Player> findByTeam_IdOrderByIdAsc(Long teamId);
    List<Player> findByTeam_IdInOrderByIdAsc(List<Long> teamIds);
    long countByTeam_Id(Long teamId);
}
