import type { Metadata } from "next";
import EternalChessWindow from "./EternalChessWindow";

export const metadata: Metadata = {
  title: "Fairy × LUNA Eternal Chess | ChartUI",
  description:
    "Eternal Chess — Slow Moves, No Collisions. A local 3D screensaver with crystal skulls and a looping Fairy GIF.",
};

export default function EternalChessPage() {
  return <EternalChessWindow />;
}
