package com.example.belajar;

import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.stereotype.Component;

import java.util.List;

// Adapter offline untuk ChatModel Spring AI agar modul dan test berjalan deterministik tanpa API key/Ollama.
// Di production, ganti bean ini dengan spring-ai-starter-model-ollama atau provider lain.
@Component
public class SimulatedBankChatModel implements ChatModel {

    @Override
    public ChatResponse call(Prompt prompt) {
        String text = prompt.getContents();
        int idx = text.indexOf("CONTEXT:");
        String answer = idx >= 0
                ? text.substring(idx + "CONTEXT:".length()).trim()
                : text;
        return new ChatResponse(List.of(new Generation(new AssistantMessage(answer))));
    }
}
