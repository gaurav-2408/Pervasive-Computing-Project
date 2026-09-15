package com.smartcampus.navigation.entity;

import jakarta.persistence.*;
import lombok.*;

@Entity @Table(name = "students") @Getter @Setter @NoArgsConstructor
public class Student {
    @Id private Long id;
    @Column(nullable = false, length = 100) private String name;
    @Column(nullable = false, length = 100) private String program;
}
