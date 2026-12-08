package com.example.belajar.pipeline.latihan3;

import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

@Aspect
@Component
@Order(1)
public class OuterAspect {

    private final Journal journal;

    public OuterAspect(Journal journal) {
        this.journal = journal;
    }

    @Around("@annotation(com.example.belajar.pipeline.latihan3.Traced)")
    public Object around(ProceedingJoinPoint joinPoint) throws Throwable {
        journal.add("outer masuk");
        try {
            return joinPoint.proceed();
        } finally {
            journal.add("outer keluar");
        }
    }
}
