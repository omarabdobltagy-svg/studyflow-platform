import React from "react";
import CanvasScreen from "../canvas/CanvasScreen";

/**
 * محور — one screen at every width.
 *
 * The route used to fork at 640px between two different components, so a fix
 * in one never reached the other. This is the single entry point the route
 * renders now; the plan's stations are being moved into it piece by piece, and
 * until that lands it is the screen that already works.
 */
export function HorizonScreen() {
  return <CanvasScreen />;
}

export default HorizonScreen;
