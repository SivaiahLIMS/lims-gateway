package com.example.auth.dto;

import com.example.auth.entity.AppUser;

import java.util.Set;
import java.util.UUID;

public record UserInfo(
        UUID id,
        String username,
        String fullName,
        String email,
        String tenantId,
        String branchId,
        String departmentId,
        Set<String> roles
) {
    public static UserInfo from(AppUser user) {
        return new UserInfo(
                user.getId(),
                user.getUsername(),
                user.getFullName(),
                user.getEmail(),
                user.getTenantId(),
                user.getBranchId(),
                user.getDepartmentId(),
                user.getRoles()
        );
    }
}
