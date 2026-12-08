// File: bank-rest/src/test/java/com/example/belajar/rest/BankRestApplicationTests.java
package com.example.belajar.rest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
class BankRestApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JsonMapper jsonMapper;

    @Test
    void nativeApiVersioning_MembedakanHeaderV1DefaultDanV2SertaMenyembunyikanRiskScore() throws Exception {
        String v1Body = mockMvc.perform(get("/api/ledger/2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("DEBIT"))
                .andExpect(jsonPath("$.amountIdr").value(250000.0))
                .andExpect(jsonPath("$.remarks").doesNotExist())
                .andReturn()
                .getResponse()
                .getContentAsString();

        assertThat(v1Body).doesNotContain("internalRiskScore");

        mockMvc.perform(get("/api/ledger/2").header("API-Version", "2.0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.amount.valueIdr").value(250000.0))
                .andExpect(jsonPath("$.amount.currency").value("IDR"))
                .andExpect(jsonPath("$.recordedAtUtc").exists());
    }

    @Test
    void pageablePaginationSortAllowListDanCursorTraversal_BekerjaKonsisten() throws Exception {
        mockMvc.perform(get("/api/ledger").param("sort", "internalRiskScore,desc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        mockMvc.perform(get("/api/ledger")
                        .param("type", "CREDIT")
                        .param("minAmountIdr", "1500000.00")
                        .param("sort", "amountIdr,desc")
                        .param("page", "0")
                        .param("size", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.items[0].amountIdr").value(4750000.0))
                .andExpect(jsonPath("$.hasNext").value(true));

        String cursorPage1 = mockMvc.perform(get("/api/ledger/cursor").param("limit", "4"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasMore").value(true))
                .andReturn()
                .getResponse()
                .getContentAsString();

        JsonNode page1Node = jsonMapper.readTree(cursorPage1);
        long firstLastId = page1Node.get("items").get(3).get("id").asLong();
        String nextCursor = page1Node.get("nextCursor").asText();

        String cursorPage2 = mockMvc.perform(get("/api/ledger/cursor").param("limit", "4").param("cursor", nextCursor))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasMore").value(false))
                .andReturn()
                .getResponse()
                .getContentAsString();

        JsonNode page2Items = jsonMapper.readTree(cursorPage2).get("items");
        assertThat(page2Items.size()).isBetween(2, 3);
        assertThat(page2Items.get(0).get("id").asLong()).isGreaterThan(firstLastId);
    }

    @Test
    void postLedger_Mengembalikan201CreatedLocationDanHeaderVersi() throws Exception {
        String body = """
                {
                  "accountNumber": "9010000099",
                  "type": "CREDIT",
                  "amountIdr": "1250000.00",
                  "remarks": "Setoran transfer antarbank"
                }
                """;

        mockMvc.perform(post("/api/ledger")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(header().exists("Location"))
                .andExpect(header().string("X-Ledger-Version", "1.0"))
                .andExpect(jsonPath("$.accountNumber").value("9010000099"))
                .andExpect(jsonPath("$.amountIdr").value(1250000.0));
    }
}
