package com.smartcampus.navigation.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity @Table(name = "campus_edges") @Getter @Setter @NoArgsConstructor
public class CampusEdge {
    @Id private Long id;
    @Column(nullable = false) private Long sourceLocationId;
    @Column(nullable = false) private Long destinationLocationId;
    @Column(nullable = false) private double distanceMeters;
    @Column(nullable = false) private double estimatedWalkingTimeMinutes;
    @Column(nullable = false) private boolean blocked;
    @JdbcTypeCode(SqlTypes.VARCHAR) @Enumerated(EnumType.STRING) @Column(nullable = false, length = 10) private CongestionLevel congestionLevel;
}
