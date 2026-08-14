// 【補回 Vector2 與 Math2】
import OBR, { Vector2, Math2, buildLabel } from "@owlbear-rodeo/sdk";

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
    const role = await OBR.player.getRole();
    
    if (role === "PLAYER") {
      await panToItem(itemId);
      return;
    }

    OBR.player.select([itemId]).catch(() => {});
    
    const bounds = await OBR.scene.items.getItemBounds([itemId]);
    if (!bounds) return;

    const [viewportWidth, viewportHeight, viewportScale] = await Promise.all([
      OBR.viewport.getWidth(),
      OBR.viewport.getHeight(),
      OBR.viewport.getScale(),
    ]);
    
    // 【恢復嚴謹的矩陣轉換】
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

const labelId = "prettySordidActiveLabel";

export async function labelItem(itemId: string) {
  try {
    const bounds = await OBR.scene.items.getItemBounds([itemId]);
    const sceneDpi = await OBR.scene.grid.getDpi();
    const items = await OBR.scene.items.getItems((item) => item.id === itemId);
    if (!items || items.length === 0) return;
    
    const item = items[0];

    const label = buildLabel()
      .id(labelId)
      .position({
        x: bounds.center.x,
        y: bounds.min.y - sceneDpi / 30,
      })
      .style({
        backgroundColor: "#3D4051",
        backgroundOpacity: 0.7,
        cornerRadius: 8,
        pointerDirection: "DOWN",
        pointerWidth: (sceneDpi / 150) * 8,
        pointerHeight: (sceneDpi / 150) * 8,
      })
      .maxViewScale(1.5)
      .minViewScale(0.8)
      .backgroundOpacity(1)
      .plainText("輪到你了！")
      .attachedTo(itemId)
      .visible(item.visible)
      .locked(true)
      .build();

    await OBR.scene.items.addItems([label]);
  } catch (e) {
  }
}

export async function removeLabel() {
  try {
    await OBR.scene.items.deleteItems([labelId]);
  } catch (e) {
  }
}