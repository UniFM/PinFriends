package com.pinfriends.infra;

import com.pinfriends.common.ApiResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class HealthController {
    record Status(String status) {}

    @GetMapping("/api/v1/health")
    ApiResponse<Status> health() {
        return ApiResponse.success(new Status("UP"));
    }
}
