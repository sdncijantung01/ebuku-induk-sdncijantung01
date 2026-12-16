<?php
declare(strict_types=1);

class RateLimiter
{
    public const MAX_ATTEMPTS = 5;
    public const LOCK_MINUTES = 15;

    public static function getClientIp(): string
    {
        if (!empty($_SERVER['HTTP_CF_CONNECTING_IP'])) {
            $ip = trim((string) $_SERVER['HTTP_CF_CONNECTING_IP']);
            if (filter_var($ip, FILTER_VALIDATE_IP)) {
                return $ip;
            }
        }
        if (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
            $parts = explode(',', (string) $_SERVER['HTTP_X_FORWARDED_FOR']);
            $ip = trim($parts[0]);
            if (filter_var($ip, FILTER_VALIDATE_IP)) {
                return $ip;
            }
        }
        return (string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
    }

    public static function getLockRemainingSeconds(PDO $pdo, string $ip, string $username): int
    {
        $stmt = $pdo->prepare(
            'SELECT locked_until, TIMESTAMPDIFF(SECOND, NOW(), locked_until) AS remaining
             FROM login_attempts
             WHERE ip_address = :ip AND username = :username
             LIMIT 1'
        );
        $stmt->execute(['ip' => $ip, 'username' => $username]);
        $row = $stmt->fetch();

        if (!$row || empty($row['locked_until'])) {
            return 0;
        }

        $remaining = (int) ($row['remaining'] ?? 0);
        if ($remaining <= 0) {
            // Kunci sudah kedaluwarsa, reset
            self::reset($pdo, $ip, $username);
            return 0;
        }

        return $remaining;
    }

    public static function recordFailure(PDO $pdo, string $ip, string $username): array
    {
        $stmt = $pdo->prepare(
            'SELECT id, attempts FROM login_attempts
             WHERE ip_address = :ip AND username = :username
             LIMIT 1'
        );
        $stmt->execute(['ip' => $ip, 'username' => $username]);
        $row = $stmt->fetch();

        if ($row) {
            $attempts = (int) $row['attempts'] + 1;
            $locked = $attempts >= self::MAX_ATTEMPTS;

            if ($locked) {
                $upd = $pdo->prepare(
                    'UPDATE login_attempts
                     SET attempts = :attempts,
                         locked_until = DATE_ADD(NOW(), INTERVAL :mins MINUTE),
                         last_attempt = NOW()
                     WHERE id = :id'
                );
                $upd->execute([
                    'attempts' => $attempts,
                    'mins'     => self::LOCK_MINUTES,
                    'id'       => $row['id'],
                ]);
            } else {
                $upd = $pdo->prepare(
                    'UPDATE login_attempts
                     SET attempts = :attempts, last_attempt = NOW()
                     WHERE id = :id'
                );
                $upd->execute([
                    'attempts' => $attempts,
                    'id'       => $row['id'],
                ]);
            }
        } else {
            $attempts = 1;
            $locked = false;
            $ins = $pdo->prepare(
                'INSERT INTO login_attempts (ip_address, username, attempts, locked_until, last_attempt)
                 VALUES (:ip, :username, 1, NULL, NOW())'
            );
            $ins->execute(['ip' => $ip, 'username' => $username]);
        }

        return [
            'attempts'          => $attempts,
            'max_attempts'      => self::MAX_ATTEMPTS,
            'locked'            => $locked,
            'remaining_seconds' => $locked ? self::LOCK_MINUTES * 60 : 0,
        ];
    }

    public static function reset(PDO $pdo, string $ip, string $username): void
    {
        $stmt = $pdo->prepare(
            'DELETE FROM login_attempts WHERE ip_address = :ip AND username = :username'
        );
        $stmt->execute(['ip' => $ip, 'username' => $username]);
    }
}
