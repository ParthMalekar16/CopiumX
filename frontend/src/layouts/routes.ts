import { ChartCandlestick, ChartNoAxesCombined, History, Landmark, LayoutGrid, Trophy, Wallet } from "lucide-react";

export const routes = [
  { href: "/", label: "Overview", description: "A fast look at all the questionable financial decisions you're currently holding.", icon: LayoutGrid },
  { href: "/charts", label: "Charts", description: "Analyze live and historical crypto prices.", icon: ChartCandlestick },
  { href: "/markets", label: "Markets", description: "Explore market prices and daily changes.", icon: ChartNoAxesCombined },
  { href: "/wallet", label: "Wallet", description: "Practice losing money before doing it for real.", icon: Wallet },
  { href: "/bank", label: "Bank", description: "Borrow virtual cash and manage your loans.", icon: Landmark },
  { href: "/activity", label: "Activity", description: "Review your trades and wallet transactions.", icon: History },
  { href: "/leaderboard", label: "Leaderboard", description: "Compare portfolio returns across CopiumX.", icon: Trophy },
] as const;

export type DashboardPath = (typeof routes)[number]["href"];
