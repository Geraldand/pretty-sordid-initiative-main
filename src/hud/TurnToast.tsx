// src/hud/TurnToast.tsx
import { useEffect, useState, useMemo } from "react";
import OBR, { isImage } from "@owlbear-rodeo/sdk";
import { getPluginId } from "../helpers/getPluginId";
import { isPlainObject } from "../helpers/isPlainObject";
import { sortFromOrder, useOrder } from "../classicInitiative/sceneOrder";
import { dndTips } from "../helpers/dndTips";
import { DEFAULT_STATUSES } from "../helpers/statusConfig";
import Tooltip from "@mui/material/Tooltip";
import { TokenStatus } from "../components/InitiativeItem";

function isMetadata(metadata: unknown): metadata is { count: string; active: boolean } {
  return isPlainObject(metadata) && typeof metadata.count === "string" && typeof metadata.active === "boolean";
}

export function TurnToast() {
  const [initiativeItems, setInitiativeItems] = useState<any[]>([]);
  const [customStatuses, setCustomStatuses] = useState<any[]>([]);
  const order = useOrder();
  const tip = useMemo(() => dndTips[Math.floor(Math.random() * dndTips.length)], []);

  // 讀取場上 Token 狀態
  useEffect(() => {
    const fetchItems = async () => {
      const items = await OBR.scene.items.getItems();
      const list: any[] = [];
      for (const item of items) {
        if (isImage(item)) {
          const metadata = item.metadata[getPluginId("metadata")];
          if (isMetadata(metadata)) {
            list.push({
              id: item.id,
              count: metadata.count,
              url: item.image.url,
              name: (item as any).text?.plainText || item.name,
              active: metadata.active,
              statuses: (metadata as any).statuses || [],
            });
          }
        }
      }
      setInitiativeItems(list);
    };
    fetchItems();
    return OBR.scene.items.onChange(fetchItems);
  }, []);

  // 讀取自訂狀態列表以便抓取圖示與說明
  useEffect(() => {
    const loadRoomData = async () => {
      const meta = await OBR.room.getMetadata();
      const custom = meta[getPluginId("customStatuses")] as any[];
      if (custom) setCustomStatuses(custom);
    };
    loadRoomData();
  }, []);

  const sortedItems = sortFromOrder(initiativeItems, order);
  const activeIndex = sortedItems.findIndex(i => i.active);

  if (activeIndex === -1 || sortedItems.length === 0) return null;

  const currentItem = sortedItems[activeIndex];
  const nextItem = sortedItems.length > 1 ? sortedItems[(activeIndex + 1) % sortedItems.length] : null;

  const rawActiveStatuses: TokenStatus[] = (currentItem?.statuses || []).filter((s: TokenStatus) => s.duration !== 0);

  let displayStatus: TokenStatus | null = null;
  if (rawActiveStatuses.length > 0) {
    const concentrationStatuses = rawActiveStatuses.filter(s => s.isConcentration);
    
    if (concentrationStatuses.length > 0) {
      const randomIndex = Math.floor(Math.random() * concentrationStatuses.length);
      displayStatus = concentrationStatuses[randomIndex];
    } else {
      const randomIndex = Math.floor(Math.random() * rawActiveStatuses.length);
      displayStatus = rawActiveStatuses[randomIndex];
    }
  }

  // 封裝眼睛圖示為共用元件
  const EyeIcon = () => (
    <svg className="text-yellow-400 opacity-90 shrink-0" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/>
      <circle cx="12" cy="12" r="3"/>
    </svg>
  );

  // 準備帶有圖示的跑馬燈內容
  const marqueeContent = (
    <div className="flex items-center gap-6 shrink-0 px-3">
      {rawActiveStatuses.map((s, idx) => {
        const def = DEFAULT_STATUSES.find(d => d.name === s.name) || customStatuses.find(c => c.name === s.name);
        const iconUrl = s.iconUrl || def?.iconUrl;
        return (
          <div key={idx} className="flex items-center gap-1.5 shrink-0">
            {s.isConcentration && <EyeIcon />}
            {iconUrl ? (
              <img src={iconUrl} className="w-4 h-4 opacity-90 drop-shadow-sm object-cover rounded-full" alt={s.name} />
            ) : (
              <div className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center text-[9px] font-bold"> </div>
            )}
            <span>{s.name} ({s.duration === -1 ? '無限' : `${s.duration} 回合`})</span>
          </div>
        );
      })}
      {/* 增加每輪跑馬燈的垂直間隔線 */}
      <div className="w-[1px] h-4 bg-white/20 mx-2"></div>
    </div>
  );

  return (
    <div className="relative flex h-full w-full flex-col justify-center overflow-hidden rounded-lg border border-white/10 bg-[#222639] p-4 text-white shadow-lg">
      <button
        onClick={() => OBR.popover.close(getPluginId("turn-toast"))}
        className="absolute right-2 top-2 text-white/40 hover:text-white outline-none transition-colors"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
      </button>

      <div className={`flex items-start gap-3 ${nextItem ? "mb-2 border-b border-white/10 pb-2" : ""}`}>
        <img src={currentItem.url} className="h-12 w-12 mt-1 rounded-full border-2 border-blue-400 object-cover shrink-0" alt="current" />
        
        <div className="flex flex-1 flex-col overflow-hidden mt-1 min-w-0">
          <span className="text-xs font-bold text-blue-400">當前行動</span>
          <span className="truncate text-xl font-bold">{currentItem.name}</span>
        </div>
        
        {displayStatus && (() => {
          const def = DEFAULT_STATUSES.find(d => d.name === displayStatus?.name) || customStatuses.find(c => c.name === displayStatus?.name);
          const iconUrl = displayStatus.iconUrl || def?.iconUrl;
          const desc = def?.description;

          return (
            <Tooltip title={desc || "無說明"} placement="bottom-end" arrow>
              <div className="flex items-center gap-3 shrink-0 ml-auto pl-4 border-l border-white/10 cursor-help max-w-[180px]">
                <div className="flex flex-col items-end overflow-hidden">
                  <span className="text-[16px] font-bold text-blue-100 truncate w-full text-right">{displayStatus.name}</span>
                  <span className="text-[12px] font-mono text-blue-300 flex items-center justify-end gap-1.5 whitespace-nowrap">
                    {displayStatus.isConcentration && <EyeIcon/>}
                    {displayStatus.isConcentration && <span></span>}
                    <span>{displayStatus.duration === -1 ? '∞' : displayStatus.duration} 回</span>
                  </span>
                </div>
                {iconUrl ? (
                  <img src={iconUrl} alt={displayStatus.name} className="w-14 h-14 opacity-90 drop-shadow-md shrink-0 object-cover rounded-full" />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center text-[12px] font-bold text-white shrink-0">自訂</div>
                )}
              </div>
            </Tooltip>
          );
        })()}
      </div>

      {nextItem && (
        <div className="flex items-center gap-2 opacity-85 mt-1 shrink-0">
          <span className="min-w-[42px] text-sm font-bold">下一位:</span>
          <img src={nextItem.url} className="h-6 w-6 rounded-full object-cover shrink-0" alt="next" />
          <span className="max-w-[150px] truncate text-sm">{nextItem.name}</span>
        </div>
      )}
      {displayStatus && rawActiveStatuses.length > 0 ? (
        <div className="relative w-full mt-1 text-[13px] font-medium text-blue-200 overflow-hidden flex">
          <div className="animate-marquee flex shrink-0">
            {marqueeContent}
            {marqueeContent}
          </div>
        </div>
      ) : (
        <div className="line-clamp-2 text-sm font-medium text-gray-400 tracking-wide mt-1">
          {tip}
        </div>
      )}
    </div>
  );
}