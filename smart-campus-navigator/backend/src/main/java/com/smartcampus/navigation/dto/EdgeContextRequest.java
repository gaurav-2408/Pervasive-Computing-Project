package com.smartcampus.navigation.dto;
import com.smartcampus.navigation.entity.CongestionLevel;
import jakarta.validation.constraints.NotNull;
public record EdgeContextRequest(@NotNull Boolean blocked, @NotNull CongestionLevel congestionLevel) {}

