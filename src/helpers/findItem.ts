// 【補回 Vector2 與 Math2】
import OBR, { Vector2, Math2 } from "@owlbear-rodeo/sdk";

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
  } catch (e) {
  }
}

export async function panToItem(itemId: string) {
  try {
    OBR.player.select([]).catch(() => {});

    const bounds = await OBR.scene.items.getItemBounds([itemId]);
    if (!bounds) return;

    const [viewportWidth, viewportHeight, viewportScale] = await Promise.all([
      OBR.viewport.getWidth(),
      OBR.viewport.getHeight(),
      OBR.viewport.getScale(),
    ]);

    // 【恢復嚴謹的矩陣轉換，徹底解決抖動/卡頓問題】
    const boundsAbsoluteCenter = await OBR.viewport.transformPoint(bounds.center);
    const viewportCenter: Vector2 = { x: viewportWidth / 2, y: viewportHeight / 2 };
    const absoluteCenter = Math2.subtract(boundsAbsoluteCenter, viewportCenter);
    const relativeCenter = await OBR.viewport.inverseTransformPoint(absoluteCenter);
    const viewportPosition = Math2.multiply(relativeCenter, -viewportScale);

    await OBR.viewport.animateTo({
      position: viewportPosition,
      scale: viewportScale,
    });
  } catch (e) {
  }
}

export async function focusItem(itemId: string) {
  deselectText();
  try {
    // Only pan the camera to the item, do not select it
    await panToItem(itemId);
  } catch (e) {
    console.error(e);
  }
}

const activeEffectId = "prettySordidActiveEffect";

// Prefix unused parameter with underscore to bypass TS check
export async function labelItem(_itemId: string) {
  // Removed canvas effect logic due to SDK rendering limitations
}

export async function removeLabel() {
  try {
    await OBR.scene.items.deleteItems([activeEffectId]);
  } catch (e) {
    console.error(e);
  }
}