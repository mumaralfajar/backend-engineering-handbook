// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/GlobalExceptionHandler.java
package com.example.belajar.bankdata.web;

import com.example.belajar.bankdata.service.AccountNotFoundException;
import com.example.belajar.bankdata.service.DuplicateAccountException;
import com.example.belajar.bankdata.service.UnknownReferenceException;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

// Induknya membuat error bawaan MVC (JSON rusak, 406, 415) ikut berbentuk ProblemDetail.
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    public record FieldViolation(String field, String message) {
    }

    @ExceptionHandler(AccountNotFoundException.class)
    public ProblemDetail handleNotFound(AccountNotFoundException ex) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
        problem.setTitle("Rekening tidak ditemukan");
        return problem;
    }

    @ExceptionHandler(DuplicateAccountException.class)
    public ProblemDetail handleDuplicate(DuplicateAccountException ex) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, ex.getMessage());
        problem.setTitle("Konflik data rekening");
        return problem;
    }

    @ExceptionHandler(UnknownReferenceException.class)
    public ProblemDetail handleUnknownReference(UnknownReferenceException ex) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_CONTENT, ex.getMessage());
        problem.setTitle("Referensi data tidak dikenal");
        return problem;
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        // Jangan kirim ex.getMessage(): isinya nama package, class, dan signature method.
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, "Satu atau lebih field tidak memenuhi aturan.");
        problem.setTitle("Permintaan tidak valid");
        List<FieldViolation> errors = ex.getBindingResult().getFieldErrors().stream()
                .map(error -> new FieldViolation(error.getField(), error.getDefaultMessage()))
                .toList();
        problem.setProperty("errors", errors);
        return handleExceptionInternal(ex, problem, headers, status, request);
    }
}
