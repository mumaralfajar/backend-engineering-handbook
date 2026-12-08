// File: bank-validation/src/main/java/com/example/belajar/validation/api/GlobalProblemExceptionHandler.java
package com.example.belajar.validation.api;

import com.example.belajar.validation.domain.BankingDomainException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import java.net.URI;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.validation.ObjectError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
public class GlobalProblemExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalProblemExceptionHandler.class);
    private final Clock clock;

    public GlobalProblemExceptionHandler(Clock clock) {
        this.clock = clock;
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex,
            HttpHeaders headers,
            HttpStatusCode status,
            WebRequest request) {

        Map<String, List<String>> errors = new LinkedHashMap<>();
        for (FieldError fieldError : ex.getBindingResult().getFieldErrors()) {
            errors.computeIfAbsent(fieldError.getField(), _ -> new java.util.ArrayList<>())
                    .add(fieldError.getDefaultMessage());
        }
        for (ObjectError globalError : ex.getBindingResult().getGlobalErrors()) {
            errors.computeIfAbsent(globalError.getObjectName(), _ -> new java.util.ArrayList<>())
                    .add(globalError.getDefaultMessage());
        }

        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.BAD_REQUEST,
                "Permintaan gagal melewati Jakarta Bean Validation.");
        problem.setType(URI.create("https://errors.bankkenari.id/validation-failed"));
        problem.setTitle("Validasi input gagal");
        problem.setProperty("timestamp", Instant.now(clock));
        problem.setProperty("errors", errors);

        return handleExceptionInternal(ex, problem, headers, HttpStatus.BAD_REQUEST, request);
    }

    @Override
    protected ResponseEntity<Object> handleHandlerMethodValidationException(
            HandlerMethodValidationException ex,
            HttpHeaders headers,
            HttpStatusCode status,
            WebRequest request) {

        List<String> messages = ex.getParameterValidationResults().stream()
                .flatMap(r -> r.getResolvableErrors().stream())
                .map(err -> err.getDefaultMessage() != null ? err.getDefaultMessage() : "Parameter tidak valid.")
                .toList();

        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.BAD_REQUEST,
                "Parameter endpoint tidak memenuhi syarat validasi.");
        problem.setType(URI.create("https://errors.bankkenari.id/validation-failed"));
        problem.setTitle("Validasi parameter gagal");
        problem.setProperty("timestamp", Instant.now(clock));
        problem.setProperty("errors", Map.of("parameter", messages));

        return handleExceptionInternal(ex, problem, headers, HttpStatus.BAD_REQUEST, request);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ProblemDetail handleConstraintViolation(
            ConstraintViolationException ex,
            HttpServletRequest request) {

        Map<String, List<String>> errors = new LinkedHashMap<>();
        ex.getConstraintViolations().forEach(violation ->
                errors.computeIfAbsent(
                                violation.getPropertyPath().toString(),
                                _ -> new java.util.ArrayList<>())
                        .add(violation.getMessage()));

        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.BAD_REQUEST,
                "Constraint validasi method tidak terpenuhi.");
        problem.setType(URI.create("https://errors.bankkenari.id/validation-failed"));
        problem.setTitle("Validasi parameter gagal");
        problem.setInstance(URI.create(request.getRequestURI()));
        problem.setProperty("timestamp", Instant.now(clock));
        problem.setProperty("errors", errors);
        return problem;
    }

    @ExceptionHandler(BankingDomainException.class)
    public ProblemDetail handleBankingDomainException(
            BankingDomainException ex,
            HttpServletRequest request) {

        HttpStatusCode status = switch (ex.getErrorCode()) {
            case "ACCOUNT_NOT_FOUND" -> HttpStatus.NOT_FOUND;
            case "DUPLICATE_REFERENCE" -> HttpStatus.CONFLICT;
            case "INSUFFICIENT_BALANCE" -> HttpStatusCode.valueOf(422);
            default -> HttpStatus.BAD_REQUEST;
        };

        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, ex.getMessage());
        problem.setType(URI.create("https://errors.bankkenari.id/" + ex.getErrorCode().toLowerCase()));
        problem.setTitle("Aturan perbankan tidak terpenuhi");
        problem.setInstance(URI.create(request.getRequestURI()));
        problem.setProperty("errorCode", ex.getErrorCode());
        problem.setProperty("timestamp", Instant.now(clock));
        return problem;
    }

    @ExceptionHandler(Exception.class)
    public ProblemDetail handleUnexpectedException(
            Exception ex,
            HttpServletRequest request) {

        log.error("Kegagalan tak terduga pada {} {}", request.getMethod(), request.getRequestURI(), ex);

        // Detail internal sengaja disembunyikan dari respons publik.
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.INTERNAL_SERVER_ERROR,
                "Terjadi kegagalan tak terduga pada sistem perbankan. Hubungi tim operasi Bank Kenari.");
        problem.setType(URI.create("https://errors.bankkenari.id/internal-error"));
        problem.setTitle("Kesalahan internal server");
        problem.setInstance(URI.create(request.getRequestURI()));
        problem.setProperty("timestamp", Instant.now(clock));
        return problem;
    }
}
