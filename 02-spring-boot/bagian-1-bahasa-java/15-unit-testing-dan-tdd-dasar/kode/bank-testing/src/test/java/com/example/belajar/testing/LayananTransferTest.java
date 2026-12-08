// File: bank-testing/src/test/java/com/example/belajar/testing/LayananTransferTest.java
package com.example.belajar.testing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class LayananTransferTest {

    private static final Clock JAM_SIANG_WIB =
            Clock.fixed(Instant.parse("2026-06-01T04:00:00Z"), ZoneOffset.UTC); // 11:00 WIB

    @Mock
    RekeningRepository mockRepo;

    @Mock
    AuditTransferGateway mockAudit;

    @Test
    void transfer_saldoCukup_memperbaruiSaldoDanMencatatAudit() {
        // Arrange
        var rekAsal = new RekeningNasabah("1001", new BigDecimal("500000.00"), true);
        when(mockRepo.cariBerdasarkanNomor("1001")).thenReturn(Optional.of(rekAsal));
        var sut = new LayananTransfer(mockRepo, mockAudit, JAM_SIANG_WIB);

        // Act
        BigDecimal totalDidebit = sut.transfer("1001", "2002", new BigDecimal("100000.00"));

        // Assert
        assertThat(totalDidebit).isEqualByComparingTo("102500.00");
        verify(mockRepo).simpan(new RekeningNasabah("1001", new BigDecimal("397500.00"), true));
        verify(mockAudit).catat("1001", "2002", new BigDecimal("102500.00"));
    }

    @Test
    void transfer_saldoKurang_melemparExceptionDanTidakMencatatAudit() {
        // Arrange
        var fakeRepo = new FakeRekeningRepository();
        fakeRepo.simpan(new RekeningNasabah("1009", new BigDecimal("50000.00"), true));
        var sut = new LayananTransfer(fakeRepo, mockAudit, JAM_SIANG_WIB);

        // Act & Assert
        assertThatThrownBy(() -> sut.transfer("1009", "2002", new BigDecimal("50000.00")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Saldo tidak mencukupi");
        verifyNoInteractions(mockAudit);
    }

    @Test
    void transfer_diLuarJamOperasional_menolakTransaksiTanpaSentuhRepository() {
        // Arrange
        Clock jamMalam = Clock.fixed(Instant.parse("2026-06-01T15:00:00Z"), ZoneOffset.UTC); // 22:00 WIB
        var sut = new LayananTransfer(mockRepo, mockAudit, jamMalam);

        // Act & Assert
        assertThatThrownBy(() -> sut.transfer("1001", "2002", new BigDecimal("10000.00")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("08:00-20:00");
        verifyNoInteractions(mockRepo, mockAudit);
    }

    private static final class FakeRekeningRepository implements RekeningRepository {
        private final Map<String, RekeningNasabah> penyimpanan = new HashMap<>();

        @Override
        public Optional<RekeningNasabah> cariBerdasarkanNomor(String nomorRekening) {
            return Optional.ofNullable(penyimpanan.get(nomorRekening));
        }

        @Override
        public void simpan(RekeningNasabah rekening) {
            penyimpanan.put(rekening.nomorRekening(), rekening);
        }
    }
}
