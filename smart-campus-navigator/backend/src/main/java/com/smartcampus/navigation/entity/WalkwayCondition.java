package com.smartcampus.navigation.entity;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity @Table(name="walkway_conditions") @Getter @Setter @NoArgsConstructor
public class WalkwayCondition {
    @Id private Long id;
    @Column(nullable=false) private boolean blocked;
    @JdbcTypeCode(SqlTypes.VARCHAR) @Enumerated(EnumType.STRING)
    @Column(nullable=false,length=10) private CongestionLevel congestionLevel = CongestionLevel.LOW;
}
