import { useEffect, useState } from "react";
import OBR, { isImage } from "@owlbear-rodeo/sdk";
import { getPluginId } from "../helpers/getPluginId";
import { isPlainObject } from "../helpers/isPlainObject";
import { sortFromOrder, useOrder } from "../classicInitiative/sceneOrder";
import { CustomStatusDef, STATUS_TONE_STYLES, findStatusDef } from "../helpers/statusConfig";
import { InitiativeItem, StatusTone, formatStatusDuration } from "../components/InitiativeItem";
import { StatusIcon } from "../components/StatusIcon";
import { extractCharacterSnapshot, CharacterSheetSnapshot } from "../helpers/characterSheetBridge";
import { openCenteredSubModal } from "../helpers/roomCollabStore";
import { UNIT_INSPECT_MODAL_ID } from "../modals/UnitInspectModal";
import { playClickSound } from "../helpers/sound";

function isMetadata(metadata: unknown): metadata is { count: string; active: boolean } {
  return isPlainObject(metadata) && typeof metadata.count === "string" && typeof metadata.active === "boolean";
}

export function TurnToast() {
  const [initiativeItems, setInitiativeItems] = useState<InitiativeItem[]>([]);
  const [sheetMap, setSheetMap] = useState<Record<string, CharacterSheetSnapshot>>({});
  const [customStatuses, setCustomStatuses] = useState<CustomStatusDef[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const order = useOrder();

  useEffect(() => {
    const fetchItems = async () => {
      const items = await OBR.scene.items.getItems();
      const list: InitiativeItem[] = [];
      const nextSheets: Record<string, CharacterSheetSnapshot> = {};

      for (const item of items) {
        if (isImage(item)) {
          const metadata = item.metadata[getPluginId("metadata")];
          if (isMetadata(metadata)) {
            list.push({
              id: item.id,
              count: metadata.count,
              url: item.image.url,
              name: (item as any).text?.plainText || item.name,
              visible: item.visible,
              active: metadata.active,
              ready: true,
              group: 0,
              groupIndex: 0,
              statuses: Array.isArray((metadata as any).statuses) ? (metadata as any).statuses : [],
            });
            nextSheets[item.id] = extractCharacterSnapshot(item);
          }
        }
      }
      setInitiativeItems(list);
      setSheetMap(nextSheets);
      setHasLoaded(true);
    };
    fetchItems();
    return OBR.scene.items.onChange(fetchItems);
  }, []);

  useEffect(() => {
    const loadRoomData = async () => {
      const meta = await OBR.room.getMetadata();
      const custom = meta[getPluginId("customStatuses")] as CustomStatusDef[] | undefined;
      if (Array.isArray(custom)) setCustomStatuses(custom);
    };
    loadRoomData();
  }, []);

  const sortedItems = sortFromOrder(initiativeItems, order);
  const activeIndex = sortedItems.findIndex((i) => i.active);

  useEffect(() => {
    if (hasLoaded && (activeIndex === -1 || sortedItems.length === 0)) {
      OBR.popover.close(getPluginId("turn-toast")).catch(() => {});
    }
  }, [hasLoaded, activeIndex, sortedItems.length]);

  if (activeIndex === -1 || sortedItems.length === 0) return null;

  const currentItem = sortedItems[activeIndex];
  const nextOne = sortedItems.length > 1 ? sortedItems[(activeIndex + 1) % sortedItems.length] : null;
  const nextTwo = sortedItems.length > 2 ? sortedItems[(activeIndex + 2) % sortedItems.length] : null;
  const activeStatuses = (currentItem.statuses || []).filter((s) => s.duration !== 0);
  const currentSheet = sheetMap[currentItem.id];
  const sheetConc = currentSheet?.concentratingSpell || null;

  const handleInspect = (tokenId: string) => {
    playClickSound();
    openCenteredSubModal(
      UNIT_INSPECT_MODAL_ID,
      `inspect=true&id=${encodeURIComponent(tokenId)}`,
      440,
      560
    );
  };

  // Build unified badge items for status strip and marquee
  const badgeNodes: Array<{
    key: string;
    label: string;
    durationText?: string;
    tone: StatusTone;
    iconKey?: string;
    iconUrl?: string;
  }> = [];

  if (sheetConc) {
    badgeNodes.push({
      key: "sheet-conc",
      label: `專注:${sheetConc.name}`,
      tone: "buff",
      iconKey: "concentration",
    });
  }
  if (currentSheet?.activeFormName) {
    badgeNodes.push({
      key: "sheet-form",
      label: currentSheet.activeFormName,
      tone: "control",
      iconKey: "sparkle",
    });
  }
  if (currentSheet && currentSheet.exhaustion > 0) {
    badgeNodes.push({
      key: "sheet-exh",
      label: `力竭 ${currentSheet.exhaustion}`,
      tone: "lethal",
      iconKey: "exhaustion",
    });
  }
  for (const st of activeStatuses) {
    const def = findStatusDef(st.name, customStatuses);
    badgeNodes.push({
      key: `st-${st.name}`,
      label: st.name,
      durationText: formatStatusDuration(st.duration, st.unit),
      tone: (st.tone || def?.tone || "control") as StatusTone,
      iconKey: st.iconKey || def?.iconKey,
      iconUrl: st.iconUrl || def?.iconUrl,
    });
  }

  const shouldMarquee = badgeNodes.length >= 2;

  const renderBadgeList = (suffix: string) => (
    <div className="flex items-center gap-1.5 pr-3 shrink-0">
      {badgeNodes.map((b) => {
        const style = STATUS_TONE_STYLES[b.tone];
        return (
          <span
            key={`${b.key}-${suffix}`}
            style={{ backgroundColor: style.bg, borderColor: style.border, color: style.color }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0"
          >
            <StatusIcon iconKey={b.iconKey} iconUrl={b.iconUrl} tone={b.tone} size={10} />
            <span>{b.label}</span>
            {b.durationText && <span className="font-mono opacity-80">{b.durationText}</span>}
          </span>
        );
      })}
    </div>
  );

  return (
    <div className="relative flex h-full w-full items-center justify-between gap-3 overflow-hidden rounded-xl border border-white/15 bg-[#1e2235] px-3.5 py-2 text-white shadow-2xl">
      {/* Current actor clickable section */}
      <button
        type="button"
        onClick={() => handleInspect(currentItem.id)}
        className="flex items-center gap-2.5 min-w-0 flex-1 text-left outline-none group"
      >
        <div className="relative shrink-0">
          <img
            src={currentItem.url}
            className={`h-11 w-11 rounded-full border-2 object-cover shadow-md group-hover:scale-105 transition-transform ${
              currentSheet?.heroicInspiration ? "border-amber-400 inspiration-halo" : "border-[#bb99ff]"
            }`}
            alt="current"
          />
        </div>

        <div className="flex flex-col min-w-0 flex-1 gap-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[10px] font-black text-[#bb99ff] shrink-0">當前回合</span>
            <span className="truncate text-sm font-black group-hover:text-[#bb99ff] transition-colors">
              {currentItem.name}
            </span>
          </div>

          {/* Smooth marquee for active statuses */}
          {badgeNodes.length > 0 ? (
            <div
              className="w-full overflow-hidden"
              style={{
                WebkitMaskImage: shouldMarquee
                  ? "linear-gradient(to right, transparent, black 6%, black 94%, transparent)"
                  : undefined,
              }}
            >
              {shouldMarquee ? (
                <div className="toast-marquee-track">
                  {renderBadgeList("a")}
                  {renderBadgeList("b")}
                </div>
              ) : (
                renderBadgeList("single")
              )}
            </div>
          ) : (
            <span className="text-[11px] text-gray-400 truncate">點擊頭像檢視單位狀態</span>
          )}
        </div>
      </button>

      {/* Upcoming two actors */}
      {(nextOne || nextTwo) && (
        <div className="flex items-center gap-1.5 pl-3 border-l border-white/10 shrink-0">
          {nextOne && (
            <button
              type="button"
              onClick={() => handleInspect(nextOne.id)}
              className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 transition-colors outline-none max-w-[100px]"
            >
              <img src={nextOne.url} className="h-6 w-6 rounded-full object-cover shrink-0" alt={nextOne.name} />
              <span className="truncate text-[11px] font-bold text-gray-200">{nextOne.name}</span>
            </button>
          )}
          {nextTwo && (
            <button
              type="button"
              onClick={() => handleInspect(nextTwo.id)}
              className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-white/5 hover:bg-white/15 border border-white/5 transition-colors outline-none opacity-75 hover:opacity-100 max-w-[92px]"
            >
              <img src={nextTwo.url} className="h-5 w-5 rounded-full object-cover shrink-0" alt={nextTwo.name} />
              <span className="truncate text-[11px] font-bold text-gray-300">{nextTwo.name}</span>
            </button>
          )}
        </div>
      )}

      {/* Compact close button */}
      <button
        type="button"
        onClick={() => OBR.popover.close(getPluginId("turn-toast"))}
        className="w-6 h-6 rounded-lg flex items-center justify-center text-white/40 hover:text-white hover:bg-white/10 transition-colors outline-none shrink-0"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 6 6 18" />
          <path d="m6 6 12 12" />
        </svg>
      </button>
    </div>
  );
}