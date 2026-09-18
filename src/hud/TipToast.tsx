import { useMemo } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { getPluginId } from "../helpers/getPluginId";
import { dndTips } from "../helpers/dndTips";

export function TipToast() {
  const tip = useMemo(() => dndTips[Math.floor(Math.random() * dndTips.length)], []);

  return (
    <div className="relative flex h-full w-full flex-col justify-center overflow-hidden rounded-lg border border-white/10 bg-[#222639] p-4 text-white shadow-lg">
      <button 
        onClick={() => OBR.popover.close(getPluginId("tip-toast"))} 
        className="absolute right-2 top-2 text-white/40 hover:text-white outline-none transition-colors"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
      </button>
      <div className="flex items-center gap-2 mb-1">
        <span className="text-sm font-bold text-yellow-400">💡 提示</span>
      </div>
      {/* Increase line-clamp to 4 for better text visibility */}
      <div className="text-sm font-medium text-gray-200 tracking-wide leading-relaxed line-clamp-4">
        {tip}
      </div>
    </div>
  );
}