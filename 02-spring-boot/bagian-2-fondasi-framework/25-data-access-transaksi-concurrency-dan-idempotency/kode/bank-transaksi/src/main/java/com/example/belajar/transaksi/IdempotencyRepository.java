package com.example.belajar.transaksi;

import org.springframework.data.jpa.repository.JpaRepository;

public interface IdempotencyRepository extends JpaRepository<IdempotencyRecordEntity, String> {}
