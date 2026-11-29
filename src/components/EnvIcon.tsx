import TerrainRoundedIcon from "@mui/icons-material/TerrainRounded";
import WbTwilightRoundedIcon from "@mui/icons-material/WbTwilightRounded";
import DarkModeRoundedIcon from "@mui/icons-material/DarkModeRounded";
import CloudQueueRoundedIcon from "@mui/icons-material/CloudQueueRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import AcUnitRoundedIcon from "@mui/icons-material/AcUnitRounded";
import WaterRoundedIcon from "@mui/icons-material/WaterRounded";
import CompressRoundedIcon from "@mui/icons-material/CompressRounded";
import FilterHdrRoundedIcon from "@mui/icons-material/FilterHdrRounded";
import AirRoundedIcon from "@mui/icons-material/AirRounded";
import UmbrellaRoundedIcon from "@mui/icons-material/UmbrellaRounded";
import SevereColdRoundedIcon from "@mui/icons-material/SevereColdRounded";
import WhatshotRoundedIcon from "@mui/icons-material/WhatshotRounded";
import ScienceRoundedIcon from "@mui/icons-material/ScienceRounded";
import DoNotDisturbAltRoundedIcon from "@mui/icons-material/DoNotDisturbAltRounded";
import AutoFixHighRoundedIcon from "@mui/icons-material/AutoFixHighRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import NightsStayRoundedIcon from "@mui/icons-material/NightsStayRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import OpacityRoundedIcon from "@mui/icons-material/OpacityRounded";
import WavesRoundedIcon from "@mui/icons-material/WavesRounded";
import LocalFireDepartmentRoundedIcon from "@mui/icons-material/LocalFireDepartmentRounded";
import BugReportRoundedIcon from "@mui/icons-material/BugReportRounded";
import HourglassEmptyRoundedIcon from "@mui/icons-material/HourglassEmptyRounded";

export function EnvIcon({ iconKey, size = 16 }: { iconKey?: string; size?: number }) {
  const sx = { fontSize: size };
  switch (iconKey) {
    case "dim":
      return <WbTwilightRoundedIcon sx={sx} />;
    case "dark":
      return <DarkModeRoundedIcon sx={sx} />;
    case "fog":
      return <CloudQueueRoundedIcon sx={sx} />;
    case "smoke":
      return <VisibilityOffRoundedIcon sx={sx} />;
    case "ice":
      return <AcUnitRoundedIcon sx={sx} />;
    case "thinice":
      return <WarningAmberRoundedIcon sx={sx} />;
    case "water":
      return <WaterRoundedIcon sx={sx} />;
    case "frigid":
      return <OpacityRoundedIcon sx={sx} />;
    case "deepwater":
      return <WavesRoundedIcon sx={sx} />;
    case "squeeze":
      return <CompressRoundedIcon sx={sx} />;
    case "altitude":
      return <FilterHdrRoundedIcon sx={sx} />;
    case "wind":
      return <AirRoundedIcon sx={sx} />;
    case "rain":
      return <UmbrellaRoundedIcon sx={sx} />;
    case "cold":
      return <SevereColdRoundedIcon sx={sx} />;
    case "heat":
      return <WhatshotRoundedIcon sx={sx} />;
    case "poison":
      return <ScienceRoundedIcon sx={sx} />;
    case "inferno":
      return <LocalFireDepartmentRoundedIcon sx={sx} />;
    case "web":
      return <BugReportRoundedIcon sx={sx} />;
    case "quicksand":
      return <HourglassEmptyRoundedIcon sx={sx} />;
    case "antimagic":
      return <DoNotDisturbAltRoundedIcon sx={sx} />;
    case "wild":
      return <AutoFixHighRoundedIcon sx={sx} />;
    case "holy":
      return <AutoAwesomeRoundedIcon sx={sx} />;
    case "unholy":
      return <NightsStayRoundedIcon sx={sx} />;
    case "terrain":
    default:
      return <TerrainRoundedIcon sx={sx} />;
  }
}