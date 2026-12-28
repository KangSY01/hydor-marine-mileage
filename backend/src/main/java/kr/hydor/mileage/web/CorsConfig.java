package kr.hydor.mileage.web;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

// 화면이 다른 주소(예: Vite 개발 서버)에서 열려도 API를 부를 수 있게 허용.
// 관리자 로그인·권한은 아직 모의라서, 실제 운영 전에는 인증과 함께 허용 주소를 좁혀야 한다.
@Configuration
public class CorsConfig implements WebMvcConfigurer {
    @Value("${app.cors.allowed-origins:*}") private String origins;

    @Override
    public void addCorsMappings(CorsRegistry r) {
        r.addMapping("/api/**").allowedOriginPatterns(origins.split(",")).allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE");
    }
}
