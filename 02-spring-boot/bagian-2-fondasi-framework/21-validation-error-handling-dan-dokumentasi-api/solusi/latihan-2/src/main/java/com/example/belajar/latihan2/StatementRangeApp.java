package com.example.belajar.latihan2;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;
import jakarta.validation.Valid;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.time.LocalDate;
import java.util.Set;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class StatementRangeApp {

    public static void main(String[] args) {
        SpringApplication.run(StatementRangeApp.class, args);
    }

    @Target({ ElementType.FIELD, ElementType.RECORD_COMPONENT })
    @Retention(RetentionPolicy.RUNTIME)
    @Constraint(validatedBy = BranchCodeValidator.class)
    public @interface BranchCode {
        String message() default "Kode cabang wajib salah satu dari JKT, BDG, atau SBY.";
        Class<?>[] groups() default {};
        Class<? extends Payload>[] payload() default {};
    }

    @Target(ElementType.TYPE)
    @Retention(RetentionPolicy.RUNTIME)
    @Constraint(validatedBy = ValidPeriodValidator.class)
    public @interface ValidPeriod {
        String message() default "Tanggal akhir wajib lebih lambat atau sama dengan tanggal mulai.";
        Class<?>[] groups() default {};
        Class<? extends Payload>[] payload() default {};
    }

    public static class BranchCodeValidator implements ConstraintValidator<BranchCode, String> {
        private static final Set<String> VALID = Set.of("JKT", "BDG", "SBY");

        @Override
        public boolean isValid(String value, ConstraintValidatorContext context) {
            return value == null || VALID.contains(value.trim().toUpperCase());
        }
    }

    public static class ValidPeriodValidator
            implements ConstraintValidator<ValidPeriod, StatementQuery> {
        @Override
        public boolean isValid(StatementQuery value, ConstraintValidatorContext context) {
            if (value == null || value.fromDate() == null || value.toDate() == null) {
                return true;
            }
            return !value.toDate().isBefore(value.fromDate());
        }
    }

    @ValidPeriod
    public record StatementQuery(@BranchCode String branch, LocalDate fromDate, LocalDate toDate) {}

    @PostMapping("/statements/query")
    public ResponseEntity<StatementQuery> check(@Valid @RequestBody StatementQuery query) {
        return ResponseEntity.ok(query);
    }
}
