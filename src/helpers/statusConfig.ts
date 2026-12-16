import { StatusTone, StatusMechanicalEffects } from "../components/InitiativeItem";

export interface StatusDef {
  name: string;
  conditionId?: string;
  tone: StatusTone;
  iconKey: string;
  category: string;
  description: string;
  iconUrl?: string;
  effects?: StatusMechanicalEffects;
}

export interface CustomStatusDef {
  id?: string;
  name: string;
  iconUrl?: string;
  iconKey?: string;
  tone?: StatusTone;
  description?: string;
  category?: string;
  effects?: StatusMechanicalEffects;
}

export const STATUS_ROLL_TARGET_OPTIONS: Array<{ id: string; label: string; group: string }> = [
  { id: "all_d20", label: "全部檢定 (d20)", group: "通用與戰鬥" },
  { id: "all_attacks", label: "全部攻擊", group: "通用與戰鬥" },
  { id: "melee_attack", label: "近戰攻擊", group: "通用與戰鬥" },
  { id: "ranged_attack", label: "遠程攻擊", group: "通用與戰鬥" },
  { id: "spell_attack", label: "法術攻擊", group: "通用與戰鬥" },
  { id: "damage", label: "全部傷害", group: "通用與戰鬥" },
  { id: "melee_damage", label: "近戰傷害", group: "通用與戰鬥" },
  { id: "ranged_damage", label: "遠程傷害", group: "通用與戰鬥" },
  { id: "initiative", label: "先攻", group: "通用與戰鬥" },
  { id: "all_saves", label: "全部豁免", group: "豁免檢定" },
  { id: "save_str", label: "力量豁免", group: "豁免檢定" },
  { id: "save_dex", label: "敏捷豁免", group: "豁免檢定" },
  { id: "save_con", label: "體質豁免", group: "豁免檢定" },
  { id: "save_int", label: "智力豁免", group: "豁免檢定" },
  { id: "save_wis", label: "感知豁免", group: "豁免檢定" },
  { id: "save_cha", label: "魅力豁免", group: "豁免檢定" },
  { id: "check_str", label: "力量屬性檢定", group: "屬性檢定" },
  { id: "check_dex", label: "敏捷屬性檢定", group: "屬性檢定" },
  { id: "check_con", label: "體質屬性檢定", group: "屬性檢定" },
  { id: "check_int", label: "智力屬性檢定", group: "屬性檢定" },
  { id: "check_wis", label: "感知屬性檢定", group: "屬性檢定" },
  { id: "check_cha", label: "魅力屬性檢定", group: "屬性檢定" },
  { id: "all_skills", label: "全部技能", group: "指定技能" },
  { id: "skill_athletics", label: "運動（力量）", group: "指定技能" },
  { id: "skill_acrobatics", label: "特技（敏捷）", group: "指定技能" },
  { id: "skill_sleightOfHand", label: "巧手（敏捷）", group: "指定技能" },
  { id: "skill_stealth", label: "隱匿（敏捷）", group: "指定技能" },
  { id: "skill_arcana", label: "奧秘（智力）", group: "指定技能" },
  { id: "skill_history", label: "歷史（智力）", group: "指定技能" },
  { id: "skill_investigation", label: "調查（智力）", group: "指定技能" },
  { id: "skill_nature", label: "自然（智力）", group: "指定技能" },
  { id: "skill_religion", label: "宗教（智力）", group: "指定技能" },
  { id: "skill_animalHandling", label: "馴獸（感知）", group: "指定技能" },
  { id: "skill_insight", label: "洞悉（感知）", group: "指定技能" },
  { id: "skill_medicine", label: "醫療（感知）", group: "指定技能" },
  { id: "skill_perception", label: "察覺（感知）", group: "指定技能" },
  { id: "skill_survival", label: "生存（感知）", group: "指定技能" },
  { id: "skill_deception", label: "欺瞞（魅力）", group: "指定技能" },
  { id: "skill_intimidation", label: "威嚇（魅力）", group: "指定技能" },
  { id: "skill_performance", label: "表演（魅力）", group: "指定技能" },
  { id: "skill_persuasion", label: "說服（魅力）", group: "指定技能" },
];

