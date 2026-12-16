import React from "react";
import type { UIConfidence } from "@core/types";
import { AR } from "../copy/ar";
import { Pill } from "./Pill";

export function ConfidenceLabel({ confidence }: { confidence: UIConfidence }) {
  if (confidence === "confirmed") {
    return <Pill variant="strong">{AR.confidence.confirmed}</Pill>;
  }
  if (confidence === "probable") {
    return <Pill>{AR.confidence.probable}</Pill>;
  }
  return <Pill variant="dashed">{AR.confidence.unconfirmed}</Pill>;
}
