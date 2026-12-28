package com.tournament.controller;

import com.tournament.dto.ApiDtos.StandingsRow;
import com.tournament.realtime.RealtimeEventService;
import com.tournament.service.StandingsService;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import java.util.List;

@RestController
@RequestMapping("/api/standings")
public class StandingsController {
    private final StandingsService standings;
    private final RealtimeEventService realtime;

    public StandingsController(StandingsService standings, RealtimeEventService realtime) {
        this.standings = standings;
        this.realtime = realtime;
    }

    @org.springframework.transaction.event.TransactionalEventListener
    public void teamRegistered(com.tournament.service.TeamService.TeamRegistered event) {
        realtime.publishStandings(standings::calculate);
    }

    @GetMapping
    public List<StandingsRow> getStandings() { return standings.calculate(); }

    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream() {
        SseEmitter emitter = realtime.openStandingsStream();
        try {
            realtime.sendReplay(emitter, "standings", 0, standings.calculate());
        } catch (RuntimeException error) {
            realtime.closeStandingsStream(emitter);
            throw error;
        }
        return emitter;
    }
}
