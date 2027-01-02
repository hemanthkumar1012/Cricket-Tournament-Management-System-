package com.tournament;

import com.tournament.controller.MatchController;
import com.tournament.dto.ApiDtos.MatchView;
import com.tournament.entity.BallEvent;
import com.tournament.realtime.RealtimeEventService;
import com.tournament.service.MatchService;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MatchReplayTest {
    private final MatchService matches = mock(MatchService.class);
    private final RealtimeEventService streams = mock(RealtimeEventService.class);
    private final SseEmitter emitter = new SseEmitter();
    private final MatchController controller = new MatchController(matches, streams);

    @Test
    void catchesUpAfterALongGapWithoutReadingEveryMissedBall() {
        when(streams.openMatchStream(2L)).thenReturn(emitter);
        var current = mock(MatchView.class);
        when(current.nextSequence()).thenReturn(112L);
        when(matches.findById(2L)).thenReturn(current);
        controller.stream(2L, "4");
        verify(matches, never()).eventsAfter(anyLong(), anyLong());
        verify(streams).sendReplay(emitter, "snapshot", 111L, current);
    }

    @Test
    void resumesFromASnapshotWhenAnUndoLeavesAGap() {
        reconnectDuringDelivery();
        var current = mock(MatchView.class);
        when(current.nextSequence()).thenReturn(7L);
        when(matches.findById(2L)).thenReturn(current);
        controller.stream(2L, "4");
        verify(streams).sendReplay(emitter, "snapshot", 6L, current);
        verify(streams, never()).sendReplay(eq(emitter), eq("ball"), anyLong(), any());
    }

    private void reconnectDuringDelivery() {
        when(streams.openMatchStream(2L)).thenReturn(emitter);
        var ball = mock(BallEvent.class);
        when(ball.getSequence()).thenReturn(6L);
        when(matches.eventsAfter(2L, 4L)).thenReturn(List.of(ball));
    }

    @Test
    void neverSendsAnOldScoreWithANewerEventId() {
        reconnectDuringDelivery();
        var before = mock(MatchView.class);
        var after = mock(MatchView.class);
        when(before.nextSequence()).thenReturn(6L);
        when(after.nextSequence()).thenReturn(7L);
        when(matches.findById(2L)).thenReturn(before, after);
        assertSame(emitter, controller.stream(2L, "4"));
        verify(streams).sendReplay(emitter, "snapshot", 6L, after);
        verify(streams, never()).sendReplay(eq(emitter), anyString(), anyLong(), eq(before));
    }

    @Test
    void closesTheStreamIfTheRefreshedScoreCannotBeRead() {
        reconnectDuringDelivery();
        var before = mock(MatchView.class);
        when(before.nextSequence()).thenReturn(6L);
        when(matches.findById(2L)).thenReturn(before).thenThrow(new IllegalStateException());
        assertThrows(IllegalStateException.class, () -> controller.stream(2L, "4"));
        verify(streams).closeMatchStream(2L, emitter);
    }
}
