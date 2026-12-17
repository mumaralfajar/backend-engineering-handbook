package com.example.belajar;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/ai/cs")
public class CsAssistantController {

    public record CsAskRequest(@NotBlank String question, List<Double> queryEmbedding) {}

    private final CsAssistantRagService service;

    public CsAssistantController(CsAssistantRagService service) {
        this.service = service;
    }

    @PostMapping("/ask")
    public CsAssistantRagService.CsAnswer ask(@Valid @RequestBody CsAskRequest req) {
        List<Double> vecList = req.queryEmbedding() == null || req.queryEmbedding().isEmpty()
                ? List.of(1.0, 0.0, 0.0)
                : req.queryEmbedding();
        double[] vec = vecList.stream().mapToDouble(Double::doubleValue).toArray();
        return service.askCsAssistant(req.question(), vec, 0.75);
    }
}
