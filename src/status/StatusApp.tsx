// src/status/StatusApp.tsx
import { useEffect, useState } from "react";
import OBR, { isImage } from "@owlbear-rodeo/sdk";
import { getPluginId } from "../helpers/getPluginId";
import { TokenStatus } from "../components/InitiativeItem";
import { DEFAULT_STATUSES } from "../helpers/statusConfig";
import { Stack, Typography, Avatar, Divider, Box } from "@mui/material";

const InfinityIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 12c-2-2.67-4-4-6-4a4 4 0 1 0 0 8c2 0 4-1.33 6-4Zm0 0c2 2.67 4 4 6 4a4 4 0 1 0 0-8c-2 0-4 1.33-6 4Z"/>
  </svg>
);

export default function StatusApp() {
  const [tokenName, setTokenName] = useState("");
  const [tokenUrl, setTokenUrl] = useState("");
  const [currentStatuses, setCurrentStatuses] = useState<TokenStatus[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id");
    if (id) loadTokenData(id);
    
    // 監聽變更以保持最新狀態
    const handleItemsChange = (items: any[]) => {
      const target = items.find(i => i.id === id);
      if (target && isImage(target)) {
        const meta = target.metadata[getPluginId("metadata")] as any;
        setCurrentStatuses(meta?.statuses || []);
      }
    };
    OBR.scene.items.onChange(handleItemsChange);
    return () => {};
  }, []);

  async function loadTokenData(id: string) {
    const items = await OBR.scene.items.getItems([id]);
    if (items.length > 0 && isImage(items[0])) {
      const item = items[0];
      setTokenName(item.text.plainText || item.name);
      setTokenUrl(item.image.url);
      const meta = item.metadata[getPluginId("metadata")] as any;
      if (meta && meta.statuses) {
        setCurrentStatuses(meta.statuses);
      }
    }
  }

  // 只篩選出當前擁有的狀態
  const activeStatuses = currentStatuses.filter(s => s.duration !== 0);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh', width: '100vw', bgcolor: '#222639', color: 'white', p: 2.5, boxSizing: 'border-box' }}>
      <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 2 }}>
        <Avatar src={tokenUrl} sx={{ width: 42, height: 42, border: '2px solid rgba(144, 202, 249, 0.5)' }} />
        <Typography variant="subtitle1" sx={{ fontWeight: "bold", fontSize: '18px' }}>{tokenName}</Typography>
      </Stack>
      <Divider sx={{ borderColor: "rgba(255,255,255,0.1)", mb: 2 }} />
      
      <Box sx={{ overflowY: "auto", flex: 1, pr: 1 }}>
        {activeStatuses.length === 0 ? (
          <Typography sx={{ textAlign: 'center', color: 'rgba(255,255,255,0.4)', mt: 4, fontSize: '14px', fontWeight: 'bold' }}>
            目前沒有任何狀態
          </Typography>
        ) : (
          <Stack spacing={1.5}>
            {activeStatuses.map(status => {
              const statusDef = DEFAULT_STATUSES.find(s => s.name === status.name);
              return (
                <Box key={status.name} sx={{ bgcolor: "rgba(0,0,0,0.2)", p: 1.5, borderRadius: 2, border: '1px solid rgba(255,255,255,0.05)' }}>
                  <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: statusDef?.description ? 1 : 0 }}>
                    <Stack direction="row" alignItems="center" spacing={1.5}>
                      {statusDef?.iconUrl && <img src={statusDef.iconUrl} alt={status.name} style={{ width: 24, height: 24, opacity: 0.9 }} />}
                      <Typography variant="body2" sx={{ fontWeight: 'bold', fontSize: '15px' }}>{status.name}</Typography>
                    </Stack>
                    <Box sx={{ bgcolor: 'rgba(144, 202, 249, 0.1)', color: '#90caf9', px: 1.5, py: 0.5, borderRadius: 1, display: 'flex', alignItems: 'center' }}>
                      {status.duration === -1 ? (
                        <InfinityIcon />
                      ) : (
                        <Typography sx={{ fontSize: '13px', fontWeight: 'bold' }}>{status.duration} 回</Typography>
                      )}
                    </Box>
                  </Stack>
                  {statusDef?.description && (
                    <Typography sx={{ fontSize: '12px', color: 'rgba(255,255,255,0.6)', lineHeight: 1.5 }}>
                      {statusDef.description}
                    </Typography>
                  )}
                </Box>
              );
            })}
          </Stack>
        )}
      </Box>
    </Box>
  );
}