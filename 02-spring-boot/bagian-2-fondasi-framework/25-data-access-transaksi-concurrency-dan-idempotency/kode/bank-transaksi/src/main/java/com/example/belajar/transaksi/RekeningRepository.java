package com.example.belajar.transaksi;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RekeningRepository extends JpaRepository<RekeningEntity, String> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from RekeningEntity r where r.id = :id")
    Optional<RekeningEntity> findByIdForUpdate(@Param("id") String id);
}
