import OBR, { buildShape, isImage, Item } from "@owlbear-rodeo/sdk";
import { getPluginId } from "./getPluginId";
import { CustomStatusDef, STATUS_TONE_STYLES, findStatusDef } from "./statusConfig";
import { StatusTone, TokenStatus } from "../components/InitiativeItem";
import { extractCharacterSnapshot } from "./characterSheetBridge";

export const MAP_BADGE_META_KEY = getPluginId("statusBadge");

interface BadgeMeta {
  tokenId: string;
  signature: string;
}

let isSyncingBadges = false;
let pendingSyncArgs: { items: Item[]; enabled: boolean; customStatuses: CustomStatusDef[] } | null = null;

function collectBadgeColors(
  item: Item,
  customStatuses: CustomStatusDef[]
): Array<{ color: string; label: string }> {
  const dots: Array<{ color: string; label: string }> = [];
  const initMeta = item.metadata[getPluginId("metadata")] as { statuses?: TokenStatus[] } | undefined;
  const snap = extractCharacterSnapshot(item);

  if (snap.concentratingSpell) {
    dots.push({ color: "#34d399", label: snap.concentratingSpell.name });
  }
  if (snap.activeFormName) {
    dots.push({ color: "#c084fc", label: snap.activeFormName });
  }
  if (snap.exhaustion > 0) {
    dots.push({ color: "#fb7185", label: `力竭 ${snap.exhaustion}` });
  }

  const activeStatuses = Array.isArray(initMeta?.statuses)
    ? initMeta!.statuses.filter((s) => s.duration !== 0)
    : [];

  for (const st of activeStatuses) {
    const def = findStatusDef(st.name, customStatuses);
    const tone = (st.tone || def?.tone || "control") as StatusTone;
    dots.push({ color: STATUS_TONE_STYLES[tone].color, label: st.name });
  }

  return dots.slice(0, 4);
}

export async function syncMapStatusBadges(
  allItems: Item[],
  enabled: boolean,
  customStatuses: CustomStatusDef[] = []
): Promise<void> {
  if (isSyncingBadges) {
    pendingSyncArgs = { items: allItems, enabled, customStatuses };
    return;
  }

  isSyncingBadges = true;
  try {
    const existingBadges = allItems.filter(
      (i) => i.metadata && i.metadata[MAP_BADGE_META_KEY] !== undefined
    );

    if (!enabled) {
      if (existingBadges.length > 0) {
        await OBR.scene.items.deleteItems(existingBadges.map((b) => b.id));
      }
      return;
    }

    const tokenMap = new Map<string, Item>();
    for (const item of allItems) {
      if (!isImage(item) || (item.layer !== "CHARACTER" && item.layer !== "MOUNT")) continue;
      const meta = (item.metadata || {}) as Record<string, any>;
      if (Object.keys(meta).some((k) => k.startsWith("eu.armindo.embers"))) continue;
      tokenMap.set(item.id, item);
    }

    const badgesByToken = new Map<string, Item[]>();
    const idsToDelete: string[] = [];

    for (const badge of existingBadges) {
      const bMeta = badge.metadata[MAP_BADGE_META_KEY] as BadgeMeta | undefined;
      if (!bMeta || !bMeta.tokenId || !tokenMap.has(bMeta.tokenId)) {
        idsToDelete.push(badge.id);
        continue;
      }
      const group = badgesByToken.get(bMeta.tokenId) || [];
      group.push(badge);
      badgesByToken.set(bMeta.tokenId, group);
    }

    const tokensNeedingRebuild: Array<{
      token: Item;
      dots: Array<{ color: string; label: string }>;
      signature: string;
    }> = [];

    for (const [tokenId, token] of tokenMap.entries()) {
      const dots = collectBadgeColors(token, customStatuses);
      const currentBadges = badgesByToken.get(tokenId) || [];

      if (dots.length === 0) {
        for (const b of currentBadges) idsToDelete.push(b.id);
        continue;
      }

      const signature = `${token.visible ? "1" : "0"}|${dots.map((d) => d.color).join(",")}`;
      const isUpToDate =
        currentBadges.length === dots.length &&
        currentBadges.every((b) => {
          const m = b.metadata[MAP_BADGE_META_KEY] as BadgeMeta | undefined;
          return m?.signature === signature;
        });

      if (!isUpToDate) {
        for (const b of currentBadges) idsToDelete.push(b.id);
        tokensNeedingRebuild.push({ token, dots, signature });
      }
    }

    if (idsToDelete.length > 0) {
      await OBR.scene.items.deleteItems(idsToDelete);
    }

    if (tokensNeedingRebuild.length === 0) return;

    const sceneDpi = await OBR.scene.grid.getDpi();
    const dotSize = Math.max(16, Math.round(sceneDpi * 0.17));
    const stepGap = Math.round(dotSize * 1.18);
    const itemsToAdd: Item[] = [];

    for (const entry of tokensNeedingRebuild) {
      const bounds = await OBR.scene.items.getItemBounds([entry.token.id]);
      if (!bounds) continue;

      const anchorX = bounds.max.x - dotSize * 0.35;
      const anchorY = bounds.min.y + dotSize * 0.35;

      entry.dots.forEach((dot, idx) => {
        const shape = buildShape()
          .shapeType("CIRCLE")
          .width(dotSize)
          .height(dotSize)
          .position({ x: anchorX - idx * stepGap, y: anchorY })
          .fillColor(dot.color)
          .fillOpacity(0.95)
          .strokeColor("#141726")
          .strokeWidth(Math.max(2, Math.round(dotSize * 0.14)))
          .attachedTo(entry.token.id)
          .layer("ATTACHMENT")
          .locked(true)
          .disableHit(true)
          .disableAttachmentBehavior(["ROTATION"])
          .visible(entry.token.visible)
          .name(`狀態微標：${dot.label}`)
          .metadata({
            [MAP_BADGE_META_KEY]: {
              tokenId: entry.token.id,
              signature: entry.signature,
            },
          })
          .build();
        itemsToAdd.push(shape);
      });
    }

    if (itemsToAdd.length > 0) {
      await OBR.scene.items.addItems(itemsToAdd);
    }
  } catch (err) {
    console.error("Failed to sync map status badges", err);
  } finally {
    isSyncingBadges = false;
    if (pendingSyncArgs) {
      const nextArgs = pendingSyncArgs;
      pendingSyncArgs = null;
      syncMapStatusBadges(nextArgs.items, nextArgs.enabled, nextArgs.customStatuses);
    }
  }
}