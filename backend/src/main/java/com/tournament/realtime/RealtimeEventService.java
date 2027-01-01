package com.tournament.realtime;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import java.io.IOException;
import java.util.Set;
import java.util.concurrent.*;

@Service
public class RealtimeEventService {
    private final ConcurrentMap<Long, CopyOnWriteArraySet<SseEmitter>> matchEmitters = new ConcurrentHashMap<>();
    private final CopyOnWriteArraySet<SseEmitter> standingsEmitters = new CopyOnWriteArraySet<>();

    public SseEmitter openMatchStream(Long matchId) {
        SseEmitter emitter = new SseEmitter(0L);
        matchEmitters.compute(matchId, (id, current) -> {
            var subscribers = current == null ? new CopyOnWriteArraySet<SseEmitter>() : current;
            subscribers.add(emitter);
            return subscribers;
        });
        Runnable remove = () -> removeMatch(matchId, emitter);
        emitter.onCompletion(remove);
        emitter.onTimeout(remove);
        emitter.onError(error -> remove.run());
        return emitter;
    }

    public void closeMatchStream(Long matchId, SseEmitter emitter) {
        removeMatch(matchId, emitter);
        emitter.complete();
    }

    public SseEmitter openStandingsStream() {
        SseEmitter emitter = new SseEmitter(0L);
        standingsEmitters.add(emitter);
        Runnable remove = () -> standingsEmitters.remove(emitter);
        emitter.onCompletion(remove);
        emitter.onTimeout(remove);
        emitter.onError(error -> remove.run());
        return emitter;
    }

    public void sendReplay(SseEmitter emitter, String eventType, long sequence, Object payload) {
        if (!send(emitter, eventType, sequence, payload)) {
            standingsEmitters.remove(emitter);
            discard(emitter);
        }
    }

    public void publishMatch(Long matchId, String eventType, long sequence, Object payload) {
        Set<SseEmitter> subscribers = matchEmitters.get(matchId);
        if (subscribers == null) return;
        subscribers.forEach(emitter -> {
            if (!send(emitter, eventType, sequence, payload)) removeMatch(matchId, emitter);
        });
    }

    public void closeStandingsStream(SseEmitter emitter) {
        standingsEmitters.remove(emitter);
        emitter.complete();
    }

    public void publishStandings(java.util.function.Supplier<?> snapshot) {
        if (standingsEmitters.isEmpty()) return;
        Object payload = snapshot.get();
        long id = System.currentTimeMillis();
        standingsEmitters.forEach(emitter -> {
            if (!send(emitter, "standings", id, payload)) standingsEmitters.remove(emitter);
        });
    }

    @Scheduled(fixedRate = 20000)
    public void heartbeat() {
        matchEmitters.forEach((matchId, subscribers) ->
                subscribers.forEach(emitter -> heartbeat(emitter, () -> removeMatch(matchId, emitter))));
        standingsEmitters.forEach(emitter -> heartbeat(emitter, () -> standingsEmitters.remove(emitter)));
    }

    private void heartbeat(SseEmitter emitter, Runnable remove) {
        try {
            emitter.send(SseEmitter.event().comment("heartbeat"));
        } catch (IOException | IllegalStateException exception) {
            remove.run();
        }
    }

    private boolean send(SseEmitter emitter, String eventType, long sequence, Object payload) {
        try {
            SseEmitter.SseEventBuilder event = SseEmitter.event().name(eventType).data(payload);
            if (sequence > 0) event.id(Long.toString(sequence));
            emitter.send(event);
            return true;
        } catch (IOException | IllegalStateException exception) {
            // The container owns completion after a failed write. Dispatching again
            // can report an error to the scorer after the delivery has committed.
            return false;
        }
    }

    private void discard(SseEmitter emitter) {
        matchEmitters.forEach((id, subscribers) -> {
            if (subscribers.contains(emitter)) removeMatch(id, emitter);
        });
    }

    private void removeMatch(Long matchId, SseEmitter emitter) {
        matchEmitters.computeIfPresent(matchId, (id, subscribers) -> {
            subscribers.remove(emitter);
            return subscribers.isEmpty() ? null : subscribers;
        });
    }
}
