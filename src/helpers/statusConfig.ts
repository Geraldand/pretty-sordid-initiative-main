// src/helpers/statusConfig.ts

export const DEFAULT_STATUSES = [
  { name: "束縛", iconUrl: "/statuses/restrained.webp", description: "速度歸零且無法提升，自身的攻擊檢定與敏捷豁免具劣勢，遭受的攻擊檢定具優勢。" },
  { name: "昏迷", iconUrl: "/statuses/unconscious.webp", description: "陷入失能、倒地與無知覺，速度歸零，力敏豁免自動失敗，遭受攻擊具優勢且五呎內命中視為爆擊。" },
  { name: "倒地", iconUrl: "/statuses/prone.webp", description: "僅能爬行且起立需花費半數移動力，自身攻擊具劣勢，五呎內受擊具優勢、超過五呎受擊具劣勢。" },
  { name: "恐慌", iconUrl: "/statuses/frightened.webp", description: "目視恐懼來源時屬性檢定與攻擊檢定具劣勢，且無法自願朝恐懼來源方向移動靠近。" },
  { name: "力竭", iconUrl: "/statuses/exhaustion.webp", description: "依等級疊加扣減二十面骰檢定與移動速度，長休可逐級消除，累積至六級直接死亡。" },
  { name: "中毒", iconUrl: "/statuses/poisoned.webp", description: "自身的所有攻擊檢定與屬性檢定均具有劣勢。" },
  { name: "失能", iconUrl: "/statuses/incapacitated.webp", description: "無法採取動作、附贈動作與反應，中斷專注且無法言語，投擲先攻時具劣勢。" },
  { name: "目盲", iconUrl: "/statuses/blinded.webp", description: "無法視物且依賴視覺的屬性檢定自動失敗，自身攻擊檢定具劣勢，遭受攻擊具優勢。" },
  { name: "石化", iconUrl: "/statuses/petrified.webp", description: "化為十倍重的無生實體並陷入失能，速度歸零，力敏豁免失敗且受擊具優勢，但獲得全傷害抗性與中毒免疫。" },
  { name: "耳聾", iconUrl: "/statuses/deafened.webp", description: "無法聽見聲音，且任何需要依賴聽覺的屬性檢定自動失敗。" },
  { name: "麻痺", iconUrl: "/statuses/paralyzed.webp", description: "陷入失能且速度歸零，力量與敏捷豁免自動失敗，遭受攻擊具優勢且五呎內命中視為重擊。" },
  { name: "震懾", iconUrl: "/statuses/stunned.webp", description: "陷入失能，力量與敏捷豁免自動失敗，且針對你的攻擊檢定具有優勢。" },
  { name: "魅惑", iconUrl: "/statuses/charmed.webp", description: "無法攻擊魅惑者或對其施加傷害性效果，且魅惑者對你進行社交互動檢定時具有優勢。" },
  { name: "擒抱", iconUrl: "/statuses/grappled.webp", description: "速度歸零，攻擊擒抱者以外的目標具有劣勢，且可被擒抱者減速拖曳移動。" },
  { name: "隱形", iconUrl: "/statuses/invisible.webp", description: "投擲先攻與自身攻擊具優勢，受擊具劣勢，且免疫需依賴視線鎖定才能生效的效果。" },
];