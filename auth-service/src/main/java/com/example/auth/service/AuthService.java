package com.example.auth.service;

import com.example.auth.dto.LoginRequest;
import com.example.auth.dto.TokenResponse;
import com.example.auth.dto.UserInfo;
import com.example.auth.entity.AppUser;
import com.example.auth.entity.RefreshToken;
import com.example.auth.repository.AppUserRepository;
import com.example.auth.util.JwtService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    private final AppUserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final RefreshTokenService refreshTokenService;

    @Transactional
    public TokenResponse login(LoginRequest request, HttpServletRequest httpRequest) {
        AppUser user = userRepository.findByUsername(request.username())
                .filter(AppUser::isEnabled)
                .orElseThrow(() -> new UsernameNotFoundException("Invalid credentials"));

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new BadCredentialsException("Invalid credentials");
        }

        String ip = resolveClientIp(httpRequest);
        String ua = httpRequest.getHeader("User-Agent");

        String accessToken = jwtService.generateAccessToken(user);
        RefreshToken refreshToken = refreshTokenService.create(user.getId(), ip, ua);

        log.info("Login successful for username={} ip={}", user.getUsername(), ip);
        return TokenResponse.of(
                accessToken,
                refreshToken.getTokenValue(),
                jwtService.accessTokenExpirySeconds(),
                UserInfo.from(user));
    }

    @Transactional
    public TokenResponse refresh(String rawRefreshToken, HttpServletRequest httpRequest) {
        RefreshToken existing = refreshTokenService.findValid(rawRefreshToken)
                .orElseThrow(() -> new IllegalArgumentException("Refresh token is invalid or expired"));

        AppUser user = userRepository.findById(existing.getUserId())
                .filter(AppUser::isEnabled)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));

        String ip = resolveClientIp(httpRequest);
        String ua = httpRequest.getHeader("User-Agent");

        RefreshToken newRefresh = refreshTokenService.rotate(existing, ip, ua);
        String newAccess = jwtService.generateAccessToken(user);

        return TokenResponse.of(
                newAccess,
                newRefresh.getTokenValue(),
                jwtService.accessTokenExpirySeconds(),
                UserInfo.from(user));
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        refreshTokenService.revoke(rawRefreshToken);
    }

    /** Resolve the logged-in user from a pre-validated X-User-Id header set by the gateway. */
    @Transactional(readOnly = true)
    public UserInfo me(String userId) {
        AppUser user = userRepository.findById(java.util.UUID.fromString(userId))
                .filter(AppUser::isEnabled)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
        return UserInfo.from(user);
    }

    private String resolveClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
