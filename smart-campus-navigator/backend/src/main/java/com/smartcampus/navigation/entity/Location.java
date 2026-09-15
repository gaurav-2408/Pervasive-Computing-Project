package com.smartcampus.navigation.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity @Table(name = "locations") @Getter @Setter @NoArgsConstructor
public class Location {
    @Id private Long id;
    @Column(nullable = false, length = 100) private String name;
    @Column(nullable = false) private double latitude;
    @Column(nullable = false) private double longitude;
    @JdbcTypeCode(SqlTypes.VARCHAR) @Enumerated(EnumType.STRING) @Column(nullable = false, length = 30) private LocationType type;
    @Column(nullable = false, length = 300) private String description;
}
