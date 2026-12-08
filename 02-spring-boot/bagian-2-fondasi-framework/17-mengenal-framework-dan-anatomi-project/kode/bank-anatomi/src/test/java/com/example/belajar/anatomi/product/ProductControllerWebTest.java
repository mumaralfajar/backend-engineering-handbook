// File: bank-anatomi/src/test/java/com/example/belajar/anatomi/product/ProductControllerWebTest.java
package com.example.belajar.anatomi.product;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(ProductController.class)
@Import(ProductService.class)
class ProductControllerWebTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void sliceWebMvc_HanyaMemuatLayerWebProduk() throws Exception {
        mockMvc.perform(get("/api/v1/products/TAB-REGULER"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("TAB-REGULER"))
                .andExpect(jsonPath("$.minBalance").value(50000.00));
    }
}
