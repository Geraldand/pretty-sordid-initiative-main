import { useEffect, useState, useMemo } from "react";
import OBR, { isImage } from "@owlbear-rodeo/sdk";
import { getPluginId } from "../helpers/getPluginId";
import { isPlainObject } from "../helpers/isPlainObject";
import { sortFromOrder, useOrder } from "../classicInitiative/sceneOrder";
import { dndTips } from "../helpers/dndTips";

function isMetadata(metadata: unknown): metadata is { count: string; active: boolean } {
  return isPlainObject(metadata) && typeof metadata.count === "string" && typeof metadata.active === "boolean";
}

export function TurnToast() {
  const [initiativeItems, setInitiativeItems] = useState<any[]>([]);
  const order = useOrder();
  
  const tip = useMemo(() => dndTips[Math.floor(Math.random() * dndTips.length)], []);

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
              name: item.text.plainText || item.name,
              active: metadata.active,
            });
          }
        }
      }
      setInitiativeItems(list);
    };
    fetchItems();
    
    // Automatically update when items change without re-opening popover
    return OBR.scene.items.onChange(fetchItems);
  }, []);

  const sortedItems = sortFromOrder(initiativeItems, order);
  const activeIndex = sortedItems.findIndex(i => i.active);
  if (activeIndex === -1 || sortedItems.length === 0) return null;

  const currentItem = sortedItems[activeIndex];
  const nextItem = sortedItems.length > 1 ? sortedItems[(activeIndex + 1) % sortedItems.length] : null;
  const nextNextItem = sortedItems.length > 2 ? sortedItems[(activeIndex + 2) % sortedItems.length] : null;

  return (
    <div className="relative flex h-full w-full flex-col justify-center overflow-hidden rounded-lg border border-white/10 bg-[#222639] p-4 text-white shadow-lg">
      <button 
        onClick={() => OBR.popover.close(getPluginId("turn-toast"))} 
        className="absolute right-2 top-2 text-white/40 hover:text-white outline-none transition-colors"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
      </button>

      <div className={`flex items-center gap-3 ${nextItem ? "mb-2 border-b border-white/10 pb-2" : ""}`}>
        <img src={currentItem.url} className="h-12 w-12 rounded-full border-2 border-blue-400 object-cover" alt="current" />
        <div className="flex flex-1 flex-col overflow-hidden">
          <span className="text-xs font-bold text-blue-400">當前回合</span>
          <span className="truncate text-xl font-bold">{currentItem.name}</span>
        </div>
      </div>

      {nextItem && (
        <div className="flex items-center gap-2 opacity-85">
          <span className="min-w-[42px] text-sm font-bold">下一位</span>
          <img src={nextItem.url} className="h-6 w-6 rounded-full object-cover" alt="next" />
          {/* Increase max width from 70px to 120px */}
          <span className="max-w-[120px] truncate text-sm">{nextItem.name}</span>
          {nextNextItem && (
            <>
              <span className="text-sm opacity-50">&raquo;</span>
              <img src={nextNextItem.url} className="h-6 w-6 rounded-full object-cover" alt="next next" />
            </>
          )}
        </div>
      )}

      {/* Increase line-clamp from 2 to 3 */}
      <div className="mt-2 line-clamp-3 text-sm font-medium text-gray-200 tracking-wide">
        {tip}
      </div>
    </div>
  );
}