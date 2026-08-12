import OBR, { buildLabel } from "@owlbear-rodeo/sdk";

export async function deselectText() {
  window.getSelection()?.removeAllRanges();
}

// 【終極防火牆 1】攔截所有 selectItem 呼叫
export async function selectItem(itemId: string) {
  const role = await OBR.player.getRole();
  if (role === "GM") {
    await OBR.player.select([itemId]);
  } else {
    await OBR.player.select([]); // 玩家永遠只能強制清空選取
  }
}

// 只移動視角，並【強制清空地圖選取】
export async function panToItem(itemId: string) {
  await OBR.player.select([]); // 確保玩家選取被清空

  const [bounds, viewportWidth, viewportHeight, viewportScale] = await Promise.all([
    OBR.scene.items.getItemBounds([itemId]),
    OBR.viewport.getWidth(),
    OBR.viewport.getHeight(),
    OBR.viewport.getScale(),
  ]);

  const position = {
    x: (viewportWidth / 2) - (bounds.center.x * viewportScale),
    y: (viewportHeight / 2) - (bounds.center.y * viewportScale),
  };

  await OBR.viewport.animateTo({
    scale: viewportScale,
    position: position,
  });
}

// 【終極防火牆 2】攔截所有 focusItem 呼叫
export async function focusItem(itemId: string) {
  deselectText();
  
  // 每次執行前，重新確認真實權限
  const role = await OBR.player.getRole();
  
  if (role === "PLAYER") {
    // 如果其他檔案不小心讓玩家呼叫了 focusItem，直接強制降級為 panToItem (不選取)
    await panToItem(itemId);
    return;
  }

  // === 以下為 GM 專屬邏輯 (保留選取功能) ===
  await OBR.player.select([itemId]);
  
  const [bounds, viewportWidth, viewportHeight, viewportScale] = await Promise.all([
    OBR.scene.items.getItemBounds([itemId]),
    OBR.viewport.getWidth(),
    OBR.viewport.getHeight(),
    OBR.viewport.getScale(),
  ]);
  
  const position = {
    x: (viewportWidth / 2) - (bounds.center.x * viewportScale),
    y: (viewportHeight / 2) - (bounds.center.y * viewportScale),
  };

  await OBR.viewport.animateTo({
    scale: viewportScale,
    position: position,
  });
}

const labelId = "prettySordidActiveLabel";

export async function labelItem(itemId: string) {
  const bounds = await OBR.scene.items.getItemBounds([itemId]);
  const sceneDpi = await OBR.scene.grid.getDpi();
  const items = await OBR.scene.items.getItems((item) => item.id === itemId);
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

  OBR.scene.items.addItems([label]);
}

export async function removeLabel() {
  OBR.scene.local.deleteItems([labelId]);
}