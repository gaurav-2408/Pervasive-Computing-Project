package com.smartcampus.navigation.config;
import java.time.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
@Configuration
public class TimeConfig {
    @Bean public Clock campusClock(@Value("${campus.zone}") String zone) {
        return Clock.system(ZoneId.of(zone));
    }
}

