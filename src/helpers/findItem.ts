import OBR, { Vector2 } from "@owlbear-rodeo/sdk";

const AUTO_FOLLOW_KEY = "pretty-sordid-initiative/auto-follow-camera";

export function getCameraAutoFollow(): boolean {
  try {
    const saved = localStorage.getItem(AUTO_FOLLOW_KEY);
    return saved === null ? true : saved === "true";
  } catch {
    return true;
  }
}

export function setCameraAutoFollow(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_FOLLOW_KEY, enabled ? "true" : "false");
  } catch {
    // Ignore storage quota errors
  }
}

export async function deselectText() {
  window.getSelection()?.removeAllRanges();
}

export async function selectItem(itemId: string) {
  try {
    const role = await OBR.player.getRole();
    if (role === "GM") {
      await OBR.player.select([itemId]);
    } else {
      await OBR.player.select([]);
    }
  } catch {
    // Ignore selection errors
  }
}

// Compute viewport offset directly from item bounds to keep token centered
export async function panToItem(itemId: string) {
  try {
    const [bounds, viewportWidth, viewportHeight, viewportScale] = await Promise.all([
      OBR.scene.items.getItemBounds([itemId]),
      OBR.viewport.getWidth(),
      OBR.viewport.getHeight(),
      OBR.viewport.getScale(),
    ]);

    if (!bounds || !bounds.center) return;

    const targetPosition: Vector2 = {
      x: viewportWidth / 2 - bounds.center.x * viewportScale,
      y: viewportHeight / 2 - bounds.center.y * viewportScale,
    };

    await OBR.viewport.animateTo({
      position: targetPosition,
      scale: viewportScale,
    });
  } catch {
    // Ignore viewport animation errors
  }
}

// Respect user auto-follow preference unless forced by manual click
export async function focusItem(itemId: string, force = false) {
  deselectText();
  if (!force && !getCameraAutoFollow()) return;
  try {
    await panToItem(itemId);
  } catch (e) {
    console.error(e);
  }
}

const activeEffectId = "prettySordidActiveEffect";

export async function labelItem(_itemId: string) {
  // Reserved for optional highlight hooks
}

export async function removeLabel() {
  try {
    await OBR.scene.items.deleteItems([activeEffectId]);
  } catch (e) {
    console.error(e);
  }
}