import assert from "node:assert/strict";
import { getConvocationRole } from "../src/utils/convocationRoles.js";

for (const [role, group] of [
  ["Prima punta", "Attaccante"], ["Ala sinistra", "Attaccante"],
  ["Ala Destra", "Attaccante"], ["Seconda Punta", "Attaccante"],
  [" CentrAvanti ", "Attaccante"], ["Attaccante", "Attaccante"],
  ["Difensore Centrale", "Difensore"], ["Terzino Sinistro", "Difensore"],
  ["Portiere", "Portiere"], ["Mezzala", "Centrocampista"],
  ["", "Altro"], ["Altro", "Altro"], [undefined, "Altro"],
]) assert.equal(getConvocationRole(role), group, String(role));
