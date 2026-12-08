// File: bank-validation/src/main/java/com/example/belajar/validation/api/TransferController.java
package com.example.belajar.validation.api;

import com.example.belajar.validation.domain.TransferService;
import com.example.belajar.validation.dto.TransferDtos.AccountSummaryResponse;
import com.example.belajar.validation.dto.TransferDtos.TransferRequest;
import com.example.belajar.validation.dto.TransferDtos.TransferResponse;
import com.example.belajar.validation.validation.BankAccountNumber;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api/v1")
@Tag(name = "Transfer Bank Kenari", description = "Endpoint transfer dan saldo rekening PT Bank Kenari Contoh")
public class TransferController {

    private final TransferService transferService;

    public TransferController(TransferService transferService) {
        this.transferService = transferService;
    }

    @PostMapping("/transfers")
    @Operation(summary = "Menjalankan transfer antar rekening dengan Bean Validation")
    @ApiResponses({
        @ApiResponse(responseCode = "201", description = "Transfer berhasil diproses"),
        @ApiResponse(
                responseCode = "400",
                description = "Input gagal Bean Validation",
                content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class))),
        @ApiResponse(
                responseCode = "409",
                description = "Duplikasi referenceId",
                content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class))),
        @ApiResponse(
                responseCode = "422",
                description = "Saldo rekening asal tidak mencukupi",
                content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    })
    public ResponseEntity<TransferResponse> transfer(@Valid @RequestBody TransferRequest request) {
        TransferResponse created = transferService.executeTransfer(request);
        return ResponseEntity
                .created(URI.create("/api/v1/transfers/" + created.referenceId()))
                .body(created);
    }

    @GetMapping("/accounts/{accountNumber}")
    @Operation(summary = "Memeriksa saldo rekening dengan validasi parameter path @BankAccountNumber")
    public ResponseEntity<AccountSummaryResponse> getAccount(
            @PathVariable @BankAccountNumber String accountNumber) {
        return ResponseEntity.ok(transferService.getAccount(accountNumber));
    }

    @PostMapping("/diagnostics/crash")
    @Operation(summary = "Simulasi error server untuk verifikasi ProblemDetail 500 tersanitasi")
    public ResponseEntity<Void> simulateCrash() {
        throw new IllegalStateException("Koneksi internal CORE-LEDGER-DB-02 gagal (rahasia).");
    }
}
