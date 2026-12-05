import type { DbClient } from "./db";
import { query } from "./db";

export interface AuditInput {
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  beforeState?: unknown;
  afterState?: unknown;
}

export async function writeAuditLog(input: AuditInput, dbClient?: DbClient): Promise<void> {
  const runner = dbClient ?? { query };
  await runner.query(
    `INSERT INTO audit_logs (
       actor_user_id, actor_role, action, resource_type, resource_id,
       ip_address, user_agent, before_state, after_state
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      input.actorUserId ?? null,
      input.actorRole ?? null,
      input.action,
      input.resourceType,
      input.resourceId ?? null,
      input.ipAddress ?? null,
      input.userAgent ?? null,
      input.beforeState !== undefined ? JSON.stringify(input.beforeState) : null,
      input.afterState !== undefined ? JSON.stringify(input.afterState) : null,
    ]
  );
}
