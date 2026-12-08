package com.example.belajar.pipeline.latihan3;

import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

@Aspect
@Component
@Order(2)
public class InnerAspect {

    private final Journal journal;

    public InnerAspect(Journal journal) {
        this.journal = journal;
    }

    @Around("@annotation(com.example.belajar.pipeline.latihan3.Traced)")
    public Object around(ProceedingJoinPoint joinPoint) throws Throwable {
        journal.add("inner masuk");
        try {
            return joinPoint.proceed();
        } finally {
            journal.add("inner keluar");
        }
    }
}
