// src/settings/Settings.tsx
import { Typography, Box, Stack, Avatar, Tooltip, Dialog, Checkbox as MuiCheckbox, IconButton, Button, Select, MenuItem, Tabs, Tab } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import UploadIcon from '@mui/icons-material/Upload';
import DownloadIcon from '@mui/icons-material/Download';
import StarRoundedIcon from '@mui/icons-material/StarRounded';
import StarOutlineRoundedIcon from '@mui/icons-material/StarOutlineRounded';
import ModeEditRoundedIcon from '@mui/icons-material/ModeEditRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import OBR, { Item, isImage } from "@owlbear-rodeo/sdk";
import { useEffect, useState, useRef, useMemo } from "react";
import { getPluginId } from "../helpers/getPluginId";
import "../tailwind.css";
import addThemeToBody from "../helpers/addThemeToBody";
import { DEFAULT_STATUSES } from "../helpers/statusConfig";
import { TokenStatus } from "../components/InitiativeItem";

const CUSTOM_STATUSES_ID = "customStatuses";

interface CustomStatusDef {
  name: string;
  iconUrl: string;
  description?: string;
  category?: string;
}

const InfinityIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 12c-2-2.67-4-4-6-4a4 4 0 1 0 0 8c2 0 4-1.33 6-4Zm0 0c2 2.67 4 4 6 4a4 4 0 1 0 0-8c-2 0-4 1.33-6 4Z" />
  </svg>
);

