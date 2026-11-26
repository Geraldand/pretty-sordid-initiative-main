export type StatusTone = "buff" | "control" | "debuff" | "lethal";
export type StatusDurationUnit = "round" | "minute";

// Remove undefined fields before writing status objects to scene metadata
export function cleanTokenStatus(status: TokenStatus): TokenStatus {
  const cleaned: TokenStatus = {
    name: status.name,
    duration: status.duration,
  };
  if (status.unit) cleaned.unit = status.unit;
  if (status.iconUrl) cleaned.iconUrl = status.iconUrl;
  if (status.iconKey) cleaned.iconKey = status.iconKey;
  if (status.tone) cleaned.tone = status.tone;
  if (status.description) cleaned.description = status.description;
  if (status.isConcentration) cleaned.isConcentration = true;
  if (status.linkedCasterId) cleaned.linkedCasterId = status.linkedCasterId;
  if (status.linkedCasterName) cleaned.linkedCasterName = status.linkedCasterName;
  return cleaned;
}
export interface TokenStatus {
  name: string;
  duration: number;
  unit?: StatusDurationUnit;
  iconUrl?: string;
  iconKey?: string;
  tone?: StatusTone;
  description?: string;
  isConcentration?: boolean;
  linkedCasterId?: string;
  linkedCasterName?: string;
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