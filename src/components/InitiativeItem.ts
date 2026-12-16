export type StatusTone = "buff" | "control" | "debuff" | "lethal";
export type StatusDurationUnit = "round" | "minute";

export interface StatusRollEffect {
  target: string;
  flatBonus?: number;
  bonusDice?: string;
  rollMode?: "advantage" | "disadvantage" | "none";
}

export interface StatusMechanicalEffects {
  rollEffects?: StatusRollEffect[];
  acMod?: number;
  speedMod?: number;
  tempHp?: number;
}

export interface TokenStatus {
  name: string;
  duration: number;
  unit?: StatusDurationUnit;
  iconUrl?: string;
  iconKey?: string;
  customStatusId?: string;
  tone?: StatusTone;
  description?: string;
  source?: string;
  effects?: StatusMechanicalEffects;
  isConcentration?: boolean;
  linkedCasterId?: string;
  linkedCasterName?: string;
}

function cleanStatusEffects(effects?: StatusMechanicalEffects): StatusMechanicalEffects | undefined {
  if (!effects || typeof effects !== "object") return undefined;
  const out: StatusMechanicalEffects = {};
  if (typeof effects.acMod === "number" && effects.acMod !== 0) out.acMod = effects.acMod;
  if (typeof effects.speedMod === "number" && effects.speedMod !== 0) out.speedMod = effects.speedMod;
  if (typeof effects.tempHp === "number" && effects.tempHp > 0) out.tempHp = effects.tempHp;
  if (Array.isArray(effects.rollEffects)) {
    const cleanedRolls = effects.rollEffects
      .filter((r) => r && typeof r.target === "string" && r.target.trim())
      .map((r) => {
        const entry: StatusRollEffect = { target: r.target.trim() };
        if (typeof r.flatBonus === "number" && r.flatBonus !== 0) entry.flatBonus = r.flatBonus;
        if (typeof r.bonusDice === "string" && r.bonusDice.trim()) entry.bonusDice = r.bonusDice.trim();
        if (r.rollMode === "advantage" || r.rollMode === "disadvantage") entry.rollMode = r.rollMode;
        return entry;
      })
      .filter((r) => r.flatBonus !== undefined || r.bonusDice !== undefined || r.rollMode !== undefined);
    if (cleanedRolls.length > 0) out.rollEffects = cleanedRolls;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

// Remove undefined fields and avoid duplicating base64 iconUrl onto individual tokens when customStatusId exists
export function cleanTokenStatus(status: TokenStatus): TokenStatus {
  const cleaned: TokenStatus = {
    name: status.name,
    duration: status.duration,
  };
  if (status.unit) cleaned.unit = status.unit;
  if (status.customStatusId) cleaned.customStatusId = status.customStatusId;
  if (status.iconUrl) {
    const isLargeDataUrl = status.iconUrl.startsWith("data:") && status.iconUrl.length > 300;
    if (!status.customStatusId || !isLargeDataUrl) {
      cleaned.iconUrl = status.iconUrl;
    }
  }
  if (status.iconKey) cleaned.iconKey = status.iconKey;
  if (status.tone) cleaned.tone = status.tone;
  if (status.description) cleaned.description = status.description;
  if (status.source) cleaned.source = status.source;
  const cleanedEffects = cleanStatusEffects(status.effects);
  if (cleanedEffects) cleaned.effects = cleanedEffects;
  if (status.isConcentration) cleaned.isConcentration = true;
  if (status.linkedCasterId) cleaned.linkedCasterId = status.linkedCasterId;
  if (status.linkedCasterName) cleaned.linkedCasterName = status.linkedCasterName;
  return cleaned;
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
