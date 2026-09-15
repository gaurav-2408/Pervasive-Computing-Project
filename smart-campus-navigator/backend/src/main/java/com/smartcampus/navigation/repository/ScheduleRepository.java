package com.smartcampus.navigation.repository;
import com.smartcampus.navigation.entity.Schedule;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface ScheduleRepository extends JpaRepository<Schedule, Long> {
    List<Schedule> findByStudentId(Long studentId);
}

