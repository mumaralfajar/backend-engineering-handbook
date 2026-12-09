// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/Money.java
package com.example.belajar.bankdata.web;

import static java.lang.annotation.ElementType.FIELD;
import static java.lang.annotation.ElementType.PARAMETER;
import static java.lang.annotation.ElementType.RECORD_COMPONENT;
import static java.lang.annotation.RetentionPolicy.RUNTIME;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import java.lang.annotation.Retention;
import java.lang.annotation.Target;

// Nominal rupiah yang pas dengan NUMERIC(19, 2): tidak negatif, tidak lebih dari 2 desimal.
// @DecimalMax tetap perlu: pada eksponen ekstrem (1e2147483647) hitungan digit @Digits meluap.
@DecimalMin("0.00")
@DecimalMax("99999999999999999.99")
@Digits(integer = 17, fraction = 2)
@Constraint(validatedBy = {})
@Target({FIELD, PARAMETER, RECORD_COMPONENT})
@Retention(RUNTIME)
public @interface Money {

    String message() default "nominal tidak valid";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
