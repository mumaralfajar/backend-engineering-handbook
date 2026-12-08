// File: bank-validation/src/main/java/com/example/belajar/validation/validation/DifferentAccounts.java
package com.example.belajar.validation.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Documented
@Constraint(validatedBy = DifferentAccountsValidator.class)
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
public @interface DifferentAccounts {

    String message() default "Rekening asal dan rekening tujuan transfer tidak boleh sama.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