export default function Settings(): JSX.Element {
  const [initiativeTokens, setInitiativeTokens] = useState<Item[]>([]);
  const [initiativeOrder, setInitiativeOrder] = useState<any>({});
  const [selectedTokenIds, setSelectedTokenIds] = useState<string[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBatchMode, setIsBatchMode] = useState(false);
  const [editingTokens, setEditingTokens] = useState<Item[]>([]);
  const [editingStatuses, setEditingStatuses] = useState<TokenStatus[]>([]);
  const [customStatuses, setCustomStatuses] = useState<CustomStatusDef[]>([]);
  const [activeTab, setActiveTab] = useState(0);
  const [filterCategory, setFilterCategory] = useState("全部");

  // View switch state for single modal
  const [viewState, setViewState] = useState<"main" | "create" | "edit">("main");
  const [editingCustomName, setEditingCustomName] = useState<string | null>(null);
  const [newStatusCategory, setNewStatusCategory] = useState("");
  const [newStatusName, setNewStatusName] = useState("");
  const [newStatusIconUrl, setNewStatusIconUrl] = useState("");
  const [newStatusDesc, setNewStatusDesc] = useState("");
  
  // State for dynamic icons
  const [iconOptions, setIconOptions] = useState<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  addThemeToBody();

  // Combine custom icon options and default status icons
  const allAvailableIcons = useMemo(() => {
    const defaults = DEFAULT_STATUSES.map(s => s.iconUrl).filter(Boolean) as string[];
    return Array.from(new Set([...iconOptions, ...defaults]));
  }, [iconOptions]);

  useEffect(() => {
    // Fetch dynamic icons from public folder
    fetch('/statuses/index.json')
      .then(res => res.json())
      .then(data => setIconOptions(data))
      .catch(() => {
        // Fallback options if fetch fails
        setIconOptions([]);
      });

    const fetchTokens = async (items: Item[]) => {
      const tokens = items.filter(i => isImage(i) && i.metadata[getPluginId("metadata")] !== undefined);
      setInitiativeTokens(tokens);
    };

    OBR.scene.items.getItems().then(fetchTokens);
    const unsubScene = OBR.scene.items.onChange(fetchTokens);

    const loadRoomData = async () => {
      const meta = await OBR.room.getMetadata();
      const custom = meta[getPluginId(CUSTOM_STATUSES_ID)] as CustomStatusDef[];
      if (custom) setCustomStatuses(custom);
    };
    loadRoomData();

    const unsubRoom = OBR.room.onMetadataChange((meta) => {
      const custom = meta[getPluginId(CUSTOM_STATUSES_ID)] as CustomStatusDef[];
      if (custom) setCustomStatuses(custom);
    });

    const loadOrder = async () => {
      const meta = await OBR.scene.getMetadata();
      setInitiativeOrder(meta[getPluginId("order")] || {});
    };
    loadOrder();

    const unsubOrder = OBR.scene.onMetadataChange((meta) => {
      setInitiativeOrder(meta[getPluginId("order")] || {});
    });

    return () => {
      unsubScene();
      unsubRoom();
      unsubOrder();
    };
  }, []);

  const sortedTokens = useMemo(() => {
    const values = Object.values(initiativeOrder) as string[];
    const newItems: Item[] = [];
    for (let i = 0; i < values.length; i++) {
      const item = initiativeTokens.find(t => t.id === values[i]);
      if (item) newItems.push(item);
    }
    for (let i = 0; i < initiativeTokens.length; i++) {
      if (!newItems.find(t => t.id === initiativeTokens[i].id)) {
        newItems.push(initiativeTokens[i]);
      }
    }
    return newItems;
  }, [initiativeTokens, initiativeOrder]);

  const handleToggleSelect = (id: string) => {
    setSelectedTokenIds(prev =>
      prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id]
    );
  };

  const handleOpenModal = (tokensToEdit: Item[]) => {
    setEditingTokens(tokensToEdit);
    if (tokensToEdit.length === 1) {
      const meta = tokensToEdit[0].metadata[getPluginId("metadata")] as any;
      setEditingStatuses(meta?.statuses ? [...meta.statuses] : []);
    } else {
      setEditingStatuses([]);
    }
    setViewState("main");
    setIsModalOpen(true);
  };

  const openCreateModal = () => {
    setEditingCustomName(null);
    setNewStatusName("");
    setNewStatusIconUrl(allAvailableIcons[0] || "");
    setNewStatusDesc("");
    setNewStatusCategory("");
    setViewState("create");
  };

  const openEditModal = (status: CustomStatusDef) => {
    setEditingCustomName(status.name);
    setNewStatusName(status.name);
    setNewStatusIconUrl(status.iconUrl);
    setNewStatusDesc(status.description || "");
    setNewStatusCategory(status.category || "");
    setViewState("edit");
  };

  const handleSaveCustomStatus = async () => {
    const trimmedName = newStatusName.trim();
    if (!trimmedName || !newStatusIconUrl) return;

    if (editingCustomName !== trimmedName) {
      if (customStatuses.some(s => s.name === trimmedName) || DEFAULT_STATUSES.some(s => s.name === trimmedName)) return;
    }

    let updated = [...customStatuses];
    if (editingCustomName) {
      updated = updated.map(s => s.name === editingCustomName
        ? { name: trimmedName, iconUrl: newStatusIconUrl, description: newStatusDesc.trim(), category: newStatusCategory.trim() || "未分類" }
        : s
      );

      if (editingCustomName !== trimmedName) {
        setEditingStatuses(prev => prev.map(s => s.name === editingCustomName ? { ...s, name: trimmedName } : s));
      }
    } else {
      updated.push({ name: trimmedName, iconUrl: newStatusIconUrl, description: newStatusDesc.trim(), category: newStatusCategory.trim() || "未分類" });
    }

    setCustomStatuses(updated);
    await OBR.room.setMetadata({ [getPluginId(CUSTOM_STATUSES_ID)]: updated });
    setViewState("main");
  };

  const handleDeleteCustomStatus = async (statusName: string) => {
    const updated = customStatuses.filter(s => s.name !== statusName);
    setCustomStatuses(updated);
    await OBR.room.setMetadata({ [getPluginId(CUSTOM_STATUSES_ID)]: updated });
    setEditingStatuses(prev => prev.filter(s => s.name !== statusName));
    setViewState("main");
  };

  const handleExportCustomStatuses = () => {
    const blob = new Blob([JSON.stringify(customStatuses, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "custom_statuses.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportCustomStatuses = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (Array.isArray(json)) {
          setCustomStatuses(json);
          await OBR.room.setMetadata({ [getPluginId(CUSTOM_STATUSES_ID)]: json });
        }
      } catch (err) {
        console.error("Failed to parse custom statuses JSON.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  // Convert uploaded image to base64
  const handleIconUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        setNewStatusIconUrl(event.target.result as string);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleToggleEditingStatus = (statusName: string, iconUrl?: string) => {
    setEditingStatuses(prev => {
      const exists = prev.find(s => s.name === statusName);
      if (exists) return prev.filter(s => s.name !== statusName);
      return [...prev, { name: statusName, duration: 1, iconUrl }];
    });
  };

  const handleUpdateDuration = (statusName: string, updates: Partial<TokenStatus>) => {
    setEditingStatuses(prev => prev.map(s => s.name === statusName ? { ...s, ...updates } : s));
  };

  const handleDurationBlur = (statusName: string, currentValStr: string) => {
    const val = parseInt(currentValStr, 10);
    if (isNaN(val) || val < 1) {
      handleUpdateDuration(statusName, { duration: 1 });
    } else {
      handleUpdateDuration(statusName, { duration: val });
    }
  };

  const handleSaveModal = async () => {
    const ids = editingTokens.map(t => t.id);
    await OBR.scene.items.updateItems(ids, (items) => {
      for (const item of items) {
        const meta = item.metadata[getPluginId("metadata")] as any;
        if (meta) meta.statuses = editingStatuses;
      }
    });
    setIsModalOpen(false);
    setIsBatchMode(false);
    setSelectedTokenIds([]);
  };

  const allStatusesToRender = [
    ...DEFAULT_STATUSES.map(s => ({ ...s, description: s.description || "", category: "預設" })),
    ...customStatuses.map(s => ({ ...s, description: s.description || "", category: s.category || "未分類" }))
  ];
  const allCategories = ["全部", "預設", ...Array.from(new Set(customStatuses.map(s => s.category || "未分類")))];

  return (
    <div className="h-full w-full py-2 pr-0.5 text-black/[0.87] dark:text-white bg-[#2a2d40]">
      <div className="h-full overflow-y-auto p-4 pt-2">
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 3 }}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <Typography variant="h6" sx={{ fontWeight: 'bold', color: 'text.secondary', mr: 1 }}>批次管理</Typography>
            <input type="file" accept=".json" ref={fileInputRef} style={{ display: 'none' }} onChange={handleImportCustomStatuses} />
            <IconButton onClick={() => fileInputRef.current?.click()} size="small" sx={{ color: 'rgba(255,255,255,0.5)', '&:hover': { color: 'white' } }} title="匯入狀態">
              <UploadIcon fontSize="small" />
            </IconButton>
            <IconButton onClick={handleExportCustomStatuses} size="small" sx={{ color: 'rgba(255,255,255,0.5)', '&:hover': { color: 'white' } }} title="匯出狀態">
              <DownloadIcon fontSize="small" />
            </IconButton>
          </Stack>
          
          {isBatchMode ? (
            <Stack direction="row" spacing={1}>
              <Button onClick={() => { setIsBatchMode(false); setSelectedTokenIds([]); }} sx={{ color: 'rgba(255,255,255,0.5)', minWidth: 0, px: 2 }}>
                取消
              </Button>
              <Button
                onClick={() => handleOpenModal(initiativeTokens.filter(t => selectedTokenIds.includes(t.id)))}
                disabled={selectedTokenIds.length === 0}
                sx={{ bgcolor: '#bb99ff', color: '#0f172a', fontWeight: 'bold', borderRadius: 4, px: 2, '&:hover': { bgcolor: '#a37af7' }, '&:disabled': { bgcolor: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.3)' } }}
              >
                編輯 ({selectedTokenIds.length})
              </Button>
            </Stack>
          ) : (
            <Button
              onClick={() => setIsBatchMode(true)}
              sx={{ bgcolor: 'rgba(255,255,255,0.1)', color: 'white', fontWeight: 'bold', borderRadius: 4, px: 2, '&:hover': { bgcolor: 'rgba(255,255,255,0.2)' } }}
            >
              選取
            </Button>
          )}
        </Stack>

        {sortedTokens.length === 0 ? (
          <Typography variant="body2" color="text.secondary" align="center" sx={{ mt: 4 }}>尚未加入 Token</Typography>
        ) : (
          <Stack spacing={1.5}>
            {sortedTokens.map((token, index) => {
              const tokenName = (token as any).text?.plainText || token.name;
              const meta = token.metadata[getPluginId("metadata")] as any;
              const activeStatuses = (meta?.statuses || []).filter((s: TokenStatus) => s.duration !== 0);
              const hasConcentration = activeStatuses.some((s: TokenStatus) => s.isConcentration);

              return (
                <Box key={token.id} sx={{ display: 'flex', alignItems: 'center', bgcolor: "rgba(255,255,255,0.05)", p: 1.5, borderRadius: 2 }}>
                  {isBatchMode && (
                    <MuiCheckbox
                      checked={selectedTokenIds.includes(token.id)}
                      onChange={() => handleToggleSelect(token.id)}
                      sx={{ color: 'rgba(255,255,255,0.3)', '&.Mui-checked': { color: '#bb99ff' }, p: 0, mr: 1.5 }}
                    />
                  )}
                  <Box
                    onClick={() => {
                      if (isBatchMode) {
                        handleToggleSelect(token.id);
                      } else {
                        handleOpenModal([token]);
                      }
                    }}
                    sx={{ display: 'flex', alignItems: 'center', flex: 1, cursor: 'pointer' }}
                  >
                    <Typography sx={{ width: 24, fontWeight: 'bold', color: 'rgba(255,255,255,0.5)', textAlign: 'center', mr: 1 }}>
                      {index + 1}
                    </Typography>
                    <Avatar src={(token as any).image?.url} sx={{ width: 42, height: 42, mr: 2 }} />
                    <Typography sx={{ flex: 1, fontWeight: 'bold', fontSize: '16px' }}>{tokenName}</Typography>
                    
                    {hasConcentration && (
                      <Typography sx={{ color: '#fbbf24', fontSize: '12px', fontWeight: 'bold', mr: 1.5, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <StarRoundedIcon sx={{ fontSize: 16 }} /> 專注
                      </Typography>
                    )}
                    {activeStatuses.length > 0 && (
                      <Box sx={{ bgcolor: '#90caf9', color: '#000', px: 1.5, py: 0.2, borderRadius: 4, fontWeight: 'bold', fontSize: '12px' }}>
                        {activeStatuses.length}
                      </Box>
                    )}
                  </Box>
                </Box>
              );
            })}
          </Stack>
        )}
      </div>

      <Dialog
        open={isModalOpen}
        onClose={() => { setIsModalOpen(false); setIsBatchMode(false); setSelectedTokenIds([]); setActiveTab(0); setViewState("main"); }}
        // Set fixed dimensions and column layout
        PaperProps={{ sx: { bgcolor: '#2a2d40', color: 'white', borderRadius: 4, width: '420px', height: '580px', backgroundImage: 'none', overflow: 'hidden', display: 'flex', flexDirection: 'column' } }}
      >
        {viewState === "main" ? (
          <>
            <Box sx={{ position: 'sticky', top: 0, zIndex: 50, bgcolor: '#2a2d40', px: 2.5, pt: 2.5, pb: 0, borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
                  編輯狀態 {editingTokens.length > 1 ? `(${editingTokens.length} 個選取)` : ''}
                </Typography>
                <Stack direction="row" spacing={1}>
                  <Button onClick={handleSaveModal} sx={{ bgcolor: '#bb99ff', color: '#0f172a', fontWeight: 'bold', px: 3, borderRadius: 2, '&:hover': { bgcolor: '#a37af7' } }}>
                    儲存
                  </Button>
                  <IconButton onClick={() => { setIsModalOpen(false); setIsBatchMode(false); setSelectedTokenIds([]); setActiveTab(0); setViewState("main"); }} sx={{ color: 'rgba(255,255,255,0.5)' }}>
                    <CloseIcon />
                  </IconButton>
                </Stack>
              </Box>
              {/* Added variant="fullWidth" to spread tabs evenly */}
              <Tabs value={activeTab} onChange={(_, nv) => setActiveTab(nv)} textColor="inherit" variant="fullWidth" sx={{ minHeight: 40, '& .MuiTabs-indicator': { backgroundColor: '#bb99ff' } }}>
                <Tab label="狀態庫" sx={{ minHeight: 40, fontWeight: 'bold', color: activeTab === 0 ? '#bb99ff' : 'rgba(255,255,255,0.6)', py: 1 }} />
                <Tab label={`現有狀態 (${editingStatuses.length})`} sx={{ minHeight: 40, fontWeight: 'bold', color: activeTab === 1 ? '#bb99ff' : 'rgba(255,255,255,0.6)', py: 1 }} />
              </Tabs>
            </Box>

            {/* Changed from minHeight/maxHeight to flex: 1 to fill available space perfectly */}
            <Box sx={{ p: 2.5, overflowY: 'auto', flex: 1 }}>
              {activeTab === 0 && (
                <Box>
                  <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
                    <Select
                      value={filterCategory}
                      onChange={(e) => setFilterCategory(e.target.value)}
                      displayEmpty
                      MenuProps={{ PaperProps: { sx: { bgcolor: '#2a2d40', color: 'white', maxHeight: 250 } } }}
                      sx={{ flex: 1, bgcolor: 'rgba(255,255,255,0.05)', color: 'white', '& .MuiSelect-icon': { color: 'white' }, borderRadius: 2, height: 36 }}
                    >
                      {allCategories.map(c => (
                        <MenuItem value={c} key={c}>{c}</MenuItem>
                      ))}
                    </Select>
                    <Button
                      onClick={openCreateModal}
                      sx={{ bgcolor: 'rgba(255,255,255,0.1)', color: 'white', borderRadius: 2, height: 36, px: 2, '&:hover': { bgcolor: 'rgba(255,255,255,0.2)' } }}
                      startIcon={<AddRoundedIcon />}
                    >
                      新增
                    </Button>
                  </Stack>
                  <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 1.5 }}>
                    {allStatusesToRender.filter(s => filterCategory === "全部" || s.category === filterCategory).map(statusDef => {
                      const isActive = editingStatuses.some(s => s.name === statusDef.name);
                      const isCustom = !DEFAULT_STATUSES.some(s => s.name === statusDef.name);

                      return (
                        <Box key={`grid-${statusDef.name}`} sx={{ position: 'relative' }}>
                          <Tooltip title={`${statusDef.name} ${statusDef.category ? `[${statusDef.category}]` : ''}`}>
                            <Box
                              onClick={() => handleToggleEditingStatus(statusDef.name, statusDef.iconUrl)}
                              sx={{
                                aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                bgcolor: isActive ? 'rgba(187, 153, 255, 0.2)' : 'rgba(255,255,255,0.05)',
                                borderRadius: 2, cursor: 'pointer', transition: '0.2s',
                                border: isActive ? '1px solid rgba(187, 153, 255, 0.5)' : '1px solid transparent',
                                '&:hover': { bgcolor: isActive ? 'rgba(187, 153, 255, 0.3)' : 'rgba(255,255,255,0.1)' }
                              }}
                            >
                              {statusDef.iconUrl ? (
                                <img src={statusDef.iconUrl} alt={statusDef.name} style={{ width: 48, height: 48, opacity: isActive ? 1 : 0.4, objectFit: 'cover', borderRadius: '50%' }} />
                              ) : (
                                <Typography sx={{ fontSize: '10px', fontWeight: 'bold', color: isActive ? '#fff' : 'rgba(255,255,255,0.5)' }}>無圖示</Typography>
                              )}
                            </Box>
                          </Tooltip>
                          {isCustom && (
                            <Box
                              onClick={(e) => { e.stopPropagation(); openEditModal(statusDef); }}
                              sx={{ position: 'absolute', top: -6, right: -6, bgcolor: '#475569', borderRadius: '50%', width: 20, height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 10, border: '2px solid #2a2d40', '&:hover': { bgcolor: '#64748b' } }}
                            >
                              <ModeEditRoundedIcon sx={{ fontSize: 12, color: 'white' }} />
                            </Box>
                          )}
                        </Box>
                      );
                    })}
                  </Box>
                </Box>
              )}
              {activeTab === 1 && (
                <Box>
                  {editingStatuses.length === 0 ? (
                    <Typography sx={{ fontSize: '13px', color: 'rgba(255,255,255,0.3)', textAlign: 'center', py: 4 }}>尚無狀態</Typography>
                  ) : (
                    <Stack spacing={1.5}>
                      {editingStatuses.map(status => (
                        <Box key={`active-${status.name}`} sx={{ bgcolor: "rgba(255,255,255,0.05)", p: 1.5, borderRadius: 2 }}>
                          <Stack direction="row" alignItems="center" justifyContent="space-between">
                            <Stack direction="row" alignItems="center" spacing={1.5}>
                              {status.iconUrl ? (
                                <img src={status.iconUrl} alt={status.name} style={{ width: 28, height: 28, opacity: 0.9, objectFit: 'cover', borderRadius: '50%' }} />
                              ) : (
                                <Box sx={{ width: 28, height: 28, borderRadius: '50%', bgcolor: 'rgba(255,255,255,0.2)' }} />
                              )}
                              <Typography sx={{ fontSize: '16px', fontWeight: 'bold' }}>{status.name}</Typography>
                            </Stack>
                            <Stack direction="row" alignItems="center" spacing={1}>
                              <Tooltip title={status.isConcentration ? "取消專注" : "設為專注"}>
                                <MuiCheckbox
                                  checked={!!status.isConcentration}
                                  onChange={(e) => handleUpdateDuration(status.name, { isConcentration: e.target.checked })}
                                  icon={<StarOutlineRoundedIcon sx={{ color: 'rgba(255,255,255,0.3)', fontSize: 24 }} />}
                                  checkedIcon={<StarRoundedIcon sx={{ color: '#fbbf24', fontSize: 24 }} />}
                                  sx={{ p: 0.5 }}
                                />
                              </Tooltip>
                              <button
                                onClick={() => handleUpdateDuration(status.name, { duration: status.duration === -1 ? 1 : -1 })}
                                className="px-2 py-1 flex items-center justify-center transition-colors border border-white/10 rounded-lg hover:bg-white/10"
                              >
                                {status.duration === -1 ? <InfinityIcon /> : <Typography sx={{ fontSize: '12px', fontWeight: 'bold', color: 'rgba(255,255,255,0.6)' }}>回合</Typography>}
                              </button>
                              {status.duration !== -1 && (
                                <div className="flex items-center gap-1 bg-black/20 rounded-lg px-2 py-1">
                                  <input
                                    type="text"
                                    value={status.duration}
                                    onChange={(e) => handleUpdateDuration(status.name, { duration: e.target.value as any })}
                                    onBlur={(e) => handleDurationBlur(status.name, e.target.value)}
                                    className="w-10 bg-transparent text-center text-sm font-bold text-[#90caf9] outline-none [-moz-appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                  />
                                  <span className="text-xs text-white/50">回</span>
                                </div>
                              )}
                            </Stack>
                          </Stack>
                        </Box>
                      ))}
                    </Stack>
                  )}
                </Box>
              )}
            </Box>
          </>
        ) : (
          <>
            <Box sx={{ position: 'sticky', top: 0, zIndex: 50, bgcolor: '#2a2d40', px: 2.5, py: 2, borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Stack direction="row" alignItems="center" spacing={1}>
                  <IconButton onClick={() => setViewState("main")} size="small" sx={{ color: 'white', mr: 1 }}>
                    <ArrowBackRoundedIcon />
                  </IconButton>
                  <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
                    {viewState === "create" ? "新增狀態" : "編輯狀態"}
                  </Typography>
                </Stack>
                {/* Close button is completely removed here */}
              </Box>
            </Box>
            
            {/* Same flex structural setup for edit interface to match modal height */}
            <Box sx={{ p: 2.5, overflowY: 'auto', flex: 1 }}>
              <Stack spacing={2}>
                <Box>
                  <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.6)', mb: 0.5, display: 'block' }}>分類 (選填)</Typography>
                  <input type="text" value={newStatusCategory} onChange={e => setNewStatusCategory(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-[#bb99ff]" placeholder="自訂分類..." />
                </Box>
                <Box>
                  <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.6)', mb: 0.5, display: 'block' }}>狀態名稱</Typography>
                  <input type="text" value={newStatusName} onChange={e => setNewStatusName(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-[#bb99ff]" />
                </Box>
                <Box>
                  <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.6)', mb: 0.5, display: 'block' }}>圖示來源</Typography>
                  <Stack direction="row" spacing={1}>
                    <Select
                      value={newStatusIconUrl}
                      onChange={(e) => setNewStatusIconUrl(e.target.value)}
                      displayEmpty
                      // Explicitly render value to show the custom uploaded image safely
                      renderValue={(selected) => {
                        if (!selected) return <Typography sx={{ fontSize: '14px', color: 'rgba(255,255,255,0.5)' }}>請選擇或上傳圖示</Typography>;
                        return (
                          <Box sx={{ display: 'flex', alignItems: 'center', height: '100%' }}>
                            <img src={selected as string} style={{ width: 28, height: 28, objectFit: 'cover', borderRadius: '50%' }} alt="icon" />
                          </Box>
                        );
                      }}
                      MenuProps={{
                        // Increased width for the dropdown menu
                        PaperProps: { sx: { maxHeight: 280, width: 340, bgcolor: '#2a2d40', color: 'white' } },
                        MenuListProps: { sx: { display: 'flex', flexWrap: 'wrap', gap: 1.5, p: 1.5 } }
                      }}
                      sx={{ flex: 1, bgcolor: 'rgba(255,255,255,0.05)', color: 'white', '& .MuiSelect-icon': { color: 'white' }, borderRadius: 2, height: 48 }}
                    >
                      {allAvailableIcons.map(url => (
                        <MenuItem value={url} key={url} sx={{ width: 48, height: 48, p: 0.5, borderRadius: 1, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                          <img src={url} style={{ width: 36, height: 36, objectFit: 'cover', borderRadius: '50%' }} alt="icon" />
                        </MenuItem>
                      ))}
                      {/* Hidden menu item allows custom uploaded image to be registered by Select */}
                      {newStatusIconUrl && !allAvailableIcons.includes(newStatusIconUrl) && (
                        <MenuItem value={newStatusIconUrl} sx={{ display: 'none' }}></MenuItem>
                      )}
                    </Select>
                    
                    {/* Replaced URL input with an Upload button */}
                    <Button
                      component="label"
                      sx={{ bgcolor: 'rgba(255,255,255,0.1)', color: 'white', borderRadius: 2, px: 2, minWidth: '80px', '&:hover': { bgcolor: 'rgba(255,255,255,0.2)' } }}
                    >
                      上傳
                      <input type="file" accept="image/*" hidden onChange={handleIconUpload} />
                    </Button>
                  </Stack>
                </Box>
                <Box>
                  <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.6)', mb: 0.5, display: 'block' }}>狀態說明 (選填)</Typography>
                  <input type="text" value={newStatusDesc} onChange={e => setNewStatusDesc(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-[#bb99ff]" />
                </Box>
                <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                  {viewState === "edit" && editingCustomName && (
                    <Button onClick={() => handleDeleteCustomStatus(editingCustomName)} sx={{ color: '#ef4444', bgcolor: 'rgba(239, 68, 68, 0.1)', flex: 1, borderRadius: 2, '&:hover': { bgcolor: 'rgba(239, 68, 68, 0.2)' } }}>
                      刪除
                    </Button>
                  )}
                  <Button onClick={handleSaveCustomStatus} sx={{ bgcolor: '#bb99ff', color: '#0f172a', fontWeight: 'bold', borderRadius: 2, py: 1, flex: 2, '&:hover': { bgcolor: '#a37af7' } }}>
                    儲存狀態
                  </Button>
                </Stack>
              </Stack>
            </Box>
          </>
        )}
      </Dialog>
    </div>
  );
}