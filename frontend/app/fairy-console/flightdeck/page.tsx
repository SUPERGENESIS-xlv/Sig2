import type { Metadata } from "next";
import FairyFlightdeck from "./FairyFlightdeck";

export const metadata: Metadata = {
  title: "Fairy Flightdeck | ChartUI",
  description:
    "Local demo control room for a simulated game-engine session, route optimization, and signed UTC event timestamps.",
};

export default function FairyFlightdeckPage() {
  return <FairyFlightdeck />;
}
