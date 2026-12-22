package com.tournament.realtime;

import java.io.IOException;
import org.junit.jupiter.api.Test;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;

class RealtimeEventServiceTest {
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
