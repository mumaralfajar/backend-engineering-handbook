package com.example.corebanking;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface CifRepository extends JpaRepository<CifEntity, String> {
    boolean existsByNik(String nik);
}

interface AccountRepository extends JpaRepository<AccountEntity, String> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from AccountEntity a where a.accountNo = :no")
    Optional<AccountEntity> findByAccountNoForUpdate(@Param("no") String accountNo);
}

interface JournalRepository extends JpaRepository<JournalEntryEntity, Long> {}

interface IdempotencyRepository extends JpaRepository<IdempotencyEntity, String> {}
