package com.tournament.realtime;

import java.io.IOException;
import org.junit.jupiter.api.Test;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;

class RealtimeEventServiceTest {
    @Test
    void skipTheLeagueQueryWhenNobodyIsWatching() {
        var stream = new RealtimeEventService();
        var calls = new java.util.concurrent.atomic.AtomicInteger();
        stream.publishStandings(calls::incrementAndGet);
        var first = stream.openStandingsStream();
        var second = stream.openStandingsStream();
        stream.publishStandings(calls::incrementAndGet);
        stream.closeStandingsStream(first);
        stream.closeStandingsStream(second);
        stream.publishStandings(calls::incrementAndGet);
        org.junit.jupiter.api.Assertions.assertEquals(1, calls.get());
    }

    @Test
    void aDisconnectedViewerCannotDispatchAnErrorToTheScorer() {
        SseEmitter closed = new SseEmitter() {
            @Override
            public void send(SseEventBuilder event) throws IOException {
                throw new IOException("Viewer closed the tab");
            }

            @Override
            public void completeWithError(Throwable error) {
                throw new IllegalStateException("The container has already ended the request");
            }
        };
        var stream = new RealtimeEventService();
        assertDoesNotThrow(() -> stream.sendReplay(closed, "undo", 7, "Updated score"));
    }
}
