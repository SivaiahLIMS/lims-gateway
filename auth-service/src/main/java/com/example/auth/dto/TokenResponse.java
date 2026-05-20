package com.example.auth.dto;

public record TokenResponse(
        String accessToken,
        String refreshToken,
        long expiresIn,        // access token TTL in seconds
        String tokenType,
        UserInfo user
) {
    public static TokenResponse of(String access, String refresh, long expiresInSeconds, UserInfo user) {
        return new TokenResponse(access, refresh, expiresInSeconds, "Bearer", user);
    }
}
