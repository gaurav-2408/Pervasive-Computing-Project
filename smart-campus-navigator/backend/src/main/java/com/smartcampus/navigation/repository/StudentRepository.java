package com.smartcampus.navigation.repository;
import com.smartcampus.navigation.entity.Student;
import org.springframework.data.jpa.repository.JpaRepository;
public interface StudentRepository extends JpaRepository<Student, Long> {}

