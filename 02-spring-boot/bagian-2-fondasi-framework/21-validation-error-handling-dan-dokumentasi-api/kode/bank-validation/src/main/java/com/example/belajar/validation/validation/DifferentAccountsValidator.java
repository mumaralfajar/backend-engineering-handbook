// File: bank-validation/src/main/java/com/example/belajar/validation/validation/DifferentAccountsValidator.java
package com.example.belajar.validation.validation;

import com.example.belajar.validation.dto.TransferDtos.TransferRequest;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

public class DifferentAccountsValidator
        implements ConstraintValidator<DifferentAccounts, TransferRequest> {

    @Override
    public boolean isValid(TransferRequest value, ConstraintValidatorContext context) {
        if (value == null || value.sourceAccount() == null || value.targetAccount() == null) {
            return true;
        }
        boolean distinct = !value.sourceAccount().trim().equalsIgnoreCase(value.targetAccount().trim());
        if (!distinct) {
            context.disableDefaultConstraintViolation();
            context.buildConstraintViolationWithTemplate(context.getDefaultConstraintMessageTemplate())
                    .addPropertyNode("targetAccount")
                    .addConstraintViolation();
        }
        return distinct;
    }
}
