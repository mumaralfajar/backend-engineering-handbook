package com.example.belajar.latihan3;

import java.net.URI;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@SpringBootApplication
@RestController
public class ProblemAdviceApp {

    public static void main(String[] args) {
        SpringApplication.run(ProblemAdviceApp.class, args);
    }

    public static class DailyLimitException extends RuntimeException {
        public DailyLimitException(String msg) {
            super(msg);
        }
    }

    @GetMapping("/cards/{id}/limit")
    public String checkCard(@PathVariable String id) {
        if ("OVER".equals(id)) {
            throw new DailyLimitException("Limit transaksi harian kartu tercapai.");
        }
        if ("CRASH".equals(id)) {
            throw new IllegalStateException("Secret vault timeout");
        }
        return "OK";
    }

    @RestControllerAdvice
    public static class CardProblemAdvice {

        @ExceptionHandler(DailyLimitException.class)
        public ProblemDetail handleLimit(DailyLimitException ex) {
            ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(422), ex.getMessage());
            pd.setType(URI.create("https://errors.bankkenari.id/daily-limit"));
            pd.setTitle("Batas harian kartu terlampaui");
            return pd;
        }

        @ExceptionHandler(Exception.class)
        public ProblemDetail handleFallback(Exception ex) {
            ProblemDetail pd = ProblemDetail.forStatusAndDetail(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Kesalahan internal layanan kartu.");
            pd.setType(URI.create("https://errors.bankkenari.id/internal"));
            pd.setTitle("Kesalahan internal server");
            return pd;
        }
    }
}
