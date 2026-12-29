package com.pinfriends;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"DB_PASSWORD=test", "REDIS_PASSWORD=test", "MQ_PASSWORD=test",
        "STORAGE_PASSWORD=test-only"})
@AutoConfigureMockMvc
class ApplicationTest {
    @Autowired MockMvc mvc;

    @Test
    void exposesStatus() throws Exception {
        mvc.perform(get("/api/v1/health")).andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0)).andExpect(jsonPath("$.data.status").value("UP"));
    }

    @Test
    void protectsBusinessRoutes() throws Exception {
        mvc.perform(get("/api/v1/me")).andExpect(status().isUnauthorized());
    }
}
