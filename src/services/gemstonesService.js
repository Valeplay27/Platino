/**
 * Retorna la URL del certificado gemológico oficial (enlace externo o reporte online)
 * Si se definió `certUrl`, se usa directamente. De lo contrario, genera el enlace oficial
 * de consulta pública para laboratorios reconocidos como GIA, IGI o HRD.
 */
/**
 * Retorna el texto legible del número de certificado para mostrar en pantalla.
 * Si certNumber era una URL completa, extrae el nombre de archivo o código.
 */
/**
 * Detecta con certeza si un artículo es una Gema/Diamante suelto (no una joya montada como anillo, aro o arete)
 */
export const isItemGemstone = (item) => {
  if (!item) return false;
  if (item.isGemstone === true || item.category === "gemas") return true;

  const name = (item.name || "").toLowerCase();

  // Si explícitamente es una pieza de orfebrería montada, no es una gema suelta
  const isJewelryPiece =
    name.includes("anillo") ||
    name.includes("aro") ||
    name.includes("solitario") ||
    name.includes("aretes") ||
    name.includes("arete") ||
    name.includes("dije") ||
    name.includes("pulsera") ||
    name.includes("collar") ||
    name.includes("churumbela") ||
    name.includes("alianza");

  if (isJewelryPiece) return false;

  // Si contiene marcadores inequívocos de gemas sueltas
  return (
    name.includes("moissanit") || // Moissanite o Moissanita
    name.includes("diamante") ||
    name.includes("gema") ||
    name.includes("zafiro") ||
    name.includes("rubi") ||
    name.includes("rubí") ||
    name.includes("esmeralda") ||
    name.includes("topacio") ||
    name.includes("aguamarina") ||
    Boolean(item.carat && item.certNumber)
  );
};

export const getGemCertificateDisplay = (gem) => {
  if (!gem) return "";
  const raw = (gem.certNumber || "").trim().replace(/\s*\([^\)]*l[aá]ser[^\)]*\)/gi, "").trim();
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    try {
      const url = new URL(raw);
      const pathname = url.pathname;
      const filename = pathname.substring(pathname.lastIndexOf("/") + 1);
      return decodeURIComponent(filename).replace(/\.[^/.]+$/, "") || raw;
    } catch {
      return raw;
    }
  }
  return raw;
};

export const getGemCertificateUrl = (gem) => {
  if (!gem) return "";
  if (typeof gem.certUrl === "string" && gem.certUrl.trim() !== "") {
    return gem.certUrl.trim();
  }

  const certNumber = (gem.certNumber || "").trim();
  const certOrg = (gem.certificate || "").toUpperCase();

  if (!certNumber) return "";

  // Si el propio certNumber ya es una URL
  if (certNumber.startsWith("http://") || certNumber.startsWith("https://")) {
    return certNumber;
  }

  // Extraer dígitos limpios para los portales de verificación oficial
  const digitsOnly = certNumber.replace(/[^0-9]/g, "");

  if (certOrg.includes("GIA") && digitsOnly) {
    return `https://www.gia.edu/report-check?reportno=${digitsOnly}`;
  }
  if (certOrg.includes("IGI") && digitsOnly) {
    return `https://www.igi.org/verify-your-report/?r=${digitsOnly}`;
  }
  if (certOrg.includes("HRD") && digitsOnly) {
    return `https://my.hrdantwerp.com/?id=34&record_number=${digitsOnly}`;
  }

  return "";
};

// Servicio de administración y persistencia de Gemas y Diamantes Certificados para Platino Perú
import { CERTIFIED_GEMSTONES } from "../data/gemstones";
import { getRemoteData, setRemoteData } from "./remoteData";

/**
 * Laboratorios gemológicos por defecto
 */
export const DEFAULT_LABORATORIES = [
  { id: "GIA", code: "GIA", name: "GIA (Gemological Institute of America)" },
  { id: "IGI", code: "IGI", name: "IGI (International Gemological Institute)" },
  { id: "HRD", code: "HRD", name: "HRD Antwerp (Bélgica)" },
  { id: "AGS", code: "AGS", name: "AGS (American Gem Society)" },
  { id: "EGL", code: "EGL", name: "EGL (European Gemological Laboratory)" },
  { id: "GCAL", code: "GCAL", name: "GCAL (Gem Certification & Assurance Lab)" },
  { id: "GUBELIN", code: "GÜBELIN", name: "Gübelin Gem Lab (Suiza)" },
  { id: "SSEF", code: "SSEF", name: "SSEF (Swiss Gemmological Institute)" },
  { id: "PLATINO", code: "PLATINO", name: "Laboratorio Gemológico Platino (Perú)" },
];

