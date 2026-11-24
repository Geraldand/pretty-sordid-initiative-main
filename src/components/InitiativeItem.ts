export type StatusTone = "buff" | "control" | "debuff" | "lethal";
export type StatusDurationUnit = "round" | "minute";

export interface TokenStatus {
  name: string;
  duration: number;
  unit?: StatusDurationUnit;
  iconUrl?: string;
  iconKey?: string;
  tone?: StatusTone;
  description?: string;
  isConcentration?: boolean;
}

export interface InitiativeItem {
  id: string;
  name: string;
  url: string;
  visible: boolean;
  active: boolean;
  count: string;
  ready: boolean;
  group: number;
  groupIndex: number;
  statuses?: TokenStatus[];
}

export function formatStatusDuration(duration: number, unit: StatusDurationUnit = "round"): string {
  if (duration < 0) return "常駐";
  if (unit === "minute") {
    if (duration >= 60) {
      const hrs = Math.floor(duration / 60);
      const mins = duration % 60;
      return mins > 0 ? `${hrs}時${mins}分` : `${hrs}小時`;
    }
    return `${duration}分`;
  }
  return `${duration}回`;
}