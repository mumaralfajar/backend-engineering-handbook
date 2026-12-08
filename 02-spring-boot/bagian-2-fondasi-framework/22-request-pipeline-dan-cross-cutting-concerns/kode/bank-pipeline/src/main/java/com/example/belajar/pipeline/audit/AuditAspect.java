package com.example.belajar.pipeline.audit;

import java.time.Duration;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

@Aspect
@Component
@Order(100)
public class AuditAspect {

    private static final Logger log = LoggerFactory.getLogger(AuditAspect.class);

    @Around("@annotation(audited)")
    public Object audit(ProceedingJoinPoint joinPoint, Audited audited) throws Throwable {
        long start = System.nanoTime();
        String outcome = "FAILED";
        log.debug("pipeline: aspect masuk");
        try {
            Object result = joinPoint.proceed();
            outcome = "SUCCESS";
            return result; // lupa mengembalikan hasil membuat pemanggil menerima null
        } finally {
            log.debug("pipeline: aspect keluar");
            log.atInfo()
                    .addKeyValue("auditAction", audited.value())
                    .addKeyValue("outcome", outcome)
                    .addKeyValue("durationMs", Duration.ofNanos(System.nanoTime() - start).toMillis())
                    .log("Audit operasi");
        }
    }
}
