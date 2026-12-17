package com.example.belajar;

import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ai/cs")
public class CsAssistantController {

    private final CsAssistantRagService service;

    public CsAssistantController(CsAssistantRagService service) {
        this.service = service;
    }

    @PostMapping("/ask")
    public CsAssistantRagService.CsAnswer ask(@RequestBody Map<String, Object> req) {
        String question = String.valueOf(req.getOrDefault("question", ""));
        @SuppressWarnings("unchecked")
        List<Number> vecList = (List<Number>) req.getOrDefault("queryEmbedding", List.of(1.0, 0.0, 0.0));
        double[] vec = vecList.stream().mapToDouble(Number::doubleValue).toArray();
        return service.askCsAssistant(question, vec, 0.75);
    }
}
