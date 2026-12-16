<?php
declare(strict_types=1);

class AuditLogger
{
    public static function log(
        PDO $pdo,
        ?int $userId,
        string $username,
        string $action,
        string $entity,
        string|int|null $entityId = null,
        mixed $details = null
    ): void {
        try {
            $ip = RateLimiter::getClientIp();
            $detailsStr = null;
            if ($details !== null) {
                $detailsStr = is_string($details)
                    ? $details
                    : json_encode($details, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            }

            $stmt = $pdo->prepare(
                'INSERT INTO audit_logs (user_id, username, action, entity, entity_id, details, ip_address, created_at)
                 VALUES (:user_id, :username, :action, :entity, :entity_id, :details, :ip, NOW())'
            );
            $stmt->execute([
                'user_id'   => $userId,
                'username'  => $username,
                'action'    => $action,
                'entity'    => $entity,
                'entity_id' => $entityId !== null ? (string) $entityId : null,
                'details'   => $detailsStr,
                'ip'        => $ip,
            ]);
        } catch (Throwable) {
            // Jangan gagalkan operasi utama jika logging bermasalah
        }
    }
}
