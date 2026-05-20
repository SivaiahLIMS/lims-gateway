package com.example.auth.controller;

import com.example.auth.dto.LoginRequest;
import com.example.auth.dto.RefreshRequest;
import com.example.auth.dto.TokenResponse;
import com.example.auth.dto.UserInfo;
import com.example.auth.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@Slf4j
@RestController
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    /** Called by the gateway at POST /api/auth/login -> /login */
    @PostMapping("/login")
    public ResponseEntity<TokenResponse> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(authService.login(request, httpRequest));
    }

    /** Called by the gateway at POST /api/auth/refresh -> /refresh */
    @PostMapping("/refresh")
    public ResponseEntity<TokenResponse> refresh(
            @Valid @RequestBody RefreshRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(authService.refresh(request.refreshToken(), httpRequest));
    }

    /** Called by the gateway at POST /api/auth/logout -> /logout */
    @PostMapping("/logout")
    public ResponseEntity<Map<String, String>> logout(
            @Valid @RequestBody RefreshRequest request) {
        authService.logout(request.refreshToken());
        return ResponseEntity.ok(Map.of("message", "Logged out successfully"));
    }

    /**
     * Called by the gateway at GET /api/auth/me -> /me.
     * The gateway has already validated the JWT and injected X-User-Id.
     */
    @GetMapping("/me")
    public ResponseEntity<UserInfo> me(
            @RequestHeader("X-User-Id") String userId) {
        return ResponseEntity.ok(authService.me(userId));
    }
}
