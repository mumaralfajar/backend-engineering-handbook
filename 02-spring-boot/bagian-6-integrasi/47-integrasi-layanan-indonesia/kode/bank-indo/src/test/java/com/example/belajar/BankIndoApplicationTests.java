package com.example.belajar;

import static org.junit.jupiter.api.Assertions.assertTrue;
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
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
class BankIndoApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private IndoPaymentService service;

    private String issueRealToken(String partnerId) throws Exception {
        KeyPairGenerator kpg = KeyPairGenerator.getInstance("RSA");
        kpg.initialize(2048);
        KeyPair kp = kpg.generateKeyPair();
        service.registerPartnerPublicKey(partnerId, kp.getPublic());

        String nowIso = Instant.now().toString();
        Signature rsa = Signature.getInstance("SHA256withRSA");
        rsa.initSign(kp.getPrivate());
        rsa.update((partnerId + "|" + nowIso).getBytes(StandardCharsets.UTF_8));
        String b2bSig = Base64.getEncoder().encodeToString(rsa.sign());

        MvcResult res = mockMvc.perform(post("/v1.0/access-token/b2b")
                        .header("X-CLIENT-KEY", partnerId)
                        .header("X-TIMESTAMP", nowIso)
                        .header("X-SIGNATURE", b2bSig))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.expiresIn").value(900))
                .andReturn();

        Matcher m = Pattern.compile("\"accessToken\":\"([^\"]+)\"").matcher(res.getResponse().getContentAsString());
        assertTrue(m.find());
        return m.group(1);
    }

    @Test
    void snapB2bTokenDanSymmetricTransferBerfungsiDenganIdempotency() throws Exception {
        service.registerPartnerSecret("partner-01", "test-only-snap-partner-secret-32!");
        String token = issueRealToken("partner-01");
        String nowIso = Instant.now().toString();

        // Selisih > 5 menit pada token B2B ditolak
        String oldIso = Instant.now().minusSeconds(600).toString();
        mockMvc.perform(post("/v1.0/access-token/b2b")
                        .header("X-CLIENT-KEY", "partner-01")
                        .header("X-TIMESTAMP", oldIso)
                        .header("X-SIGNATURE", "invalid"))
                .andExpect(status().isUnauthorized());

        String body = "{\"amount\":350000}";
        String bodyHash = HexFormat.of()
                .formatHex(MessageDigest.getInstance("SHA-256").digest(body.getBytes(StandardCharsets.UTF_8)))
                .toLowerCase();
        String strToSign = "POST:/v1.0/transfer-intrabank:" + token + ":" + bodyHash + ":" + nowIso;
        Mac hmac = Mac.getInstance("HmacSHA512");
        hmac.init(new SecretKeySpec("test-only-snap-partner-secret-32!".getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
        String symSig = Base64.getEncoder().encodeToString(hmac.doFinal(strToSign.getBytes(StandardCharsets.UTF_8)));

        // Token palsu yang tidak pernah diterbitkan ditolak 401
        mockMvc.perform(post("/v1.0/transfer-intrabank")
                        .header("Authorization", "Bearer tok-palsu")
                        .header("X-PARTNER-ID", "partner-01")
                        .header("X-TIMESTAMP", nowIso)
                        .header("X-SIGNATURE", symSig)
                        .header("X-EXTERNAL-ID", "EXT-47-00")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/v1.0/transfer-intrabank")
                        .header("Authorization", "Bearer " + token)
                        .header("X-PARTNER-ID", "partner-01")
                        .header("X-TIMESTAMP", nowIso)
                        .header("X-SIGNATURE", symSig)
                        .header("X-EXTERNAL-ID", "EXT-47-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.responseCode").value("2001700"))
                .andExpect(jsonPath("$.amountIdr").value(350000));

        // Duplikat X-EXTERNAL-ID ditolak 409
        mockMvc.perform(post("/v1.0/transfer-intrabank")
                        .header("Authorization", "Bearer " + token)
                        .header("X-PARTNER-ID", "partner-01")
                        .header("X-TIMESTAMP", nowIso)
                        .header("X-SIGNATURE", symSig)
                        .header("X-EXTERNAL-ID", "EXT-47-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isConflict());
    }

    @Test
    void qrisDinamisMemuatTag26Dan51SertaBiFastMenolakPayloadBerbeda() throws Exception {
        String token = issueRealToken("partner-02");
        String nowIso = Instant.now().toString();

        MvcResult qrisRes = mockMvc.perform(post("/v1.0/qris/dynamic")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"merchantName\":\"KOPI CONTOH\",\"amountIdr\":25000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.crcValid").value(true))
                .andReturn();
        assertTrue(qrisRes.getResponse().getContentAsString().contains("ID.CO.QRIS.WWW"));

        mockMvc.perform(post("/v1.0/bifast/transfer")
                        .header("Authorization", "Bearer " + token)
                        .header("X-PARTNER-ID", "partner-02")
                        .header("X-TIMESTAMP", nowIso)
                        .header("X-EXTERNAL-ID", "BIF-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromAccount\":\"1001\",\"toBankCode\":\"BMRIIDJA\",\"amountIdr\":100000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SETTLED"));

        // Replay identik tetap 200
        mockMvc.perform(post("/v1.0/bifast/transfer")
                        .header("Authorization", "Bearer " + token)
                        .header("X-PARTNER-ID", "partner-02")
                        .header("X-TIMESTAMP", nowIso)
                        .header("X-EXTERNAL-ID", "BIF-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromAccount\":\"1001\",\"toBankCode\":\"BMRIIDJA\",\"amountIdr\":100000}"))
                .andExpect(status().isOk());

        // X-EXTERNAL-ID sama dengan nominal berbeda -> 409 Conflict
        mockMvc.perform(post("/v1.0/bifast/transfer")
                        .header("Authorization", "Bearer " + token)
                        .header("X-PARTNER-ID", "partner-02")
                        .header("X-TIMESTAMP", nowIso)
                        .header("X-EXTERNAL-ID", "BIF-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromAccount\":\"1001\",\"toBankCode\":\"BMRIIDJA\",\"amountIdr\":999000}"))
                .andExpect(status().isConflict());
    }
}
