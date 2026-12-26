import type { Config } from '@/state/configStore';
import { ConfigSchema } from '@/state/configStore';

// Key under which the pre-demo config snapshot is stored in sessionStorage.
// Demo mode temporarily overwrites the persisted config; this snapshot lets us
// restore the user's real selection after a reload mid-demo.
export const PRE_DEMO_CONFIG_KEY = 'thebrain-pre-demo-config';

export function savePreDemoSnapshot(config: Config): void {
  try {
    sessionStorage.setItem(PRE_DEMO_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // sessionStorage may be unavailable or quota-exceeded; best-effort only.
  }
}

export function restorePreDemoSnapshot(): Config | null {
  try {
    const raw = sessionStorage.getItem(PRE_DEMO_CONFIG_KEY);
    if (!raw) return null;
    const parsed = ConfigSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export function clearPreDemoSnapshot(): void {
  try {
    sessionStorage.removeItem(PRE_DEMO_CONFIG_KEY);
  } catch {
    // Best-effort only.
  }
}
