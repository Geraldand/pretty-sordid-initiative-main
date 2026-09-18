import { useEffect, useState } from "react";

import OBR, { Metadata, Player } from "@owlbear-rodeo/sdk";
import { InitiativeHeader } from "../components/InitiativeHeader";
import { InitiativeTracker } from "../classicInitiative/InitiativeTracker";
import {
  readBooleanFromMetadata,
  ZIPPER_INITIATIVE_ENABLED_METADATA_ID,
} from "../helpers/metadataHelpers";
import { ZipperInitiative } from "../zipperInitiative/ZipperInitiative";
import { getPluginId } from "../helpers/getPluginId";
import addThemeToBody from "../helpers/addThemeToBody";
import { useTheme } from "@mui/material";

const addIcon = new URL("../assets/add.svg#icon", import.meta.url).toString();


export function App() {
  const [sceneReady, setSceneReady] = useState(false);
  const [zipperInitiativeEnabled, setZipperInitiativeEnabled] = useState(false);
  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");

  const theme = useTheme();

  addThemeToBody(theme.palette.mode);

  useEffect(() => {
    OBR.scene.isReady().then(setSceneReady);
    return OBR.scene.onReadyChange(setSceneReady);
  }, []);

  useEffect(() => {
    const handlePlayerChange = (player: Player) => {
      setRole(player.role);
    };
    OBR.player.getRole().then(setRole);
    return OBR.player.onChange(handlePlayerChange);
  }, []);

  useEffect(() => {
    const handleRoomMetadataChange = (roomMetadata: Metadata) => {
      setZipperInitiativeEnabled(
        readBooleanFromMetadata(
          roomMetadata,
          ZIPPER_INITIATIVE_ENABLED_METADATA_ID,
          zipperInitiativeEnabled,
        ),
      );
    };
    OBR.room.getMetadata().then(handleRoomMetadataChange);
    return OBR.room.onMetadataChange(handleRoomMetadataChange);
  }, []);

  useEffect(() => {
    OBR.onReady(() => {
      OBR.contextMenu.create({
        id: getPluginId("menu/toggle"),
        icons: [
          {
            icon: addIcon,
            label: "切換先攻狀態 (新增/移除)",
            filter: {
              // 只要選取的物件中，包含「角色」或「坐騎」圖層，選單就會出現
              some: [
                { key: "layer", value: "CHARACTER", coordinator: "||" },
                { key: "layer", value: "MOUNT" },
              ],
              permissions: ["UPDATE"],
            },
          },
        ],
        async onClick(context) {
          // 🎯 核心修復：只過濾出 CHARACTER (角色) 與 MOUNT (坐騎) 圖層的 Token
          // 自動排除所有 ATTACHMENT (附屬物件)、TEXT (文字) 等非角色圖層
          const characterItems = context.items.filter(
            (item) => item.layer === "CHARACTER" || item.layer === "MOUNT"
          );

          // 如果沒有任何角色 Token 被選中，直接返回不處理
          if (characterItems.length === 0) return;

          // 判斷選取的角色 Token 中，是否有人還沒加入先攻
          const hasUnadded = characterItems.some(
            (item) => item.metadata[getPluginId("metadata")] === undefined
          );

          if (hasUnadded) {
            // --- 狀況 A：只將還沒加入先攻的角色 Token 新增進去 ---
            OBR.scene.items.updateItems(characterItems, (items) => {
              for (const item of items) {
                if (item.metadata[getPluginId("metadata")] === undefined) {
                  item.metadata[getPluginId("metadata")] = {
                    count: "0",
                    active: false,
                    group: role === "GM" ? 1 : 0,
                  };
                }
              }
            });
          } else {
            // --- 狀況 B：全部選中的角色 Token 都在先攻裡，則將這些角色 Token 移除 ---
            const selectedIds = characterItems.map((item) => item.id);

            // 1. 移除先攻 metadata
            await OBR.scene.items.updateItems(characterItems, (items) => {
              for (const item of items) {
                delete item.metadata[getPluginId("metadata")];
                const anyItem = item as any;
                if (anyItem.text && anyItem.text.plainText && anyItem.text.plainText.toLowerCase().includes("your turn")) {
                  anyItem.text.plainText = "";
                }
              }
            });

            // 2. 清除附著在這些角色 Token 上的 "Your turn!" 文字物件
            const attachments = await OBR.scene.items.getItemAttachments(selectedIds);
            const turnTextsToDelete = attachments
              .filter((att) => ((att as any).text?.plainText || att.name || "").toLowerCase().includes("your turn"))
              .map((att) => att.id);
            if (turnTextsToDelete.length > 0) await OBR.scene.items.deleteItems(turnTextsToDelete);

            const allItems = await OBR.scene.items.getItems();
            const orphanTurnTexts = allItems
              .filter((i) => ((i as any).text?.plainText || i.name || "").toLowerCase().includes("your turn") && i.attachedTo && selectedIds.includes(i.attachedTo))
              .map((i) => i.id);
            if (orphanTurnTexts.length > 0) await OBR.scene.items.deleteItems(orphanTurnTexts);
          }
        },
      });
    });
  }, [role]);
  useEffect(() => {
    if (role !== "GM") return;

    const handleInitiativeResult = (event: any) => {
      const { tokenId, total } = event.data;
      if (tokenId && total !== undefined) {
        OBR.scene.items.updateItems([tokenId], (items) => {
          for (const item of items) {
            const initMeta = (item.metadata[getPluginId("metadata")] as any) || {
              active: false,
              ready: true,
              group: 0,
              groupIndex: -1
            };
            initMeta.count = total.toString();
            item.metadata[getPluginId("metadata")] = initMeta;
          }
        });
      }
    };

    const unsubscribe = OBR.broadcast.onMessage("rodeo.owlbear.dice/initiative-result", handleInitiativeResult);
    return () => unsubscribe();
  }, [role]);

  // 當場景未準備好時顯示基礎標題
  if (!sceneReady) {
    return (
      <InitiativeHeader subtitle="開啟一個場景以使用先攻追蹤器" />
    );
  }
  // 當場景未準備好時顯示基礎標題
  if (!sceneReady) {
    return (
      <InitiativeHeader subtitle="開啟一個場景以使用先攻追蹤器" />
    );
  }

  if (zipperInitiativeEnabled) return <ZipperInitiative role={role} />;

  return <InitiativeTracker role={role} />;
}