/**
 * Obtiene los laboratorios gemológicos almacenados (o por defecto)
 */
export const getStoredLaboratories = () => {
  const parsed = getRemoteData("laboratories", DEFAULT_LABORATORIES);
  return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_LABORATORIES;
};

/**
 * Guarda los laboratorios gemológicos en el servidor y emite evento reactivo
 */
export const saveStoredLaboratories = (laboratories) => {
  setRemoteData("laboratories", laboratories, "platino_gem_laboratories_updated");
  return true;
};

/**
 * Agrega un nuevo laboratorio gemológico personalizado
 */
export const addLaboratory = (newLab) => {
  const current = getStoredLaboratories();
  const name = typeof newLab === "string" ? newLab.trim() : (newLab.name || "").trim();
  const rawCode = typeof newLab === "object" && newLab.code ? newLab.code.trim() : name.split(" ")[0];
  const code = (rawCode || name).toUpperCase();
  if (!name) return null;

  // Evitar duplicados por nombre o código
  const exists = current.find(
    (l) => l.name.toLowerCase() === name.toLowerCase() || l.code.toLowerCase() === code.toLowerCase()
  );
  if (exists) return exists;

  const created = {
    id: `LAB-${Date.now().toString(36).toUpperCase()}`,
    name,
    code,
    isCustom: true,
    createdAt: new Date().toISOString(),
  };

  const updated = [...current, created];
  saveStoredLaboratories(updated);
  return created;
};

/**
 * Elimina un laboratorio gemológico (si es personalizado)
 */
export const deleteLaboratory = (labId) => {
  const current = getStoredLaboratories();
  const filtered = current.filter((l) => l.id !== labId && l.code !== labId);
  saveStoredLaboratories(filtered);
  return true;
};

/**
 * Subcategorías de gemas por defecto (ordenadas alfabéticamente)
 */
export const DEFAULT_GEM_SUBCATEGORIES = [
  "Aguamarina",
  "Alejandrita",
  "Amatista",
  "Citrino",
  "Diamante",
  "Esmeralda",
  "Granate",
  "Moissanita",
  "Ópalo",
  "Peridoto",
  "Rubí",
  "Tanzanita",
  "Topacio",
  "Turmalina",
  "Zafiro",
];

const sortSubcategoriesAlpha = (list) => {
  const map = new Map();
  (Array.isArray(list) ? list : []).forEach((item) => {
    const label = String(item || "").trim();
    if (!label) return;
    const key = label.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (!map.has(key)) {
      map.set(key, label);
    }
  });
  return Array.from(map.values()).sort((a, b) =>
    a.localeCompare(b, "es", { sensitivity: "base" })
  );
};

/**
 * Obtiene las subcategorías de gemas almacenadas (siempre en orden alfabético A-Z)
 */
export const getStoredGemSubcategories = () => {
  const parsed = getRemoteData("gem_subcategories", DEFAULT_GEM_SUBCATEGORIES);
  const base = Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_GEM_SUBCATEGORIES;
  // Incluir también cualquier subcategoría asignada a gemas existentes
  const fromGems = getStoredGemstones()
    .map((g) => (g?.subcategory || "").trim())
    .filter(Boolean);
  return sortSubcategoriesAlpha([...base, ...fromGems]);
};

/**
 * Guarda las subcategorías de gemas en el servidor y emite evento reactivo
 */
export const saveStoredGemSubcategories = (subcategories) => {
  const sorted = sortSubcategoriesAlpha(subcategories);
  setRemoteData("gem_subcategories", sorted, "platino_gem_subcategories_updated");
  return sorted;
};

/**
 * Crea una nueva subcategoría de gema y la ordena alfabéticamente
 */
export const addGemSubcategory = (rawLabel) => {
  const label = String(rawLabel || "").trim();
  if (!label) return null;
  const current = getStoredGemSubcategories();
  const updated = saveStoredGemSubcategories([...current, label]);
  return updated.find(
    (item) =>
      item.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") ===
      label.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  ) || label;
};

/**
 * Elimina una subcategoría de gema
 */
