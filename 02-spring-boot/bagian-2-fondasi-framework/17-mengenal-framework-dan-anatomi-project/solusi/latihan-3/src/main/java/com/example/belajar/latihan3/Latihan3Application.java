package com.example.belajar.latihan3;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
public class Latihan3Application {
    public static void main(String[] args) {
        SpringApplication.run(Latihan3Application.class, args);
    }

    @RestController
    static class RuntimeController {
        @GetMapping("/api/v1/runtime-info")
        RuntimeInfo info() {
            var thread = Thread.currentThread();
            return new RuntimeInfo(thread.isVirtual(), thread.toString());
        }
    }

    record RuntimeInfo(boolean virtualThread, String threadName) {
    }
}
