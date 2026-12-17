package com.example.belajar.authz;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "app.auth.jwt-secret=test-only-bank-authz-jwt-secret-32b!")
@AutoConfigureMockMvc
class BankAuthzApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Value("${app.auth.jwt-secret}")
    private String jwtSecret;

    private String bearer(String sub, String role, String branch) throws Exception {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(sub)
                .claim("role", role)
                .claim("branch", branch)
                .expirationTime(Date.from(Instant.now().plusSeconds(900)))
                .build();
        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims);
        jwt.sign(new MACSigner(jwtSecret.getBytes(StandardCharsets.UTF_8)));
        return "Bearer " + jwt.serialize();
    }

    private String extractId(MvcResult result) throws Exception {
        String body = result.getResponse().getContentAsString();
        Matcher m = Pattern.compile("\"id\":\"([^\"]+)\"").matcher(body);
        if (!m.find()) {
            throw new IllegalStateException("ID tidak ditemukan: " + body);
        }
        return m.group(1);
    }

    @Test
    void unauthenticatedDitolak401DanHeaderPalsuDiabaikan() throws Exception {
        mockMvc.perform(put("/api/v1/products/TAB-KENARI")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyLimit\":75000000}"))
                .andExpect(status().isUnauthorized());

        // Teller mengirim header palsu X-Actor-Role=BACK_OFFICE -> tetap 403!
        mockMvc.perform(put("/api/v1/products/TAB-KENARI")
                        .header(HttpHeaders.AUTHORIZATION, bearer("teller-1", "TELLER", "901"))
                        .header("X-Actor-Role", "BACK_OFFICE")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyLimit\":75000000}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void tellerDitolakUbahProdukSementaraBackOfficeBerhasil() throws Exception {
        mockMvc.perform(put("/api/v1/products/TAB-KENARI")
                        .header(HttpHeaders.AUTHORIZATION, bearer("teller-1", "TELLER", "901"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyLimit\":75000000}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/v1/products/TAB-KENARI")
                        .header(HttpHeaders.AUTHORIZATION, bearer("bo-1", "BACK_OFFICE", "000"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyLimit\":75000000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dailyLimit").value(75000000));
    }

    @Test
    void makerCheckerDanIsolasiCabangDitegakkan() throws Exception {
        MvcResult debitRes = mockMvc.perform(post("/api/v1/transfers/high-value")
                        .header(HttpHeaders.AUTHORIZATION, bearer("spv-901-a", "SUPERVISOR", "901"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"TRANSFER_DEBIT\",\"amount\":30000000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING_APPROVAL"))
                .andExpect(jsonPath("$.holdPlaced").value(true))
                .andReturn();

        String txId = extractId(debitRes);

        mockMvc.perform(post("/api/v1/approvals/" + txId + "/approve")
                        .header(HttpHeaders.AUTHORIZATION, bearer("spv-901-a", "SUPERVISOR", "901")))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/approvals/" + txId + "/approve")
                        .header(HttpHeaders.AUTHORIZATION, bearer("spv-902-b", "SUPERVISOR", "902")))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/approvals/" + txId + "/approve")
                        .header(HttpHeaders.AUTHORIZATION, bearer("spv-901-b", "SUPERVISOR", "901")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("POSTED"))
                .andExpect(jsonPath("$.checkerSub").value("spv-901-b"));
    }

    @Test
    void setoranKreditBesarTidakMemasangHold() throws Exception {
        mockMvc.perform(post("/api/v1/transfers/high-value")
                        .header(HttpHeaders.AUTHORIZATION, bearer("teller-901-1", "TELLER", "901"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"DEPOSIT\",\"amount\":150000000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING_APPROVAL"))
                .andExpect(jsonPath("$.holdPlaced").value(false));
    }
}
