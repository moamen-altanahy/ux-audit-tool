package com.moamen.uxaudit.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class AuditControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void auditsAPageAndReturnsFindingsWithEvidence() throws Exception {
        String html = "<html><body><div style=\"background:#f26b21\"><p style=\"color:#ffffff\">Read the news</p></div></body></html>";
        String body = objectMapper.writeValueAsString(Map.of("url", "https://example.org", "html", html, "viewport", "desktop"));

        mockMvc.perform(post("/v1/audit").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.findings").isArray())
                .andExpect(jsonPath("$.findings[0].ruleId").value("contrast"))
                .andExpect(jsonPath("$.findings[0].measured.ratio").value(3.04))
                .andExpect(jsonPath("$.meta.rulesRun").value(11))
                .andExpect(jsonPath("$.meta.engineVersion").isString());
    }

    @Test
    void rejectsAnEmptyBody() throws Exception {
        String body = objectMapper.writeValueAsString(Map.of("url", "https://example.org", "html", ""));
        mockMvc.perform(post("/v1/audit").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());
    }

    @Test
    void rejectsAnUnknownViewport() throws Exception {
        String body = objectMapper.writeValueAsString(
                Map.of("url", "https://example.org", "html", "<html></html>", "viewport", "watch"));
        mockMvc.perform(post("/v1/audit").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());
    }

    @Test
    void healthReportsUpAndRuleCount() throws Exception {
        mockMvc.perform(get("/healthz"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.rules").value(11));
    }

    @Test
    void rulesEndpointListsTheCatalog() throws Exception {
        mockMvc.perform(get("/v1/rules"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(11))
                .andExpect(jsonPath("$.rules[0].id").isString());
    }
}
