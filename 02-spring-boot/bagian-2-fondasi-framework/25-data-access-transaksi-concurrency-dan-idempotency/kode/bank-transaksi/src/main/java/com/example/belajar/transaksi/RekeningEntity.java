package com.example.belajar.transaksi;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;

@Entity
@Table(name = "rekening")
public class RekeningEntity {
    @Id
    private String id;

    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal saldo;

    @Version
    private Long version;

    protected RekeningEntity() {}

    public RekeningEntity(String id, BigDecimal saldo) {
        this.id = id;
        this.saldo = saldo;
    }

    public String getId() { return id; }
    public BigDecimal getSaldo() { return saldo; }
    public Long getVersion() { return version; }

    public void debit(BigDecimal amount) {
        if (saldo.compareTo(amount) < 0) {
            throw new IllegalStateException("Saldo tidak mencukupi untuk debit.");
        }
        this.saldo = this.saldo.subtract(amount);
    }

    public void credit(BigDecimal amount) {
        this.saldo = this.saldo.add(amount);
    }
}
