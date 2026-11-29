import { useEffect, useState, useRef } from "react";
import OBR, { isImage, Metadata } from "@owlbear-rodeo/sdk";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import SkipPreviousRoundedIcon from "@mui/icons-material/SkipPreviousRounded";
import SkipNextRoundedIcon from "@mui/icons-material/SkipNextRounded";
import { getPluginId } from "../helpers/getPluginId";
import { isPlainObject } from "../helpers/isPlainObject";
import { sortFromOrder, useOrder } from "../classicInitiative/sceneOrder";
import { CustomStatusDef, STATUS_TONE_STYLES, findStatusDef } from "../helpers/statusConfig";
import { InitiativeItem, StatusTone, formatStatusDuration } from "../components/InitiativeItem";
import { StatusIcon } from "../components/StatusIcon";
import { extractCharacterSnapshot, CharacterSheetSnapshot } from "../helpers/characterSheetBridge";
import { getBoundTokenId, openCenteredSubModal } from "../helpers/roomCollabStore";
import {
  CombatEventEntry,
  extractCombatEventsFromSceneMeta,
  stepCombatTurnFromScene,
} from "../helpers/turnEngine";
import { UNIT_INSPECT_MODAL_ID } from "../modals/UnitInspectModal";
import { playClickSound } from "../helpers/sound";

function isMetadata(metadata: unknown): metadata is { count: string; active: boolean } {
  return isPlainObject(metadata) && typeof metadata.count === "string" && typeof metadata.active === "boolean";
}

