package com.example.belajar.auth;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    public record LoginRequest(@NotBlank String username, @NotBlank String password) {}
    public record RefreshRequest(@NotBlank String refreshToken) {}

    private record UserAccount(String sub, String username, String passwordHash, String role, String branchCode) {}

    private final JwtTokenService tokenService;
    private final PasswordHasher passwordHasher;
    private final Map<String, UserAccount> users;

    public AuthController(PasswordHasher hasher, JwtTokenService tokenService) {
        this.tokenService = tokenService;
        this.passwordHasher = hasher;
        this.users = Map.of(
                "teller.901", new UserAccount("usr-teller-1", "teller.901", hasher.hash("Kenari2026!"), "TELLER", "901"),
                "spv.901", new UserAccount("usr-spv-1", "spv.901", hasher.hash("KenariSpv2026!"), "SUPERVISOR", "901")
        );
    }

    @PostMapping("/login")
    public JwtTokenService.TokenPair login(@Valid @RequestBody LoginRequest req) {
        UserAccount user = users.get(req.username());
        if (user == null || !passwordHasher.verify(req.password(), user.passwordHash())) {
            ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED, "Username atau password salah.");
            pd.setType(URI.create("https://bankkenari.test/errors/invalid-credentials"));
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, pd.getDetail());
        }
        return tokenService.issue(user.sub(), user.role(), user.branchCode());
    }

    @PostMapping("/refresh")
    public JwtTokenService.TokenPair refresh(@Valid @RequestBody RefreshRequest req) {
        try {
            return tokenService.rotateRefresh(req.refreshToken());
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, ex.getMessage());
        }
    }

    @GetMapping("/me")
    public JwtTokenService.Claims me(@AuthenticationPrincipal Jwt jwt) {
        long exp = jwt.getExpiresAt() != null ? jwt.getExpiresAt().getEpochSecond() : 0L;
        return new JwtTokenService.Claims(
                jwt.getSubject(),
                jwt.getClaimAsString("role"),
                jwt.getClaimAsString("branchCode"),
                exp);
    }
}
