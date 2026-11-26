package com.smartcampus.navigation;

import org.springframework.boot.SpringApplication;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@EnableScheduling
@SpringBootApplication
public class NavigationApplication {
    public static void main(String[] args) {
        SpringApplication.run(NavigationApplication.class, args);
    }
}
