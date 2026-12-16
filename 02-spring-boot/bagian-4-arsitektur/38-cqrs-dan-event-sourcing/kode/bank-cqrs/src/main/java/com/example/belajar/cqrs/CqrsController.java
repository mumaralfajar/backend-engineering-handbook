package com.example.belajar.cqrs;

import com.example.belajar.cqrs.StatementCqrsService.PostMutationCommand;
import com.example.belajar.cqrs.StatementCqrsService.StatementView;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/cqrs")
public class CqrsController {
    private final StatementCqrsService cqrsService;

    public CqrsController(StatementCqrsService cqrsService) {
        this.cqrsService = cqrsService;
    }

    public record CommandAck(String eventId) {
    }

    @PostMapping("/mutations")
    public CommandAck postMutation(@RequestBody PostMutationCommand command) {
        return new CommandAck(cqrsService.handleCommand(command));
    }

    @GetMapping("/statements/{accountNumber}")
    public List<StatementView> getStatements(@PathVariable String accountNumber) {
        return cqrsService.queryStatements(accountNumber);
    }
}
