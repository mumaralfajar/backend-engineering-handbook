package com.example.belajar.jobs;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/eod")
public class KenariEodController {
    private final KenariEodJobService eodService;

    public KenariEodController(KenariEodJobService eodService) {
        this.eodService = eodService;
    }

    @PostMapping("/run")
    public KenariEodJobService.EodRunResult runEod(
            @RequestHeader(value = "X-Worker-Id", defaultValue = "pod-1") String workerId,
            @RequestParam(defaultValue = "false") boolean rollDate
    ) {
        return eodService.runEod(workerId, rollDate);
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        return Map.of(
                "businessDate", eodService.getBusinessDate().toString(),
                "accrualRecords", eodService.getAccrualCount(),
                "dlqCount", eodService.getDlq().size()
        );
    }

    @ExceptionHandler(IllegalStateException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public ProblemDetail handleLockContention(IllegalStateException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, ex.getMessage());
        pd.setTitle("Konflik lock EOD");
        return pd;
    }
}
