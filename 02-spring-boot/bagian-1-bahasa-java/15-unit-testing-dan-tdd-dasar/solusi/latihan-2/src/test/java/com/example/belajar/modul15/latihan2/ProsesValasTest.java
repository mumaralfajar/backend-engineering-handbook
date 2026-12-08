package com.example.belajar.modul15.latihan2;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ProsesValasTest {

    @Mock
    ProsesValas.KursGateway mockKurs;

    @Mock
    ProsesValas.NotifPencairanGateway mockNotif;

    @Test
    void cairkan_valasValid_menghitungRupiahDanMengirimNotif() {
        when(mockKurs.ambilKursJual("USD")).thenReturn(new BigDecimal("16200.00"));
        var sut = new ProsesValas(mockKurs, mockNotif);

        BigDecimal idr = sut.cairkan("NSB-11", "USD", new BigDecimal("10"));

        assertThat(idr).isEqualByComparingTo("162000.00");
        verify(mockNotif).kirimKonfirmasi("NSB-11", new BigDecimal("162000.00"));
    }

    @Test
    void cairkan_jumlahNol_melemparExceptionTanpaInteraksiMock() {
        var sut = new ProsesValas(mockKurs, mockNotif);

        assertThatThrownBy(() -> sut.cairkan("NSB-11", "USD", BigDecimal.ZERO))
                .isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(mockKurs, mockNotif);
    }
}
