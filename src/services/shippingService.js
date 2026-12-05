// src/services/shippingService.js
import { getRemoteData, setRemoteData } from "./remoteData";

const normalizeDeptName = (dept) =>
  String(dept || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export const DEFAULT_SHIPPING_CONFIG = {
  limaCallaoJewelry: 0, // Gratis
  limaCallaoGems: 15,   // S/. 15
  provincesJewelry: 20, // S/. 20
  provincesGems: 25,    // S/. 25
  customDepartmentRates: {},
  notes: "Tarifas oficiales para envíos a domicilio en Lima Metropolitana, Callao y Provincias."
};

/**
 * Obtiene la configuración de tarifas de envío
 */
export function getShippingConfig() {
  const parsed = getRemoteData("shipping_config", DEFAULT_SHIPPING_CONFIG);
  if (parsed && typeof parsed === "object") {
    return {
      ...DEFAULT_SHIPPING_CONFIG,
      ...parsed,
      customDepartmentRates: parsed.customDepartmentRates || {}
    };
  }
  return DEFAULT_SHIPPING_CONFIG;
}

/**
 * Guarda la configuración de tarifas de envío y emite evento reactivo
 */
export function saveShippingConfig(newConfig) {
  const payload = {
    ...DEFAULT_SHIPPING_CONFIG,
    ...newConfig,
    updatedAt: new Date().toISOString()
  };
  setRemoteData("shipping_config", payload, "platino_shipping_updated");
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("platino_shipping_updated", { detail: payload }));
  }
  return payload;
}

/**
 * Calcula el costo de envío exacto según la modalidad, departamento y tipo de producto.
 */
export function calculateShippingCost({ isGemOnly = false, deliveryType = "recojo_sede", department = "Lima" }) {
  if (deliveryType === "recojo_sede") {
    return 0;
  }

  const config = getShippingConfig();
  const normDept = normalizeDeptName(department);
  const isLimaOrCallao = normDept === "lima" || normDept === "callao";

  // Verificar si hay una tarifa personalizada para este departamento (insensible a mayúsculas/tildes)
  if (config.customDepartmentRates && typeof config.customDepartmentRates === "object") {
    const matchedKey = Object.keys(config.customDepartmentRates).find(
      (k) => normalizeDeptName(k) === normDept
    );
    if (matchedKey) {
      const custom = config.customDepartmentRates[matchedKey];
      if (isGemOnly && custom.gems !== undefined) return Math.max(0, Number(custom.gems) || 0);
      if (!isGemOnly && custom.jewelry !== undefined) return Math.max(0, Number(custom.jewelry) || 0);
    }
  }

  if (isGemOnly) {
    return isLimaOrCallao
      ? Math.max(0, Number(config.limaCallaoGems ?? 15) || 0)
      : Math.max(0, Number(config.provincesGems ?? 25) || 0);
  }

  return isLimaOrCallao
    ? Math.max(0, Number(config.limaCallaoJewelry ?? 0) || 0)
    : Math.max(0, Number(config.provincesJewelry ?? 20) || 0);
}
