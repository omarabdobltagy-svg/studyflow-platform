import React from "react";
import { SpineScreen } from "./SpineScreen";

/**
 * محور — one screen at every width.
 *
 * The route used to fork at 640px between two different components, so a fix in
 * one never reached the other. This is the single entry point the route renders
 * now: one vertical line, the station he is on in the middle of it. The width
 * changes the column and the panels through CSS, never the component.
 */
export function HorizonScreen({ onAdd }: { onAdd?: () => void }) {
  return <SpineScreen onAdd={onAdd} />;
}

export default HorizonScreen;
