// File: bank-validation/src/main/java/com/example/belajar/validation/validation/BankAccountNumberValidator.java
package com.example.belajar.validation.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.util.regex.Pattern;

public class BankAccountNumberValidator
        implements ConstraintValidator<BankAccountNumber, String> {

    private static final Pattern ACCOUNT_PATTERN = Pattern.compile("^KN-0[1-9]\\d{6}$");

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) {
            return true;
        }
        return ACCOUNT_PATTERN.matcher(value.trim()).matches();
    }
}
