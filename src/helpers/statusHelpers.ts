// src/helpers/statusHelpers.ts

import OBR from "@owlbear-rodeo/sdk";
import { getPluginId } from "./getPluginId";
import { InitiativeItem, TokenStatus } from "../components/InitiativeItem";

export async function decrementStatuses(items: InitiativeItem[]) {
  const ids = items.map(item => item.id);
  
  await OBR.scene.items.updateItems(ids, (sceneItems) => {
    for (const item of sceneItems) {
      const meta = item.metadata[getPluginId("metadata")] as any;
      if (meta && meta.statuses) {
        const updatedStatuses = (meta.statuses as TokenStatus[])
          .map(status => {
            if (status.duration > 0) {
              return { ...status, duration: status.duration - 1 };
            }
            return status;
          })
          // 修正報錯：只要不是 0 的狀態就保留 (包含 -1 與正數)
          .filter(status => status.duration !== 0);
          
        meta.statuses = updatedStatuses;
      }
    }
  });
}