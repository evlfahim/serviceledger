import type { Service } from './schema.js';

export interface NextAction {
  priority: 'critical' | 'warning' | 'info' | 'ok';
  action: string;
  reason: string;
}

export interface NextActionOptions {
  staleDays?: number; // why-held considered stale after this many days (default 30)
  now?: Date;
}

export interface LatestCheckLike {
  ok: boolean;
  checkedAt: string;
  message: string;
}

function daysSince(iso: string, now: Date): number {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return Infinity;
  return (now.getTime() - t) / (1000 * 60 * 60 * 24);
}

function formatDuration(ms: number): string {
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.round(hrs / 24)}d`;
}

/**
 * Ranks failing health, missing owner, and stale why-held into one recommended action.
 * Priority: failing health > missing owner > stale why-held > ok.
 */
export function computeNextAction(
  service: Service,
  latestCheck: LatestCheckLike | null,
  opts: NextActionOptions = {},
): NextAction {
  const now = opts.now ?? new Date();
  const staleDays = opts.staleDays ?? 30;

  if (latestCheck && !latestCheck.ok) {
    const age = daysSince(latestCheck.checkedAt, now);
    const ageStr = age === Infinity ? 'unknown' : formatDuration((now.getTime() - Date.parse(latestCheck.checkedAt)));
    return {
      priority: 'critical',
      action: `Check/restart ${service.name}`,
      reason: `health failing since ${ageStr} (${latestCheck.message})`,
    };
  }

  const owner = (service.owner ?? '').trim();
  if (!owner || owner.toLowerCase() === 'unassigned') {
    return {
      priority: 'warning',
      action: `Assign an owner for ${service.name}`,
      reason: 'no owner set',
    };
  }

  const whyHeld = (service.whyHeld ?? '').trim();
  if (whyHeld) {
    const age = daysSince(service.updatedAt, now);
    if (age > staleDays) {
      return {
        priority: 'info',
        action: `Review why-held reason for ${service.name}`,
        reason: `why-held reason is ${Math.round(age)} days old`,
      };
    }
  } else {
    return {
      priority: 'info',
      action: `Record a why-held reason for ${service.name}`,
      reason: 'no why-held reason recorded',
    };
  }

  return {
    priority: 'ok',
    action: `${service.name} is healthy`,
    reason: 'no action needed',
  };
}

/** Convenience: derive the next action for a service from its latest health check row. */
export function nextActionFor(
  service: Service,
  latestCheck: LatestCheckLike | null,
  opts: NextActionOptions = {},
): NextAction {
  return computeNextAction(service, latestCheck, opts);
}