export const deleteGemSubcategory = (labelToRemove) => {
  const targetKey = String(labelToRemove || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const parsed = getRemoteData("gem_subcategories", DEFAULT_GEM_SUBCATEGORIES);
  const base = Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_GEM_SUBCATEGORIES;
  const filtered = base.filter(
    (item) =>
      String(item || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "") !== targetKey
  );
  saveStoredGemSubcategories(filtered);
  return true;
};

/**
 * Normaliza una gema garantizando campos de unidades y sincronización de stock
 */
export const normalizeGemstone = (g) => {
  const rawUnits = g.units !== undefined ? Number(g.units) : (g.inStock !== false ? 1 : 0);
  const units = Math.max(0, isNaN(rawUnits) ? 0 : rawUnits);
  const inStock = units > 0 && g.inStock !== false;

  const cleanCert = (g.certNumber || "").replace(/\s*\([^\)]*l[aá]ser[^\)]*\)/gi, "").trim();

  return {
    ...g,
    certNumber: cleanCert,
    table: g.table || "58%",
    depth: g.depth || "62.1%",
    fluorescence: g.fluorescence || "Ninguna",
    units,
    inStock,
    isRealPhoto: g.isRealPhoto !== false,
    certUrl: (g.certUrl || "").trim(),
    price: Number(g.price) || 0,
    priceFormatted: g.priceFormatted || `S/. ${(Number(g.price) || 0).toLocaleString("es-PE")}`,
  };
};

/**
 * Obtiene la lista actual de gemas certificadas (desde el servidor o por defecto)
 */
export const getStoredGemstones = () => {
  const parsed = getRemoteData("gemstones", CERTIFIED_GEMSTONES);
  return Array.isArray(parsed) && parsed.length > 0
    ? parsed.map(normalizeGemstone)
    : CERTIFIED_GEMSTONES.map(normalizeGemstone);
};

/**
 * Guarda la lista de gemas en el servidor y emite evento global
 */
export const saveStoredGemstones = (gemstones) => {
  const normalized = (gemstones || []).map(normalizeGemstone);
  setRemoteData("gemstones", normalized, "platino_gemstones_updated");
  return true;
};

/**
 * Agrega una nueva gema certificada
 */
export const addGemstone = (newGem) => {
  const current = getStoredGemstones();
  const id = newGem.id || `GEM-${Date.now().toString(36).toUpperCase()}`;
  const priceNum = Number(newGem.price) || 0;
  const rawUnits = newGem.units !== undefined ? Number(newGem.units) : 1;
  const unitsNum = Math.max(0, isNaN(rawUnits) ? 0 : rawUnits);
  const inStock = unitsNum > 0 && newGem.inStock !== false;
  
  const created = normalizeGemstone({
    ...newGem,
    id,
    price: priceNum,
    priceFormatted: `S/. ${priceNum.toLocaleString("es-PE")}`,
    units: unitsNum,
    inStock,
    mm: parseFloat(newGem.mm || newGem.dimensions) || 7.0,
    dimensions: newGem.dimensions || `${newGem.mm || 7.0} x ${newGem.mm || 7.0} x 4.0 mm`,
    createdAt: new Date().toISOString(),
  });

  const updated = [created, ...current];
  saveStoredGemstones(updated);
  return created;
};

/**
 * Actualiza una gema existente
 */
export const updateGemstone = (id, updatedFields) => {
  const current = getStoredGemstones();
  const index = current.findIndex((g) => g.id === id);
  if (index === -1) return null;

  const priceNum = updatedFields.price !== undefined ? Number(updatedFields.price) : current[index].price;
  
  let unitsNum = current[index].units !== undefined ? current[index].units : 1;
  if (updatedFields.units !== undefined) {
    const parsed = Number(updatedFields.units);
    unitsNum = Math.max(0, isNaN(parsed) ? 0 : parsed);
  }
  const inStock = unitsNum > 0 && updatedFields.inStock !== false;

  const updatedItem = normalizeGemstone({
    ...current[index],
    ...updatedFields,
    price: priceNum,
    priceFormatted: `S/. ${priceNum.toLocaleString("es-PE")}`,
    units: unitsNum,
    inStock,
    mm: updatedFields.mm ? parseFloat(updatedFields.mm) : current[index].mm,
    updatedAt: new Date().toISOString(),
  });

  const updatedList = [...current];
  updatedList[index] = updatedItem;
  saveStoredGemstones(updatedList);
  return updatedItem;
};

/**
 * Actualiza directamente las unidades de una gema
 */
