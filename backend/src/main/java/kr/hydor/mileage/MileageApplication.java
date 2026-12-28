package kr.hydor.mileage;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

// 해양안전 마일리지 서버 (베타). 화면(frontend)의 모의 서버(mockServer.js)가 하던 일을 실제 서버로 옮긴 것.
@SpringBootApplication
public class MileageApplication {
    public static void main(String[] args) {
        SpringApplication.run(MileageApplication.class, args);
    }
}
