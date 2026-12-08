// File: bank-testing/src/main/java/com/example/belajar/testing/RekeningRepository.java
package com.example.belajar.testing;

import java.util.Optional;

public interface RekeningRepository {
    Optional<RekeningNasabah> cariBerdasarkanNomor(String nomorRekening);

    void simpan(RekeningNasabah rekening);
}
