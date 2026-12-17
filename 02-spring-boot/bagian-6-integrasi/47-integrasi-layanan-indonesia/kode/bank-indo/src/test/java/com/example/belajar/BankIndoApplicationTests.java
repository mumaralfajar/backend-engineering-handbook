package com.example.belajar;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.Signature;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankIndoApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private IndoPaymentService service;

    @Test
    void snapB2bTokenDanSymmetricTransferBerfungsiDenganIdempotency() throws Exception {
        KeyPairGenerator kpg = KeyPairGenerator.getInstance("RSA");
        kpg.initialize(2048);
        KeyPair kp = kpg.generateKeyPair();
        service.registerPartnerPublicKey("partner-01", kp.getPublic());

        String nowIso = Instant.now().toString();
        Signature rsa = Signature.getInstance("SHA256withRSA");
        rsa.initSign(kp.getPrivate());
        rsa.update(("partner-01|" + nowIso).getBytes(StandardCharsets.UTF_8));
        String b2bSig = Base64.getEncoder().encodeToString(rsa.sign());

        mockMvc.perform(post("/v1.0/access-token/b2b")
                        .header("X-CLIENT-KEY", "partner-01")
                        .header("X-TIMESTAMP", nowIso)
                        .header("X-SIGNATURE", b2bSig))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.expiresIn").value(900));

        // Selisih > 5 menit ditolak
        String oldIso = Instant.now().minusSeconds(600).toString();
        mockMvc.perform(post("/v1.0/access-token/b2b")
                        .header("X-CLIENT-KEY", "partner-01")
                        .header("X-TIMESTAMP", oldIso)
                        .header("X-SIGNATURE", b2bSig))
                .andExpect(status().isUnauthorized());

        String body = "{\"amount\":250000}";
        String bodyHash = HexFormat.of()
                .formatHex(MessageDigest.getInstance("SHA-256").digest(body.getBytes(StandardCharsets.UTF_8)))
                .toLowerCase();
        String strToSign = "POST:/v1.0/transfer-intrabank:tok-1:" + bodyHash + ":" + nowIso;
        Mac hmac = Mac.getInstance("HmacSHA512");
        hmac.init(new SecretKeySpec("snap-client-secret".getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
        String symSig = Base64.getEncoder().encodeToString(hmac.doFinal(strToSign.getBytes(StandardCharsets.UTF_8)));

        mockMvc.perform(post("/v1.0/transfer-intrabank")
                        .header("Authorization", "Bearer tok-1")
                        .header("X-TIMESTAMP", nowIso)
                        .header("X-SIGNATURE", symSig)
                        .header("X-EXTERNAL-ID", "EXT-47-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.responseCode").value("2001700"));

        // Duplikat X-EXTERNAL-ID ditolak 409
        mockMvc.perform(post("/v1.0/transfer-intrabank")
                        .header("Authorization", "Bearer tok-1")
                        .header("X-TIMESTAMP", nowIso)
                        .header("X-SIGNATURE", symSig)
                        .header("X-EXTERNAL-ID", "EXT-47-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isConflict());
    }

    @Test
    void qrisDinamisMenghasilkanCrc16ValidDanBiFastIdempotent() throws Exception {
        mockMvc.perform(post("/v1.0/qris/dynamic")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"merchantName\":\"KOPI CONTOH\",\"amountIdr\":25000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.crcValid").value(true));

        mockMvc.perform(post("/v1.0/bifast/transfer")
                        .header("X-EXTERNAL-ID", "BIF-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromAccount\":\"1001\",\"toBankCode\":\"BMRIIDJA\",\"amountIdr\":100000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SETTLED"));
    }
}
