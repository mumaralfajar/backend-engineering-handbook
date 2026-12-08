// File: bank-validation/src/main/java/com/example/belajar/validation/validation/BankAccountNumber.java
package com.example.belajar.validation.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Documented
@Constraint(validatedBy = BankAccountNumberValidator.class)
@Target({ ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT })
@Retention(RetentionPolicy.RUNTIME)
public @interface BankAccountNumber {

    String message() default "Nomor rekening wajib berformat KN-<01..09><6 digit>, contoh KN-01000001.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
