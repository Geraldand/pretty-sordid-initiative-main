import OBR, { buildLabel } from "@owlbear-rodeo/sdk";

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
    // 靜默忽略選擇異常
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

    const position = {
      x: (viewportWidth / 2) - (bounds.center.x * viewportScale),
      y: (viewportHeight / 2) - (bounds.center.y * viewportScale),
    };

    // 傳回 scale 補全 SDK 規範，防範動畫中斷崩潰
    await OBR.viewport.animateTo({
      position: position,
      scale: viewportScale,
    });
  } catch (e) {
    // 捕捉並忽略動畫中斷異常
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
    
    const position = {
      x: (viewportWidth / 2) - (bounds.center.x * viewportScale),
      y: (viewportHeight / 2) - (bounds.center.y * viewportScale),
    };

    await OBR.viewport.animateTo({
      position: position,
      scale: viewportScale,
    });
  } catch (e) {
    // 捕捉並忽略動畫中斷異常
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
    // 靜默捕捉標籤建立異常
  }
}

export async function removeLabel() {
  try {
    // 安全刪除標籤，若標籤不存在亦不會中斷流程
    await OBR.scene.items.deleteItems([labelId]);
  } catch (e) {
    // 標籤不存在時靜默忽略
  }
}