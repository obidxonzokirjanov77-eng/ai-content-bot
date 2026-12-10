import {
  Activity, Anchor, AudioLines, BarChart3, Bell, Bookmark, Briefcase, Calendar, CalendarRange, Captions,
  Clapperboard, CreditCard, Crosshair, Film, History, ImagePlus, LayoutDashboard, LayoutGrid, Megaphone,
  MessageSquare, MonitorPlay, MousePointerClick, Music2, Radar, ScanSearch, Scissors, ScrollText, Settings,
  Shield, SlidersHorizontal, Sparkles, Star, Target, TrendingUp, Type, User, Users, Video, Wand2,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  Activity, Anchor, AudioLines, BarChart3, Bell, Bookmark, Briefcase, Calendar, CalendarRange, Captions,
  Clapperboard, CreditCard, Crosshair, Film, History, ImagePlus, LayoutDashboard, LayoutGrid, Megaphone,
  MessageSquare, MonitorPlay, MousePointerClick, Music2, Radar, ScanSearch, Scissors, ScrollText, Settings,
  Shield, SlidersHorizontal, Sparkles, Star, Target, TrendingUp, Type, User, Users, Video, Wand2,
};

export function Icon({ name, className, size = 18 }: { name: string; className?: string; size?: number }) {
  const C = ICONS[name] ?? Sparkles;
  return <C className={className} size={size} strokeWidth={1.75} aria-hidden />;
}
