// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/SortDirection.java
package com.example.belajar.bankdata.repository;

import java.util.Arrays;
import java.util.Optional;

public enum SortDirection {
    ASC("asc", "ASC"),
    DESC("desc", "DESC");

    private final String apiName;
    private final String keyword;

    SortDirection(String apiName, String keyword) {
        this.apiName = apiName;
        this.keyword = keyword;
    }

    String keyword() {
        return keyword;
    }

    public static Optional<SortDirection> fromApiName(String value) {
        return Arrays.stream(values()).filter(direction -> direction.apiName.equals(value)).findFirst();
    }
}
