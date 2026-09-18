import OBR from "@owlbear-rodeo/sdk";
import { getPluginId } from "./helpers/getPluginId";
import { isPlainObject } from "./helpers/isPlainObject";
// ✅ 1. 重新引入我們精準的視角聚焦函數
import { focusItem } from "./helpers/findItem";

const TOAST_ID = getPluginId("turn-toast");
let closeTimeout: ReturnType<typeof setTimeout>;
let lastActiveId: string | null = null;
let lastActiveTime: number | undefined = undefined;

function isMetadata(metadata: unknown): metadata is { active: boolean; lastActiveTime?: number } {
  return isPlainObject(metadata) && typeof metadata.active === "boolean";
}

OBR.onReady(() => {
  OBR.scene.items.onChange((items) => {
    // 找出目前輪到誰
    const activeItem = items.find((item) => {
      const meta = item.metadata[getPluginId("metadata")];
      return meta && isMetadata(meta) && meta.active;
    });

    if (!activeItem) {
      lastActiveId = null;
      lastActiveTime = undefined;
      return;
    }

    const meta = activeItem.metadata[getPluginId("metadata")];
    const itemLastActiveTime = isMetadata(meta) ? meta.lastActiveTime : undefined;

    // 判斷是否為「切換回合」或「按下了排序/重置」
    const isIdChanged = activeItem.id !== lastActiveId;
    const isTimeChanged = itemLastActiveTime !== undefined && itemLastActiveTime !== lastActiveTime;

    if (isIdChanged || isTimeChanged) {
      lastActiveId = activeItem.id;
      lastActiveTime = itemLastActiveTime;

      // ✅ 2. 觸發切換回合時，自動移動視角並聚焦到當前 Token 身上
      focusItem(activeItem.id).catch(() => {});

      // 3. 彈出快閃卡片 (全房間同步)
      OBR.popover.open({
        id: TOAST_ID,
        url: "/src/action/action.html?toast=true",
        height: 180,
        width: 380,
        disableClickAway: true,
        anchorOrigin: { horizontal: "CENTER", vertical: "TOP" },
        transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
      }).catch(() => {});

      // 4. Update close timeout to 15 seconds
      clearTimeout(closeTimeout);
        closeTimeout = setTimeout(() => {
          OBR.popover.close(TOAST_ID).catch(() => {});
        }, 15000);
      }
  });
});