package com.example.auth.service;

import com.example.auth.config.AuthProperties;
import com.example.auth.entity.RefreshToken;
import com.example.auth.repository.RefreshTokenRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class RefreshTokenService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final RefreshTokenRepository repository;
    private final AuthProperties properties;

    @Transactional
    public RefreshToken create(UUID userId, String issuedToIp, String userAgent) {
        String tokenValue = generateSecureToken();
        Instant expiry = Instant.now().plusMillis(properties.getJwt().getRefreshTokenExpiryMs());

        RefreshToken token = RefreshToken.builder()
                .tokenValue(tokenValue)
                .userId(userId)
                .expiresAt(expiry)
                .issuedToIp(issuedToIp)
                .userAgent(userAgent)
                .build();

        return repository.save(token);
    }

    @Transactional(readOnly = true)
    public Optional<RefreshToken> findValid(String tokenValue) {
        return repository.findByTokenValue(tokenValue)
                .filter(RefreshToken::isValid);
    }

    @Transactional
    public void revoke(String tokenValue) {
        repository.findByTokenValue(tokenValue).ifPresent(t -> {
            t.setRevoked(true);
            repository.save(t);
        });
    }

    @Transactional
    public void revokeAllForUser(UUID userId) {
        int count = repository.revokeAllForUser(userId);
        log.debug("Revoked {} refresh tokens for user={}", count, userId);
    }

    /** Rotate: revoke old token and issue a fresh one. */
    @Transactional
    public RefreshToken rotate(RefreshToken old, String ip, String userAgent) {
        old.setRevoked(true);
        repository.save(old);
        return create(old.getUserId(), ip, userAgent);
    }

    /** Purge expired/revoked tokens daily at 02:00. */
    @Scheduled(cron = "0 0 2 * * *")
    @Transactional
    public void purgeExpired() {
        int deleted = repository.deleteExpiredAndRevoked(Instant.now());
        log.info("Purged {} expired/revoked refresh tokens", deleted);
    }

    private String generateSecureToken() {
        byte[] bytes = new byte[48];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
