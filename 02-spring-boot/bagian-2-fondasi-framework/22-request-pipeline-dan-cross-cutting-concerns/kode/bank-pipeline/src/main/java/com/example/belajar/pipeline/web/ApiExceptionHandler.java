package com.example.belajar.pipeline.web;

import com.example.belajar.pipeline.domain.InsufficientBalanceException;
import com.example.belajar.pipeline.logging.CorrelationId;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(InsufficientBalanceException.class)
    ProblemDetail insufficientBalance(InsufficientBalanceException ex) {
        log.debug("pipeline: exception handler");
        return withCorrelationId(
                ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(422), ex.getMessage()));
    }

    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception ex) {
        log.error("Kegagalan tak terduga", ex);
        return withCorrelationId(ProblemDetail.forStatusAndDetail(
                HttpStatus.INTERNAL_SERVER_ERROR,
                "Terjadi kegagalan di server. Sertakan correlationId saat melapor."));
    }

    // Menambahkan correlationId juga ke ProblemDetail bawaan (validasi, 404, 415, dan lainnya).
    @Override
    protected ResponseEntity<Object> handleExceptionInternal(
            Exception ex, Object body, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        ResponseEntity<Object> response = super.handleExceptionInternal(ex, body, headers, status, request);
        if (response != null && response.getBody() instanceof ProblemDetail problem) {
            withCorrelationId(problem);
        }
        return response;
    }

    private static ProblemDetail withCorrelationId(ProblemDetail problem) {
        problem.setProperty(CorrelationId.MDC_KEY, MDC.get(CorrelationId.MDC_KEY));
        return problem;
    }
}
