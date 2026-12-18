import type { Metadata } from "next";
import FairyNavigationConsole from "./FairyNavigationConsole";

export const metadata: Metadata = {
  title: "Fairy Co-driver Console | ChartUI",
  description: "Local-only navigation and AI co-driver interface prototype.",
};

export default function FairyConsolePage() {
  return <FairyNavigationConsole />;
}
