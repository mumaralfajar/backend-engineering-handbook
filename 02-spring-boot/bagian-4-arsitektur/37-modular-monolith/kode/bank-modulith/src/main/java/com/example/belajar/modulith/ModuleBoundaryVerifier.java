package com.example.belajar.modulith;

import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.List;

public final class ModuleBoundaryVerifier {
    private static final String BASE_PACKAGE = "com.example.belajar.modulith.";

    private ModuleBoundaryVerifier() {
    }

    public static List<String> findBoundaryViolations(Class<?>... moduleComponents) {
        List<String> violations = new ArrayList<>();
        for (Class<?> component : moduleComponents) {
            String ownerModule = extractModuleName(component.getPackageName());
            if (ownerModule == null) {
                continue;
            }
            for (Field field : component.getDeclaredFields()) {
                checkDependency(component, ownerModule, field.getType(), violations);
            }
            for (Constructor<?> ctor : component.getDeclaredConstructors()) {
                for (Class<?> paramType : ctor.getParameterTypes()) {
                    checkDependency(component, ownerModule, paramType, violations);
                }
            }
        }
        return violations;
    }

    private static void checkDependency(Class<?> owner, String ownerModule, Class<?> target, List<String> violations) {
        String targetPkg = target.getPackageName();
        String targetModule = extractModuleName(targetPkg);
        if (targetModule == null || ownerModule.equals(targetModule)) {
            return;
        }
        if (targetPkg.contains(".internal")) {
            violations.add(owner.getSimpleName() + " (modul " + ownerModule + ") dilarang mengakses " + target.getName());
        }
    }

    private static String extractModuleName(String packageName) {
        if (!packageName.startsWith(BASE_PACKAGE)) {
            return null;
        }
        String remainder = packageName.substring(BASE_PACKAGE.length());
        int dot = remainder.indexOf('.');
        return dot == -1 ? remainder : remainder.substring(0, dot);
    }
}
