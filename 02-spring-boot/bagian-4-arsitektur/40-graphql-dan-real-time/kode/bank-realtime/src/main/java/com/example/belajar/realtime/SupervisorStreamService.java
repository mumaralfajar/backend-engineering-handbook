package com.example.belajar.realtime;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Service
public class SupervisorStreamService {
    public record ApprovalNotification(String ticketId, String branchCode, String status, Instant timestamp) {
    }

    private final List<SseEmitter> emitters = new CopyOnWriteArrayList<>();
    private final Map<String, List<ApprovalNotification>> stompTopicLog = new ConcurrentHashMap<>();

    public SseEmitter subscribe() {
        SseEmitter emitter = new SseEmitter(30_000L);
        emitters.add(emitter);
        emitter.onCompletion(() -> emitters.remove(emitter));
        emitter.onTimeout(() -> emitters.remove(emitter));
        emitter.onError(ex -> emitters.remove(emitter));
        return emitter;
    }

    public ApprovalNotification broadcast(String ticketId, String branchCode, String status) {
        ApprovalNotification event = new ApprovalNotification(ticketId, branchCode, status, Instant.now());
        String topic = "/topic/approvals/" + branchCode;
        stompTopicLog.computeIfAbsent(topic, k -> new CopyOnWriteArrayList<>()).add(event);

        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event().name("approval-update").data(event));
            } catch (IOException ex) {
                emitters.remove(emitter);
            }
        }
        return event;
    }

    public List<ApprovalNotification> topicHistory(String branchCode) {
        return List.copyOf(stompTopicLog.getOrDefault("/topic/approvals/" + branchCode, List.of()));
    }
}