export function formatStatusEffectsTags(
  effects?: StatusMechanicalEffects,
  statusName?: string
): string[] {
  const tags: string[] = [];
  if (effects?.acMod) tags.push(`AC ${effects.acMod > 0 ? `+${effects.acMod}` : effects.acMod}`);
  if (effects?.speedMod) tags.push(`速度 ${effects.speedMod > 0 ? `+${effects.speedMod}` : effects.speedMod}呎`);
  if (effects?.tempHp && effects.tempHp > 0) tags.push(`臨時HP +${effects.tempHp}`);

  if (Array.isArray(effects?.rollEffects) && effects!.rollEffects.length > 0) {
    for (const ef of effects!.rollEffects) {
      if (!ef?.target) continue;
      const tLabel =
        STATUS_ROLL_TARGET_OPTIONS.find((o) => o.id === ef.target)?.label || ef.target;
      const parts: string[] = [];
      if (ef.flatBonus) parts.push(ef.flatBonus > 0 ? `+${ef.flatBonus}` : `${ef.flatBonus}`);
      if (ef.bonusDice?.trim()) {
        const d = ef.bonusDice.trim();
        parts.push(d.startsWith("+") || d.startsWith("-") ? d : `+${d}`);
      }
      if (ef.rollMode === "advantage") parts.push("優勢");
      if (ef.rollMode === "disadvantage") parts.push("劣勢");
      if (parts.length > 0) tags.push(`${tLabel} ${parts.join(" ")}`);
    }
  } else if (statusName === "祝福") {
    tags.push("攻擊/豁免 +1d4");
  } else if (statusName === "詛咒") {
    tags.push("攻擊/豁免 -1d4");
  }

  return tags;
}

export const STATUS_TONE_STYLES: Record<
  StatusTone,
  {
    label: string;
    color: string;
    bg: string;
    border: string;
    glow: string;
  }
> = {
  buff: {
    label: "增益",
    color: "#34d399",
    bg: "rgba(16, 185, 129, 0.16)",
    border: "rgba(52, 211, 153, 0.45)",
    glow: "0 0 10px rgba(52, 211, 153, 0.28)",
  },
  control: {
    label: "控場",
    color: "#a78bfa",
    bg: "rgba(139, 92, 246, 0.18)",
    border: "rgba(167, 139, 250, 0.45)",
    glow: "0 0 10px rgba(167, 139, 250, 0.28)",
  },
  debuff: {
    label: "減益",
    color: "#fbbf24",
    bg: "rgba(245, 158, 11, 0.16)",
    border: "rgba(251, 191, 36, 0.45)",
    glow: "0 0 10px rgba(251, 191, 36, 0.25)",
  },
  lethal: {
    label: "致命",
    color: "#fb7185",
    bg: "rgba(244, 63, 94, 0.18)",
    border: "rgba(251, 113, 133, 0.48)",
    glow: "0 0 10px rgba(244, 63, 94, 0.3)",
  },
};

export const VECTOR_ICON_KEYS = [
  "concentration",
  "bless",
  "shield",
  "invisible",
  "flame",
  "bolt",
  "curse",
  "restrained",
  "grappled",
  "charmed",
  "prone",
  "frightened",
  "poisoned",
  "blinded",
  "deafened",
  "exhaustion",
  "incapacitated",
  "stunned",
  "paralyzed",
  "petrified",
  "unconscious",
  "skull",
  "heart",
  "sparkle",
] as const;

