package com.smartcampus.navigation.entity;

public enum CongestionLevel {
    LOW(1.0, 0), MEDIUM(1.4, 0.3), HIGH(2.0, 1.2);
    private final double timeMultiplier;
    private final double penalty;
    CongestionLevel(double timeMultiplier, double penalty) {
        this.timeMultiplier = timeMultiplier;
        this.penalty = penalty;
    }
    public double timeMultiplier() { return timeMultiplier; }
    public double penalty() { return penalty; }
}
