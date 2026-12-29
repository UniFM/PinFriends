package com.pinfriends.infra;

import io.minio.MinioClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.HealthIndicator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class StorageConfig {
    @Bean
    MinioClient storageClient(@Value("${storage.endpoint}") String endpoint,
                              @Value("${storage.user}") String user,
                              @Value("${storage.password}") String password) {
        return MinioClient.builder().endpoint(endpoint).credentials(user, password).build();
    }

    @Bean
    HealthIndicator objectStorage(MinioClient client) {
        return () -> {
            try {
                client.listBuckets();
                return Health.up().build();
            } catch (Exception e) {
                return Health.down(e).build();
            }
        };
    }
}
