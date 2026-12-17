package com.example.belajar.k8s;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankK8sApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void validatorManifestKubernetesDanOpenShiftBerjalan() throws Exception {
        mockMvc.perform(post("/api/v1/k8s/validate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "replicas": 2,
                                  "livenessPath": "/actuator/health/liveness",
                                  "readinessPath": "/actuator/health/readiness",
                                  "terminationGracePeriodSeconds": 30,
                                  "hasResourceLimits": true,
                                  "runAsNonRoot": true,
                                  "openShiftRandomUidReady": true
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(true));

        mockMvc.perform(post("/api/v1/k8s/validate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "replicas": 1,
                                  "livenessPath": "/health",
                                  "readinessPath": "/health",
                                  "terminationGracePeriodSeconds": 10,
                                  "hasResourceLimits": false,
                                  "runAsNonRoot": false,
                                  "openShiftRandomUidReady": false
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(false))
                .andExpect(jsonPath("$.errors.length()").value(6));
    }
}
