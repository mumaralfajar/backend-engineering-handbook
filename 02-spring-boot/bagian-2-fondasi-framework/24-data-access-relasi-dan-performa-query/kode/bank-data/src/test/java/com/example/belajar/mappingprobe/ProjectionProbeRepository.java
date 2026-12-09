// File: kode/bank-data/src/test/java/com/example/belajar/mappingprobe/ProjectionProbeRepository.java
package com.example.belajar.mappingprobe;

import com.example.belajar.bankdata.domain.Account;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.repository.Repository;

// Dua bentuk interface projection yang SQL-nya sering tidak sesuai dugaan.
public interface ProjectionProbeRepository extends Repository<Account, UUID> {

    List<NestedView> findNestedByAccountNumber(String accountNumber);

    List<OpenView> findOpenByAccountNumber(String accountNumber);

    interface NestedView {
        String getAccountNumber();

        Owner getCustomer();

        interface Owner {
            String getFullName();
        }
    }

    interface OpenView {
        @Value("#{target.accountNumber + ' ' + target.currency}")
        String getLabel();
    }
}
