package com.tournament.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class SecurityIntegrationTest {
    private static final String PASSWORD = "test-password";
    private static final String PASSWORD_HASH = new BCryptPasswordEncoder().encode(PASSWORD);

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper objectMapper;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> "jdbc:h2:mem:cricpulse-test;MODE=MySQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE");
        registry.add("spring.datasource.driver-class-name", () -> "org.h2.Driver");
        registry.add("spring.datasource.username", () -> "sa");
        registry.add("spring.datasource.password", () -> "");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "create-drop");
        registry.add("spring.flyway.enabled", () -> "false");
        registry.add("app.jwt.secret", () -> "cricpulse-test-secret-key-with-at-least-thirty-two-bytes-2026");
        registry.add("app.admin.username", () -> "admin");
        registry.add("app.admin.password-hash", () -> PASSWORD_HASH);
        registry.add("app.demo-mode", () -> "false");
        registry.add("app.cors.origins", () -> "http://localhost:5173");
    }

    @Test
    void publicReadsAreAvailableWithoutAuthentication() throws Exception {
        mockMvc.perform(get("/api/ready")).andExpect(status().isNoContent());
        mockMvc.perform(get("/api/teams")).andExpect(status().isOk());
    }

    @Test
    void allMutationRoutesRequireAnAdminToken() throws Exception {
        mockMvc.perform(post("/api/teams")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Unauthorised XI\",\"shortName\":\"UAX\",\"captain\":\"Captain\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void loginReturnsTokenThatAuthorisesWrites() throws Exception {
        String response = mockMvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(new LoginPayload("admin", PASSWORD))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        JsonNode json = objectMapper.readTree(response);
        String token = json.get("token").asText();
        org.junit.jupiter.api.Assertions.assertFalse(token.isBlank());

        mockMvc.perform(post("/api/teams")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Integration XI\",\"shortName\":\"ITX\",\"captain\":\"Captain\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Integration XI"));
    }

    private record LoginPayload(String username, String password) {}
}
