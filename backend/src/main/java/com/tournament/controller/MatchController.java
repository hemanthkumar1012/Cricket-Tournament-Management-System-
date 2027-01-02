package com.tournament.controller;

import com.tournament.dto.ApiDtos.*;
import com.tournament.entity.BallEvent;
import com.tournament.entity.ExtraType;
import com.tournament.realtime.RealtimeEventService;
import com.tournament.service.MatchService;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import java.util.List;

@RestController
@RequestMapping("/api/matches")
public class MatchController {
    private final MatchService matches;
    private final RealtimeEventService realtime;

    public MatchController(MatchService matches, RealtimeEventService realtime) {
        this.matches = matches;
        this.realtime = realtime;
    }

    @GetMapping
    public List<MatchView> getMatches() { return matches.findAll(); }

    @GetMapping("/{id}")
    public MatchView getMatch(@PathVariable Long id) { return matches.findById(id); }

    @GetMapping("/{id}/revision")
    public org.springframework.http.ResponseEntity<ScoreRevision> revision(@PathVariable Long id) {
        return org.springframework.http.ResponseEntity.ok()
                .cacheControl(org.springframework.http.CacheControl.noStore()).body(matches.revision(id));
    }

    @PostMapping
    public MatchView createMatch(@Valid @RequestBody MatchRequest request) { return matches.create(request); }

    @PutMapping("/{id}/schedule")
    public MatchView reschedule(@PathVariable Long id, @RequestParam Long expected,
                                @Valid @RequestBody ScheduleRequest request) {
        return matches.reschedule(id, request, expected);
    }

    @PostMapping("/{id}/washout")
    public MatchView recordWashout(@PathVariable Long id, @RequestParam Long expected) {
        return matches.recordWashout(id, expected);
    }

    @PostMapping("/{id}/toss")
    public MatchView saveToss(@PathVariable Long id, @Valid @RequestBody TossRequest request,
            @RequestParam(required = false) Long expected) {
        return matches.saveToss(id, request, expected);
    }

    @PostMapping("/{id}/start")
    public MatchView startMatch(@PathVariable Long id, @Valid @RequestBody StartMatchRequest request,
            @RequestParam(required = false) Long expected) {
        return matches.start(id, request, expected);
    }

    @PostMapping("/{id}/balls")
    public MatchView recordBall(@PathVariable Long id, @Valid @RequestBody BallRequest request,
                                @RequestParam(required = false) Long expected) {
        return matches.recordBall(id, request, expected);
    }

    @DeleteMapping("/{id}/balls/last")
    public MatchView undoLastBall(@PathVariable Long id, @RequestParam(required = false) Long expected) {
        return matches.undoLastBall(id, expected);
    }

    @GetMapping("/{id}/commentary")
    public CommentaryView commentary(@PathVariable Long id, @RequestParam(required = false) Integer innings,
                                     @RequestParam(required = false) Integer over,
                                     @RequestParam(required = false) Long before) {
        return matches.commentary(id, innings, over, before);
    }

    @GetMapping(value = "/{id}/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(@PathVariable Long id,
                             @RequestHeader(value = "Last-Event-ID", required = false) String lastEventId) {
        SseEmitter emitter = realtime.openMatchStream(id);
        MatchView snapshot;
        try {
            snapshot = matches.findById(id);
        } catch (RuntimeException error) {
            realtime.closeMatchStream(id, emitter);
            throw error;
        }
        long lastSequence = parseSequence(lastEventId);
        // A full scorecard is sent with every event. Resume from one snapshot after a long gap.
        if (lastSequence > 0 && (lastSequence >= snapshot.nextSequence() - 1
                || snapshot.nextSequence() - 1 - lastSequence > 6)) {
            realtime.sendReplay(emitter, "snapshot", snapshot.nextSequence() - 1, snapshot);
            return emitter;
        }
        if (lastSequence > 0) {
            List<BallEvent> missed;
            try {
                missed = matches.eventsAfter(id, lastSequence);
            } catch (RuntimeException error) {
                realtime.closeMatchStream(id, emitter);
                throw error;
            }
            // The database may have advanced between reading the snapshot and loading the replay.
            if (!missed.isEmpty() && missed.getLast().getSequence() >= snapshot.nextSequence()) {
                try {
                    snapshot = matches.findById(id);
                } catch (RuntimeException error) {
                    realtime.closeMatchStream(id, emitter);
                    throw error;
                }
                realtime.sendReplay(emitter, "snapshot", snapshot.nextSequence() - 1, snapshot);
                return emitter;
            }
            // An undo or a change in the match setup can leave a gap in delivery numbers.
            if (missed.size() != snapshot.nextSequence() - 1 - lastSequence) {
                realtime.sendReplay(emitter, "snapshot", snapshot.nextSequence() - 1, snapshot);
                return emitter;
            }
            for (BallEvent ball : missed) {
                boolean latest = ball.getSequence() == snapshot.nextSequence() - 1;
                String type = latest && snapshot.status() == com.tournament.entity.MatchStatus.COMPLETED ? "match_complete"
                        : latest && snapshot.status() == com.tournament.entity.MatchStatus.INNINGS_BREAK ? "innings_complete"
                        : ball.isWicket() ? "wicket"
                        : ball.getExtraType() != ExtraType.WIDE && ball.getExtraType() != ExtraType.NO_BALL && ball.getBallInOver() == 6
                            ? "over_complete" : "ball";
                realtime.sendReplay(emitter, type, ball.getSequence(), snapshot);
            }
            if (missed.isEmpty()) {
                realtime.sendReplay(emitter, "snapshot", snapshot.nextSequence() - 1, snapshot);
            }
        } else {
            realtime.sendReplay(emitter, "snapshot", snapshot.nextSequence() - 1, snapshot);
        }
        return emitter;
    }

    private long parseSequence(String value) {
        if (value == null || value.isBlank()) return 0;
        try { return Math.max(0, Long.parseLong(value)); }
        catch (NumberFormatException ignored) { return 0; }
    }
}