export const updateGemstoneUnits = (id, newUnits) => {
  const current = getStoredGemstones();
  const index = current.findIndex((g) => g.id === id);
  if (index === -1) return null;

  const parsed = Number(newUnits);
  const unitsNum = Math.max(0, isNaN(parsed) ? 0 : parsed);
  const inStock = unitsNum > 0;

  const updatedItem = {
    ...current[index],
    units: unitsNum,
    inStock,
    updatedAt: new Date().toISOString(),
  };

  current[index] = normalizeGemstone(updatedItem);
  saveStoredGemstones([...current]);
  return current[index];
};

/**
 * Elimina una gema por su ID
 */
export const deleteGemstone = (id) => {
  const current = getStoredGemstones();
  const filtered = current.filter((g) => g.id !== id);
  saveStoredGemstones(filtered);
  return true;
};

/**
 * Alterna el estado de stock (En Stock / Agotado)
 */
export const toggleGemstoneStock = (id) => {
  const current = getStoredGemstones();
  const index = current.findIndex((g) => g.id === id);
  if (index === -1) return false;

  const currentItem = current[index];
  const nextInStock = !currentItem.inStock;
  
  let newUnits = currentItem.units;
  if (nextInStock && (!newUnits || newUnits <= 0)) {
    newUnits = 1; // Si reactiva stock y estaba en 0, asigna 1
  } else if (!nextInStock) {
    newUnits = 0; // Si se marca agotado, se fija en 0
  }

  current[index] = normalizeGemstone({
    ...currentItem,
    inStock: nextInStock,
    units: newUnits,
    updatedAt: new Date().toISOString(),
  });

  saveStoredGemstones([...current]);
  return current[index].inStock;
};

const findGemstoneIndex = (list, itemOrId) => {
  const idOrKey =
    typeof itemOrId === "string"
      ? itemOrId
      : itemOrId?.cartItemId || itemOrId?.id || itemOrId?.certNumber || "";
  const cleanId = String(idOrKey).replace(/^gem-/, "").trim();
  const certTarget = typeof itemOrId === "object" && itemOrId?.certNumber ? String(itemOrId.certNumber).trim() : "";
  const nameTarget = typeof itemOrId === "object" && itemOrId?.name ? String(itemOrId.name).trim().toLowerCase() : "";

  let index = list.findIndex(
    (g) =>
      (cleanId && (String(g.id) === cleanId || String(g.id) === String(idOrKey))) ||
      (idOrKey && `gem-${g.id || g.certNumber || ""}` === String(idOrKey)) ||
      (g.certNumber && certTarget && String(g.certNumber).trim() === certTarget) ||
      (g.certNumber && cleanId && String(g.certNumber).trim() === cleanId)
  );

  if (index === -1 && nameTarget) {
    index = list.findIndex((g) => String(g.name || "").trim().toLowerCase() === nameTarget);
  }
  return index;
};

/**
 * Disminuye el stock de una gema cuando se realiza una compra
 */
export const decrementGemstoneStock = (itemOrId, quantity = 1) => {
  const current = getStoredGemstones();
  const index = findGemstoneIndex(current, itemOrId);
  if (index === -1) return null;

  const currentUnits = Number(current[index].units || 0);
  const qtyNum = Math.max(1, Number(quantity || 1));
  const newUnits = Math.max(0, currentUnits - qtyNum);
  const inStock = newUnits > 0;

  current[index] = normalizeGemstone({
    ...current[index],
    units: newUnits,
    inStock,
    updatedAt: new Date().toISOString(),
  });

  saveStoredGemstones([...current]);
  return current[index];
};

/**
 * Restaura el stock de una gema cuando se cancela o elimina un pedido
 */
export const incrementGemstoneStock = (itemOrId, quantity = 1) => {
  const current = getStoredGemstones();
  const index = findGemstoneIndex(current, itemOrId);
  if (index === -1) return null;

  const currentUnits = Number(current[index].units || 0);
  const qtyNum = Math.max(1, Number(quantity || 1));
  const newUnits = currentUnits + qtyNum;

  current[index] = normalizeGemstone({
    ...current[index],
    units: newUnits,
    inStock: newUnits > 0,
    updatedAt: new Date().toISOString(),
  });

  saveStoredGemstones([...current]);
  return current[index];
};

/**
 * Restablece las gemas al catálogo por defecto
 */
export const resetGemstonesToDefault = () => {
  const defaults = CERTIFIED_GEMSTONES.map(normalizeGemstone);
  saveStoredGemstones(defaults);
  return defaults;
};