export const DEFAULT_STATUSES: StatusDef[] = [
  {
    name: "專注",
    tone: "buff",
    iconKey: "concentration",
    category: "增益",
    description: "維持專注法術中。承受傷害時需通過體質豁免，否則法術立即終止。",
  },
  {
    name: "祝福",
    tone: "buff",
    iconKey: "bless",
    category: "增益",
    description: "進行攻擊檢定與豁免檢定時，額外擲一顆 d4 並計入總結果。",
  },
  {
    name: "隱形",
    conditionId: "invisible",
    tone: "buff",
    iconKey: "invisible",
    category: "增益",
    description: "先攻與自身攻擊檢定具有優勢，針對你的攻擊檢定具有劣勢，且免疫需視線鎖定的效果。",
  },
  {
    name: "護盾",
    tone: "buff",
    iconKey: "shield",
    category: "增益",
    description: "獲得額外防禦護盾或傷害減免效果。",
  },
  {
    name: "束縛",
    conditionId: "restrained",
    tone: "control",
    iconKey: "restrained",
    category: "控場",
    description: "速度歸零且無法提升，自身攻擊檢定與敏捷豁免具劣勢，針對你的攻擊檢定具優勢。",
  },
  {
    name: "擒抱",
    conditionId: "grappled",
    tone: "control",
    iconKey: "grappled",
    category: "控場",
    description: "速度歸零，攻擊擒抱者以外的目標具有劣勢，且可被擒抱者拖曳移動。",
  },
  {
    name: "魅惑",
    conditionId: "charmed",
    tone: "control",
    iconKey: "charmed",
    category: "控場",
    description: "無法攻擊魅惑者或對其施加有害效果，魅惑者對你進行社交互動檢定具優勢。",
  },
  {
    name: "倒地",
    conditionId: "prone",
    tone: "control",
    iconKey: "prone",
    category: "控場",
    description: "僅能爬行且起身耗費半數移動力，自身攻擊具劣勢，五呎內受擊具優勢、超過五呎受擊具劣勢。",
  },
  {
    name: "詛咒",
    tone: "debuff",
    iconKey: "curse",
    category: "減益",
    description: "受邪惡術法侵擾，攻擊、屬性檢定或豁免可能承受減值或劣勢。",
  },
  {
    name: "恐慌",
    conditionId: "frightened",
    tone: "debuff",
    iconKey: "frightened",
    category: "減益",
    description: "目視恐懼來源時屬性與攻擊檢定具劣勢，且無法自願朝恐懼來源方向靠近。",
  },
  {
    name: "中毒",
    conditionId: "poisoned",
    tone: "debuff",
    iconKey: "poisoned",
    category: "減益",
    description: "自身的所有攻擊檢定與屬性檢定均具有劣勢。",
  },
  {
    name: "目盲",
    conditionId: "blinded",
    tone: "debuff",
    iconKey: "blinded",
    category: "減益",
    description: "無法視物且依賴視覺的檢定自動失敗，自身攻擊具劣勢，針對你的攻擊具優勢。",
  },
  {
    name: "耳聾",
    conditionId: "deafened",
    tone: "debuff",
    iconKey: "deafened",
    category: "減益",
    description: "無法聽見聲音，依賴聽覺的屬性檢定自動失敗。",
  },
  {
    name: "力竭",
    conditionId: "exhaustion",
    tone: "debuff",
    iconKey: "exhaustion",
    category: "減益",
    description: "每級所有 d20 檢定減 2、移動速度減 5 呎，累積至 6 級立即死亡。",
  },
  {
    name: "失能",
    conditionId: "incapacitated",
    tone: "lethal",
    iconKey: "incapacitated",
    category: "致命",
    description: "無法採取動作、附贈動作與反應，專注立即中斷且無法言語，先攻檢定具劣勢。",
  },
  {
    name: "震懾",
    conditionId: "stunned",
    tone: "lethal",
    iconKey: "stunned",
    category: "致命",
    description: "陷入失能，力量與敏捷豁免自動失敗，針對你的攻擊檢定具有優勢。",
  },
  {
    name: "麻痺",
    conditionId: "paralyzed",
    tone: "lethal",
    iconKey: "paralyzed",
    category: "致命",
    description: "陷入失能且速度歸零，力敏豁免自動失敗，受擊具優勢且五呎內命中視為重擊。",
  },
  {
    name: "石化",
    conditionId: "petrified",
    tone: "lethal",
    iconKey: "petrified",
    category: "致命",
    description: "陷入失能且速度歸零，力敏豁免失敗且受擊具優勢，但獲得全傷害抗性與中毒免疫。",
  },
  {
    name: "昏迷",
    conditionId: "unconscious",
    tone: "lethal",
    iconKey: "unconscious",
    category: "致命",
    description: "陷入失能、倒地與無知覺，力敏豁免自動失敗，受擊具優勢且五呎內命中視為重擊。",
  },
];

export function findStatusDef(
  name: string,
  customStatuses: CustomStatusDef[] = [],
  customStatusId?: string
): StatusDef | CustomStatusDef | undefined {
  if (customStatusId) {
    const byId = customStatuses.find((c) => c.id === customStatusId || c.name === customStatusId);
    if (byId) return byId;
  }
  return (
    DEFAULT_STATUSES.find((s) => s.name === name) ||
    customStatuses.find((c) => c.name === name)
  );
}