export function TurnToast() {
  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");
  const [initiativeItems, setInitiativeItems] = useState<InitiativeItem[]>([]);
  const [combatEvents, setCombatEvents] = useState<CombatEventEntry[]>([]);
  const [sheetMap, setSheetMap] = useState<Record<string, CharacterSheetSnapshot>>({});
  const [customStatuses, setCustomStatuses] = useState<CustomStatusDef[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isStepping, setIsStepping] = useState(false);
  const [shouldMarquee, setShouldMarquee] = useState(false);

  const statusContainerRef = useRef<HTMLDivElement | null>(null);
  const statusContentRef = useRef<HTMLDivElement | null>(null);
  const order = useOrder();

  useEffect(() => {
    OBR.player.getRole().then(setRole);
    const unsubRole = OBR.player.onChange((p) => setRole(p.role));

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
    const unsubItems = OBR.scene.items.onChange(fetchItems);

    const applySceneMeta = (meta: Metadata) => {
      setCombatEvents(extractCombatEventsFromSceneMeta(meta));
    };
    OBR.scene.getMetadata().then(applySceneMeta);
    const unsubScene = OBR.scene.onMetadataChange(applySceneMeta);

    const loadRoomData = async () => {
      const meta = await OBR.room.getMetadata();
      const custom = meta[getPluginId("customStatuses")] as CustomStatusDef[] | undefined;
      if (Array.isArray(custom)) setCustomStatuses(custom);
    };
    loadRoomData();

    return () => {
      unsubRole();
      unsubItems();
      unsubScene();
    };
  }, []);

  const sortedItems = sortFromOrder(initiativeItems, order);
  const activeEvent = combatEvents.find((e) => e.active) || null;
  const activeIndex = sortedItems.findIndex((i) => i.active);
  const currentItem = activeIndex !== -1 ? sortedItems[activeIndex] : null;
  const nextOne =
    activeIndex !== -1 && sortedItems.length > 1
      ? sortedItems[(activeIndex + 1) % sortedItems.length]
      : null;
  const nextTwo =
    activeIndex !== -1 && sortedItems.length > 2
      ? sortedItems[(activeIndex + 2) % sortedItems.length]
      : null;

  const activeStatuses = currentItem
    ? (currentItem.statuses || []).filter((s) => s.duration !== 0)
    : [];
  const currentSheet = currentItem ? sheetMap[currentItem.id] : undefined;
  const sheetConc = currentSheet?.concentratingSpell || null;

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
      label: sheetConc.name,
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
      label: `力竭${currentSheet.exhaustion}`,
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

  const badgeSignature = badgeNodes
    .map((b) => `${b.key}:${b.label}:${b.durationText || ""}`)
    .join("|");

  // Close popover automatically when combat has no active turn or event
  useEffect(() => {
    if (hasLoaded && !activeEvent && (activeIndex === -1 || sortedItems.length === 0)) {
      OBR.popover.close(getPluginId("turn-toast")).catch(() => {});
    }
  }, [hasLoaded, activeEvent, activeIndex, sortedItems.length]);

  // Measure actual chip width and enable marquee whenever badges overflow
  useEffect(() => {
    if (activeEvent || !currentItem || badgeNodes.length === 0) {
      setShouldMarquee(false);
      return;
    }

    const checkOverflow = () => {
      const container = statusContainerRef.current;
      const content = statusContentRef.current;
      if (!container || !content) {
        setShouldMarquee(false);
        return;
      }
      setShouldMarquee(content.scrollWidth - 8 > container.clientWidth);
    };

    const frame = window.requestAnimationFrame(checkOverflow);
    window.addEventListener("resize", checkOverflow);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", checkOverflow);
    };
  }, [badgeSignature, activeEvent?.id, currentItem?.id, role, nextOne?.id, nextTwo?.id]);

  const handleInspect = (tokenId: string) => {
    playClickSound();
    openCenteredSubModal(
      UNIT_INSPECT_MODAL_ID,
      `inspect=true&id=${encodeURIComponent(tokenId)}`,
      460,
      620
    );
  };

  const handleQuickStep = async (next: boolean) => {
    if (role !== "GM" || isStepping) return;
    playClickSound();
    setIsStepping(true);
    try {
      await stepCombatTurnFromScene(next);
    } finally {
      setIsStepping(false);
    }
  };

  const renderDmStepControls = () =>
    role === "GM" ? (
      <div className="flex items-center gap-0.5 pl-2 border-l border-white/10 shrink-0">
        <button
          type="button"
          disabled={isStepping}
          onClick={() => handleQuickStep(false)}
          title="上一位"
          className="w-6 h-6 rounded-lg flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 transition-colors outline-none"
        >
          <SkipPreviousRoundedIcon sx={{ fontSize: 17 }} />
        </button>
        <button
          type="button"
          disabled={isStepping}
          onClick={() => handleQuickStep(true)}
          title="下一位"
          className="w-6 h-6 rounded-lg flex items-center justify-center text-[#bb99ff] hover:text-[#0f172a] hover:bg-[#bb99ff] transition-colors outline-none"
        >
          <SkipNextRoundedIcon sx={{ fontSize: 17 }} />
        </button>
      </div>
    ) : null;

  // Dedicated amber alert banner for active lair or timed combat events
  if (activeEvent) {
    return (
      <div className="relative flex h-full w-full items-center justify-between gap-2.5 overflow-hidden rounded-xl border border-amber-400/60 bg-gradient-to-r from-[#3a2812] via-[#2b2236] to-[#1e2235] px-4 py-2 text-white shadow-2xl">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-full bg-amber-500/25 border border-amber-400/60 flex items-center justify-center text-amber-300 shrink-0 shadow-md">
            <BoltRoundedIcon />
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black text-amber-300 tracking-wide">巢穴與環境觸發</span>
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-black/35 text-amber-200">
                順位 {activeEvent.count}
              </span>
            </div>
            <span className="truncate text-base font-black text-amber-100">{activeEvent.name}</span>
          </div>
        </div>

        <span className="px-2.5 py-1 rounded-lg bg-black/35 border border-amber-400/30 text-xs font-mono font-bold text-amber-200 shrink-0">
          {activeEvent.duration < 0 ? "每輪" : `剩 ${activeEvent.duration} 輪`}
        </span>

        {renderDmStepControls()}

        <button
          type="button"
          onClick={() => OBR.popover.close(getPluginId("turn-toast"))}
          className="w-6 h-6 rounded-lg flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 transition-colors outline-none shrink-0"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      </div>
    );
  }

  if (!currentItem) return null;

  const myBoundTokenId = getBoundTokenId();
  const isMyTurn = Boolean(myBoundTokenId && myBoundTokenId === currentItem.id);
  const isMeOnDeck = Boolean(myBoundTokenId && nextOne && myBoundTokenId === nextOne.id);

  const renderBadgeRow = (suffix: string, attachMeasureRef = false) => (
    <div
      ref={attachMeasureRef ? statusContentRef : undefined}
      className="flex items-center gap-1.5 pr-3 shrink-0"
    >
      {badgeNodes.map((b) => {
        const style = STATUS_TONE_STYLES[b.tone];
        return (
          <span
            key={`${b.key}-${suffix}`}
            title={`${b.label}${b.durationText ? ` ${b.durationText}` : ""}`}
            style={{ backgroundColor: style.bg, borderColor: style.border, color: style.color }}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-bold shrink-0"
          >
            <StatusIcon iconKey={b.iconKey} iconUrl={b.iconUrl} tone={b.tone} size={11} />
            <span>{b.label}</span>
            {b.durationText && <span className="font-mono opacity-80">{b.durationText}</span>}
          </span>
        );
      })}
    </div>
  );

  return (
    <div
      className={`relative flex h-full w-full items-center justify-between gap-2.5 overflow-hidden rounded-xl border px-3 py-2 text-white shadow-2xl ${
        isMyTurn
          ? "border-sky-400/75 bg-gradient-to-r from-[#1c2f48] via-[#222639] to-[#1e2235]"
          : isMeOnDeck
          ? "border-amber-400/60 bg-gradient-to-r from-[#2c2536] via-[#222639] to-[#1e2235]"
          : "border-white/15 bg-[#1e2235]"
      }`}
    >
      {/* Current actor clickable section */}
      <button
        type="button"
        onClick={() => handleInspect(currentItem.id)}
        className="flex items-center gap-2.5 min-w-0 flex-1 text-left outline-none group"
      >
        <img
          src={currentItem.url}
          className={`h-11 w-11 rounded-full border-2 object-cover shrink-0 shadow-md group-hover:scale-105 transition-transform ${
            currentSheet?.heroicInspiration
              ? "border-amber-400 inspiration-halo"
              : isMyTurn
              ? "border-sky-400"
              : "border-[#bb99ff]"
          }`}
          alt="current"
        />

        <div className="flex flex-col min-w-0 flex-1 gap-1">
          <div className="flex items-center gap-1.5 min-w-0">
            {isMyTurn ? (
              <span className="px-1.5 py-0.2 rounded bg-sky-500/25 border border-sky-400/50 text-[10px] font-black text-sky-300 shrink-0">
                你的回合
              </span>
            ) : (
              <span className="text-[10px] font-black text-[#bb99ff] shrink-0">當前回合</span>
            )}
            <span className="truncate text-sm font-black group-hover:text-[#bb99ff] transition-colors">
              {currentItem.name}
            </span>
          </div>

          {badgeNodes.length > 0 && (
            <div
              ref={statusContainerRef}
              className="w-full overflow-hidden"
              style={{
                WebkitMaskImage: shouldMarquee
                  ? "linear-gradient(to right, transparent, black 6%, black 94%, transparent)"
                  : undefined,
              }}
            >
              {shouldMarquee ? (
                <div className="toast-marquee-track">
                  {renderBadgeRow("a", true)}
                  {renderBadgeRow("b", false)}
                </div>
              ) : (
                renderBadgeRow("single", true)
              )}
            </div>
          )}
        </div>
      </button>

      {/* Next two upcoming actors */}
      {(nextOne || nextTwo) && (
        <div className="flex items-center gap-1.5 pl-2.5 border-l border-white/10 shrink-0">
          {nextOne && (
            <button
              type="button"
              onClick={() => handleInspect(nextOne.id)}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border transition-colors outline-none max-w-[104px] ${
                isMeOnDeck
                  ? "bg-amber-500/20 border-amber-400/60 hover:bg-amber-500/30"
                  : "bg-white/5 border-white/10 hover:bg-white/15"
              }`}
            >
              <img src={nextOne.url} className="h-6 w-6 rounded-full object-cover shrink-0" alt={nextOne.name} />
              <div className="flex flex-col items-start min-w-0">
                {isMeOnDeck && (
                  <span className="text-[9px] leading-none font-black text-amber-300">即將輪到</span>
                )}
                <span className="truncate text-[11px] font-bold text-gray-200 max-w-[66px]">
                  {nextOne.name}
                </span>
              </div>
            </button>
          )}
          {nextTwo && (
            <button
              type="button"
              onClick={() => handleInspect(nextTwo.id)}
              className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/5 transition-colors outline-none opacity-75 hover:opacity-100 max-w-[88px]"
            >
              <img src={nextTwo.url} className="h-5 w-5 rounded-full object-cover shrink-0" alt={nextTwo.name} />
              <span className="truncate text-[11px] font-bold text-gray-300">{nextTwo.name}</span>
            </button>
          )}
        </div>
      )}

      {renderDmStepControls()}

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