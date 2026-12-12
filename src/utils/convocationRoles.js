import { normalizeRoleToGroup } from "./helpers.js";

const CONVOCATION_ROLE_BY_GROUP = new Map([
  ["Portieri", "Portiere"],
  ["Difensori", "Difensore"],
  ["Centrocampisti", "Centrocampista"],
  ["Attaccanti", "Attaccante"],
]);

export function getConvocationRole(role) {
  return CONVOCATION_ROLE_BY_GROUP.get(normalizeRoleToGroup(String(role ?? "").trim())) || "Altro";
}
