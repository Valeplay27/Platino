import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { formatPrice } from "../data/products";
import { DAMA_SIZES, getSizeAvailability } from "../services/inventoryService";
import { DiamondCutIcon } from "./GemstoneIcons";
import { getAssetUrl } from "../utils/assetHelper";

export const COMPROMISO_GEM_TYPES = [
  {
    id: "zirconita",
    name: "Zirconita",
    subtitle: "Gema base clásica",
    certificateBadge: null,
    priceDelta: 0,
  },
  {
    id: "zirconita-swarovski",
    name: "Zirconita Swarovski",
    subtitle: "Brillo extra suizo",
    certificateBadge: null,
    priceDelta: 80,
  },
  {
    id: "moissanita",
    name: "Moissanita",
    subtitle: "Dureza 9.25 y fuego supremo",
    certificateBadge: "Certificado GRA",
    priceDelta: 350,
  },
  {
    id: "diamante-lab",
    name: "Diamante Lab Grown",
    subtitle: "100% Diamante Real Ecológico",
    certificateBadge: "Certificado IGI",
    priceDelta: 1200,
  },
  {
    id: "diamante-natural",
    name: "Diamante Natural",
    subtitle: "Gema Preciosa Eterna",
    certificateBadge: "Certificado GIA",
    priceDelta: 2800,
  },
];

export function getProductGemTypes(product) {
  const customPrices = product?.gemTypePrices || {};
  const customModes = product?.gemTypeModes || {};
  const enabledMap = product?.enabledGemTypes;
  const customTypes = Array.isArray(product?.customGemTypes)
    ? product.customGemTypes
        .filter((gem) => gem && typeof gem.id === "string" && gem.id && typeof gem.name === "string" && gem.name.trim())
        .filter((gem) => !COMPROMISO_GEM_TYPES.some((defaultGem) => defaultGem.id === gem.id))
        .map((gem) => ({
          id: gem.id,
          name: gem.name.trim(),
          subtitle: typeof gem.subtitle === "string" ? gem.subtitle.trim() : "",
          certificateBadge: typeof gem.certificateBadge === "string" ? gem.certificateBadge.trim() : "",
          priceDelta: 0,
        }))
    : [];

  const filtered = [...COMPROMISO_GEM_TYPES, ...customTypes].filter((gem) => {
    if (!enabledMap || typeof enabledMap !== "object") return true;
    return enabledMap[gem.id] !== false;
  });

  const list = filtered.length > 0 ? filtered : [COMPROMISO_GEM_TYPES[0]];

  return list.map((gem) => {
    const mode = customModes[gem.id] || (gem.id === "diamante-natural" ? "quote" : "add");
    const isQuoteOnly = mode === "quote";

    let rawPrice = 0;
    if (customPrices[gem.id] !== undefined && customPrices[gem.id] !== "") {
      rawPrice = Number(customPrices[gem.id]);
    } else {
      rawPrice = gem.priceDelta;
    }
    if (isNaN(rawPrice)) rawPrice = 0;

    let finalDelta = rawPrice;
    if (isQuoteOnly) {
      finalDelta = 0;
    } else if (mode === "sub") {
      finalDelta = -Math.abs(rawPrice);
    } else {
      finalDelta = Math.abs(rawPrice);
    }

    return {
      ...gem,
      priceDelta: finalDelta,
      mode,
      isQuoteOnly,
    };
  });
}

export default function CompromisoConfigurator({
  product = {},
  selectedMetal = { name: "Plata 950", id: "plata-950" },
  handleSelectMetal = () => {},
  currentMetalPrice = 0,
  sizePriceAdjustment = 0,
  productStock = {},
  selectedSizeDama = "asesor",
  setSelectedSizeDama = () => {},
  hasEngraving = false,
  setHasEngraving = () => {},
  engravingText = "",
  setEngravingText = () => {},
  selectedGemType = COMPROMISO_GEM_TYPES[0],
  setSelectedGemType = () => {},
  selectedPresentation = "caja-verde-lujo",
  setSelectedPresentation = () => {},
  selectedPresentationObj = { name: "Caja de Lujo Esmeralda Platino (Recomendado)", price: 0 },
  presentationOptionsList = [],
  setMainImage = () => {},
  handleGoBack = () => {},
  totalPrice = 0,
  onAddToCart = () => {},
  currentStep: propCurrentStep,
  setCurrentStep: propSetCurrentStep,
  knowsSize: propKnowsSize,
  setKnowsSize: propSetKnowsSize,
  sizeValidationError: propSizeValidationError,
  setSizeValidationError: propSetSizeValidationError,
  isAdmin = false,
}) {
  const [localStep, setLocalStep] = useState(1);
  const currentStep = propCurrentStep !== undefined ? propCurrentStep : localStep;
  const setCurrentStep = propSetCurrentStep !== undefined ? propSetCurrentStep : setLocalStep;
  const navigate = useNavigate();
  const [modalOpen, setModalOpen] = useState(false);
  const [whatsappSedeModalOpen, setWhatsappSedeModalOpen] = useState(false);
  const [selectedOrderSede, setSelectedOrderSede] = useState("lima-centro");
  const [localKnowsSize, setLocalKnowsSize] = useState(false);
  const knowsSize = propKnowsSize !== undefined ? propKnowsSize : localKnowsSize;
  const setKnowsSize = propSetKnowsSize !== undefined ? propSetKnowsSize : setLocalKnowsSize;
  const [localSizeError, setLocalSizeError] = useState(false);
  const sizeValidationError = propSizeValidationError !== undefined ? propSizeValidationError : localSizeError;
  const setSizeValidationError = propSetSizeValidationError !== undefined ? propSetSizeValidationError : setLocalSizeError;
  const isSizeMissingWhenKnown = Boolean(knowsSize && (!selectedSizeDama || selectedSizeDama === "asesor"));
  const hasGemTypes = product?.hasGemTypeSelection !== false && product?.hasGemSelection !== false && (!product?.enabledGemTypes || Object.values(product.enabledGemTypes).some((v) => v !== false));

  // Al llegar al paso 3, mostrar la caja en el visor principal de la izquierda
  useEffect(() => {
    if (currentStep === 3) {
      if (selectedPresentationObj?.image) {
        setMainImage(getAssetUrl(selectedPresentationObj.image));
      }
    }
  }, [currentStep, selectedPresentationObj?.image, setMainImage]);

  const gemTypes = useMemo(() => getProductGemTypes(product), [product]);

  // Sincronizar selectedGemType con las gemas activas del producto
  useEffect(() => {
    if (gemTypes.length > 0) {
      const match = gemTypes.find((g) => g.id === selectedGemType?.id);
      if (match) {
        if (match.priceDelta !== selectedGemType?.priceDelta) {
          setSelectedGemType(match);
        }
      } else {
        setSelectedGemType(gemTypes[0]);
      }
    }
  }, [gemTypes, selectedGemType?.id, selectedGemType?.priceDelta, setSelectedGemType]);

  const gemCutLabel = useMemo(() => {
    const cutName = (product?.gemShape || product?.defaultGemShape || "REDONDO").toUpperCase();
    const dimensions = product?.gemDimensions || "6.0mm";
    return `CORTE ${cutName} | ${dimensions}`;
  }, [product?.gemShape, product?.defaultGemShape, product?.gemDimensions]);

  const getGemCutLabel = (gem) => {
    if (gem?.cutLabel && gem.cutLabel.trim()) {
      return gem.cutLabel.trim().toUpperCase();
    }
    if (gem?.shape || gem?.corte || gem?.dimensions || gem?.medidas) {
      const shape = (gem.shape || gem.corte || product?.gemShape || product?.defaultGemShape || "REDONDO").toUpperCase();
      const dims = gem.dimensions || gem.medidas || product?.gemDimensions || "6.0mm";
      return `CORTE ${shape} | ${dims}`;
    }
    if (gem?.subtitle) {
      const sub = gem.subtitle.toLowerCase();
      const knownShapes = ["oval", "esmeralda", "pera", "marquesa", "princesa", "cojin", "cojín", "corazon", "corazón", "radiante", "asscher", "baguette", "trillante", "redondo"];
      const matched = knownShapes.find((s) => sub.includes(s));
      if (matched) {
        const normMatched = matched.replace("í", "i").replace("ó", "o");
        const dims = product?.gemDimensions || "6.0mm";
        return `CORTE ${normMatched.toUpperCase()} | ${dims}`;
      }
    }
    return gemCutLabel;
  };

  const getGemShape = (gem) => {
    if (gem?.shape) return gem.shape;
    if (gem?.corte) return gem.corte;
    if (gem?.subtitle) {
      const sub = gem.subtitle.toLowerCase();
      const knownShapes = ["oval", "esmeralda", "pera", "marquesa", "princesa", "cojin", "cojín", "corazon", "corazón", "radiante", "asscher", "baguette", "trillante", "redondo"];
      const matched = knownShapes.find((s) => sub.includes(s));
      if (matched) return matched.replace("í", "i").replace("ó", "o");
    }
    return product?.gemShape || product?.defaultGemShape || "redondo";
  };

  const productName = product?.name || "Anillo de Compromiso";
  const metalName = selectedMetal?.name || product?.availableMetals?.[0]?.name || "Plata 950";
  const gemName = selectedGemType?.name || "Zirconita";

  const isQuoteOnly = Boolean(
    selectedGemType?.isQuoteOnly ||
    selectedGemType?.id === "diamante-natural" && selectedGemType?.mode === "quote" ||
    product?.gemTypeModes?.[selectedGemType?.id] === "quote"
  );

  const getWhatsAppQuoteUrl = (sedeId = selectedOrderSede) => {
    const isMiraflores = sedeId === "miraflores";
    const phone = isMiraflores ? "51984281116" : "51927943262";
    const sedeName = isMiraflores ? "Sede Miraflores (Av. Larco 345)" : "Sede Lima Centro (Jr. de la Unión 446)";

    const sizeStr = selectedSizeDama === "asesor" ? "Solicito Asesoramiento de Medida" : `${selectedSizeDama} Nacional`;
    const cofreStr = selectedPresentationObj?.name?.replace(/ \(Recomendado\)/i, "")?.replace(/ \(Incluido de Cortesía\)/i, "") || "Classic";
    const engravingStr = hasEngraving ? (engravingText ? `Si ("${engravingText}")` : "Si") : "No";

    const text = `¡Hola Platino Perú (${sedeName})! Deseo solicitar una cotización personalizada para este anillo de compromiso con Diamante Natural Certificado GIA:%0A%0A` +
      `💎 *Producto:* ${productName}%0A` +
      `💍 *Metal:* ${metalName}%0A` +
      `✨ *Gema Solicitada:* ${gemName} (Certificación GIA Internacional)%0A` +
      `📏 *Talla:* ${sizeStr}%0A` +
      `🎁 *Estuche:* ${cofreStr}%0A` +
      `✍️ *Grabado interno:* ${engravingStr}%0A` +
      `💰 *Base Metal/Estuche:* ${formatPrice(currentMetalPrice + sizePriceAdjustment + cofrePrice)}%0A` +
      `📍 *Sede de Coordinación:* ${sedeName}%0A%0A` +
      `¿Podrían facilitarme la cotización exacta del Diamante Natural según peso en quilates (ct), pureza y disponibilidad? Muchas gracias.`;

    return `https://wa.me/${phone}?text=${text}`;
  };

  const getWhatsAppOrderUrl = (sedeId = selectedOrderSede) => {
    const isMiraflores = sedeId === "miraflores";
    const phone = isMiraflores ? "51984281116" : "51927943262";
    const sedeName = isMiraflores ? "Sede Miraflores (Av. Larco 345)" : "Sede Lima Centro (Jr. de la Unión 446)";

    const sizeStr = selectedSizeDama === "asesor" ? "Solicita Asesoramiento de Medida" : `${selectedSizeDama} Nacional`;
    const cofreStr = selectedPresentationObj?.name?.replace(/ \(Recomendado\)/i, "")?.replace(/ \(Incluido de Cortesía\)/i, "") || "Classic";
    const engravingStr = hasEngraving ? (engravingText ? `Si (${engravingText})` : "Si") : "No";

    const text = `¡Hola Platino Perú (${sedeName})! Deseo realizar el pedido de este anillo de compromiso personalizado:%0A%0A` +
      `💍 *Producto:* ${productName}%0A` +
      `✨ *Metal:* ${metalName}%0A` +
      (hasGemTypes ? `💎 *Pedrería:* ${gemName}%0A` : "") +
      `📏 *Talla:* ${sizeStr}%0A` +
      `🎁 *Estuche:* ${cofreStr}%0A` +
      `✍️ *Grabado interno:* ${engravingStr}%0A` +
      `💰 *Total:* ${formatPrice(totalPrice)}%0A` +
      `📍 *Sede de Coordinación:* ${sedeName}%0A%0A` +
      `¿Podrían confirmarme la disponibilidad y cómo procedemos?`;

    return `https://wa.me/${phone}?text=${text}`;
  };

  const getSizeAdviceWhatsAppUrl = (sedeId = "lima-centro") => {
    const isMiraflores = sedeId === "miraflores";
    const phone = isMiraflores ? "51984281116" : "51927943262";
    const sedeName = isMiraflores ? "Sede Miraflores" : "Sede Lima Centro";
    const text = `¡Hola Platino Perú (${sedeName})! Deseo recibir asesoramiento sobre la medida y talla exacta para el anillo *${productName}* en ${metalName}.`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  };

  const cofrePrice = Number(selectedPresentationObj?.price || 0);
  const ringPrice = totalPrice > cofrePrice ? (totalPrice - cofrePrice) : (currentMetalPrice + sizePriceAdjustment + (hasGemTypes ? (selectedGemType?.priceDelta || 0) : 0));

  const handleModifyFromModal = () => {
    setModalOpen(false);
    setCurrentStep(hasGemTypes ? 3 : 2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleAddToCartOnly = () => {
    onAddToCart({ skipConfirmation: true });
    setModalOpen(false);
  };

  const handleFinalizePurchase = () => {
    onAddToCart({ skipConfirmation: true, openCartDrawer: false });
    setModalOpen(false);
    navigate("/checkout");
  };

  return (
    <div className="compromiso-configurator-wrapper">
      {/* ========================================================
          PASO 1 DE 3: SELECCIÓN DE METAL, TALLA DAMA Y GRABADO
          ======================================================== */}
      {currentStep === 1 && (
        <div className="step-pane step-pane-1">
          <div className="step-progress-inline">
            <span className="step-progress-tag">{hasGemTypes ? "PASO 1 DE 3" : "PASO 1 DE 2"}</span>
            <div className="step-progress-line"></div>
          </div>

          {/* 1. SELECCIÓN DE METAL */}
          {(() => {
            const metalsList = (Array.isArray(product?.availableMetals) && product.availableMetals.length > 0)
              ? product.availableMetals
              : [
                  { id: "plata-950", name: "Plata 950", color: "#e4e7e7", border: "#cfd3d3" },
                  { id: "oro-18k-amarillo", name: "Oro Amarillo 18k", color: "#ecc435", border: "#d4aa18" },
                  { id: "oro-18k-rosa", name: "Oro Rosado 18k", color: "#e29438", border: "#c47a24" },
                  { id: "oro-18k-blanco", name: "Oro Blanco 18k", color: "#eb96c9", border: "#d475ad" },
                ];
            return (
              <div className="config-block-clean">
                <div className="config-block-header-inline">
                  <span className="config-block-title-bold">SELECCIÓN DE METAL</span>
                </div>

                <div className="metal-swatches-row">
                  {metalsList.map((metal) => {
                    const isSel = selectedMetal?.id === metal.id;
                    return (
                      <button
                        key={metal.id}
                        type="button"
                        className={`metal-swatch-circle ${isSel ? "selected" : ""}`}
                        style={{
                          background: metal.color,
                          borderColor: metal.border,
                        }}
                        onClick={() => handleSelectMetal(metal)}
                        title={metal.name}
                        aria-label={`Seleccionar material ${metal.name}`}
                      />
                    );
                  })}
                </div>
                <span className="config-block-value-text" style={{ display: "block", marginTop: "8px" }}>
                  {metalName}
                </span>
              </div>
            );
          })()}

          {/* 2. TALLA DAMA (05 AL 27) */}
          <div className="config-block-clean">
            <div
              className="knows-size-question-container"
              style={{
                background: "#f8faf9",
                border: "1px solid #e2ece7",
                borderRadius: "14px",
                padding: "12px 16px",
                marginBottom: "14px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "10px",
              }}
            >
              <span style={{ fontSize: "13px", fontWeight: "700", color: "#0f2a24" }}>
                ¿Conoces la talla de tu pareja?
              </span>
              <div style={{ display: "inline-flex", alignItems: "center", gap: "18px" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px", fontWeight: "600", color: "#1e293b", cursor: "pointer" }}>
                  <input
                    type="radio"
                    name="compromisoKnowsSize"
                    checked={knowsSize === true}
                    onChange={() => {
                      setKnowsSize(true);
                    }}
                    style={{ accentColor: "#113B3A", width: "17px", height: "17px", cursor: "pointer" }}
                  />
                  <span>Sí</span>
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px", fontWeight: "600", color: "#1e293b", cursor: "pointer" }}>
                  <input
                    type="radio"
                    name="compromisoKnowsSize"
                    checked={knowsSize === false}
                    onChange={() => {
                      setKnowsSize(false);
                      setSelectedSizeDama("asesor");
                      setSizeValidationError(false);
                    }}
                    style={{ accentColor: "#113B3A", width: "17px", height: "17px", cursor: "pointer" }}
                  />
                  <span>No</span>
                </label>
              </div>
            </div>

            {knowsSize ? (
              <>
                <div className="config-block-header-inline">
                  <span className="config-block-title-bold">
                    TALLA DAMA (05 AL 27) <span style={{ color: "#dc2626" }}>*</span>
                  </span>
                </div>

                <select
                  value={selectedSizeDama}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedSizeDama(val);
                    if (val && val !== "asesor") {
                      setSizeValidationError(false);
                    }
                  }}
                  className="select-talla-dropdown-clean"
                  style={
                    sizeValidationError && isSizeMissingWhenKnown
                      ? {
                          borderColor: "#dc2626",
                          background: "#fef2f2",
                          boxShadow: "0 0 0 3px rgba(220, 38, 38, 0.12)",
                        }
                      : undefined
                  }
                >
                  <option value="asesor">— Selecciona la talla de tu pareja (Obligatorio) —</option>
                  {DAMA_SIZES.map((sz) => {
                    const availability = getSizeAvailability(productStock, "dama", sz.number);
                    return (
                      <option key={sz.number} value={sz.number}>
                        {sz.label}{isAdmin ? ` · ${availability.total > 0 ? `${availability.total} ${availability.total === 1 ? "unidad" : "unidades"}` : "Sin stock"}` : ""}
                      </option>
                    );
                  })}
                </select>

                {sizeValidationError && isSizeMissingWhenKnown && (
                  <div
                    style={{
                      marginTop: "8px",
                      padding: "10px 12px",
                      borderRadius: "10px",
                      background: "#fef2f2",
                      border: "1px solid #fecaca",
                      color: "#b91c1c",
                      fontSize: "12.5px",
                      fontWeight: "600",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <i className="bi bi-exclamation-triangle-fill" style={{ fontSize: "14px", flexShrink: 0 }}></i>
                    <span>
                      Debes escoger una talla obligatoriamente para continuar con los siguientes pasos (o selecciona <strong>"No"</strong> si necesitas asesoría de medida).
                    </span>
                  </div>
                )}

                <p className="size-price-note" style={{ marginTop: "8px" }}>
                  *Precio válido de la web: Tallas Americanas (4 al 8) o Tallas Nacionales (8 al 17). Otras medidas consulta para la cotización
                </p>
              </>
            ) : (
              <div
                className="size-advice-whatsapp-box-clean"
                style={{
                  background: "#f0fdf4",
                  border: "1.5px solid #bbf7d0",
                  borderRadius: "14px",
                  padding: "14px 16px",
                  marginTop: "6px",
                  marginBottom: "12px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#166534", fontSize: "13px", fontWeight: "700", marginBottom: "10px" }}>
                  <i className="bi bi-question-circle-fill"></i>
                  <span>¿No estás seguro de tu talla? Recibe asesoría por WhatsApp</span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <a
                    href={getSizeAdviceWhatsAppUrl("lima-centro")}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-size-whatsapp"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px",
                      background: "#22c55e",
                      color: "#ffffff",
                      padding: "10px 14px",
                      borderRadius: "20px",
                      fontSize: "12.5px",
                      fontWeight: "700",
                      textDecoration: "none",
                      boxShadow: "0 2px 6px rgba(34, 197, 94, 0.25)",
                    }}
                    title="Asesoría vía WhatsApp con Sede Lima Centro (Jr. de la Unión)"
                  >
                    <i className="bi bi-whatsapp"></i>
                    <span>Lima Centro</span>
                  </a>
                  <a
                    href={getSizeAdviceWhatsAppUrl("miraflores")}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-size-whatsapp"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px",
                      background: "#15803d",
                      color: "#ffffff",
                      padding: "10px 14px",
                      borderRadius: "20px",
                      fontSize: "12.5px",
                      fontWeight: "700",
                      textDecoration: "none",
                      boxShadow: "0 2px 6px rgba(21, 128, 61, 0.25)",
                    }}
                    title="Asesoría vía WhatsApp con Sede Miraflores (Av. Larco)"
                  >
                    <i className="bi bi-whatsapp"></i>
                    <span>Miraflores</span>
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* 3. GRABADO PERSONALIZADO */}
          <div className="engraving-custom-card">
            <div className="engraving-custom-row">
              <span className="engraving-custom-label">
                <i className="bi bi-pencil-square" style={{ color: "#c5a059", fontSize: "16px" }}></i>
                <span>¿Deseas agregar grabado personalizado a tu joya?</span>
              </span>
              <div className="engraving-switch-pill">
                <button
                  type="button"
                  className={`switch-option ${hasEngraving ? "active" : ""}`}
                  onClick={() => setHasEngraving(true)}
                >
                  SÍ
                </button>
                <button
                  type="button"
                  className={`switch-option ${!hasEngraving ? "active" : ""}`}
                  onClick={() => setHasEngraving(false)}
                >
                  NO
                </button>
              </div>
            </div>

            {hasEngraving && (
              <div className="engraving-input-box">
                <input
                  type="text"
                  placeholder="Texto para el grabado (Ej: A & M 24.10.25)"
                  value={engravingText}
                  onChange={(e) => setEngravingText(e.target.value)}
                  maxLength={30}
                  className="engraving-text-input"
                />
                <div className="engraving-hint">
                  <i className="bi bi-info-circle"></i>
                  <span>El texto y la tipografía final se confirmarán directamente con tu asesor por WhatsApp.</span>
                </div>
              </div>
            )}
          </div>

          {/* BOTONES NAVEGACIÓN PASO 1 */}
          <div className="wizard-step-dual-actions-clean">
            <button
              type="button"
              className="btn-wizard-back-outline"
              onClick={handleGoBack}
              title="Volver atrás"
            >
              <i className="bi bi-chevron-left"></i>
              <span>Volver Atrás</span>
            </button>

            <button
              type="button"
              className="btn-wizard-forward-solid"
              onClick={() => {
                if (isSizeMissingWhenKnown) {
                  setSizeValidationError(true);
                  return;
                }
                setSizeValidationError(false);
                setCurrentStep(hasGemTypes ? 2 : 3);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <span>{hasGemTypes ? "CONTINUAR A PASO 2: SELECCIÓN DE GEMA" : "CONTINUAR A COMPLEMENTOS Y ESTUCHE"}</span>
              <i className="bi bi-arrow-right"></i>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================
          PASO 2 DE 3: SELECCIÓN DE GEMA (SILUETA Y TIPO DE GEMA)
          ======================================================== */}
      {currentStep === 2 && hasGemTypes && (
        <div className="step-pane step-pane-2">
          <div className="step-progress-inline">
            <span className="step-progress-tag">PASO 2 DE 3</span>
            <div className="step-progress-line"></div>
          </div>

          <div className="config-block-header-inline">
            <span className="config-block-title-bold">SELECCIÓN DE GEMA</span>
            <span className="config-block-value-text">{gemName}</span>
          </div>

          <div className="gem-types-grid">
            {gemTypes.map((gem) => {
              const isSel = selectedGemType?.id === gem.id;
              return (
                <div
                  key={gem.id}
                  className={`gem-type-card ${isSel ? "selected" : ""}`}
                  onClick={() => setSelectedGemType(gem)}
                >
                  <div className="gem-type-icon">
                    <DiamondCutIcon shape={getGemShape(gem)} size={30} />
                  </div>
                  <div className="gem-type-cut-strip">
                    {getGemCutLabel(gem)}
                  </div>
                  <h4 className="gem-type-name">{gem.name}</h4>
                  {gem.subtitle && <span className="gem-type-subtitle">{gem.subtitle}</span>}
                  {gem.certificateBadge && (
                    <span className="gem-type-cert-badge">{gem.certificateBadge}</span>
                  )}
                  {gem.isQuoteOnly && (
                    <span
                      style={{
                        fontSize: "10.5px",
                        fontWeight: "600",
                        color: "#0f766e",
                        marginTop: "5px",
                        letterSpacing: "0.02em",
                      }}
                    >
                      Precio por cotización
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* BOTONES NAVEGACIÓN PASO 2 */}
          <div className="wizard-step-dual-actions-clean">
            <button
              type="button"
              className="btn-wizard-back-outline"
              onClick={() => {
                setCurrentStep(1);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <i className="bi bi-chevron-left"></i>
              <span>Volver Atrás</span>
            </button>

            <button
              type="button"
              className="btn-wizard-forward-solid"
              onClick={() => {
                setCurrentStep(3);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <span>CONTINUAR A PASO 3: COMPLEMENTOS Y ESTUCHE</span>
              <i className="bi bi-arrow-right"></i>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================
          PASO 3 DE 3: CORTESÍA PLATINO PERÚ Y PRESENTACIÓN
          ======================================================== */}
      {currentStep === 3 && (
        <div className="step-pane step-pane-3">
          <div className="step-progress-inline">
            <span className="step-progress-tag">{hasGemTypes ? "PASO 3 DE 3" : "PASO 2 DE 2"}</span>
            <div className="step-progress-line"></div>
          </div>

          {/* CORTESÍA PLATINO PERÚ */}
          <div className="cortesia-platino-section">
            <h4 className="cortesia-platino-title">CORTESÍA PLATINO PERÚ</h4>
            <ul className="cortesia-platino-list">
              <li><span className="bullet-gold">●</span> Mantenimiento profesional</li>
              <li><span className="bullet-gold">●</span> Certificado de Garantía</li>
              <li><span className="bullet-gold">●</span> Asesoría de toma de talla</li>
              <li><span className="bullet-gold">●</span> Paño de cuidado premium</li>
              <li><span className="bullet-gold">●</span> Presentación de regalo de la marca</li>
            </ul>
          </div>

          {/* ELIGE TU PRESENTACIÓN Y ESTUCHE */}
          <div className="presentation-select-section">
            <h4 className="presentation-section-title">ELIGE TU PRESENTACIÓN Y ESTUCHE</h4>
            <select
              value={selectedPresentation}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedPresentation(val);
                const found = presentationOptionsList.find((opt) => opt.id === val);
                if (found?.image) {
                  setMainImage(getAssetUrl(found.image));
                }
              }}
              className="select-presentation-dropdown-clean"
            >
              {presentationOptionsList.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.name} {opt.price > 0 ? `(+S/. ${opt.price})` : "(Incluido de Cortesía)"}
                </option>
              ))}
            </select>

            <div className="presentation-preview-card">
              <div className="presentation-preview-thumb-wrap presentation-preview-img-box">
                <img
                  src={getAssetUrl(selectedPresentationObj?.image || "/images/detail-box-green.jpg")}
                  alt={selectedPresentationObj?.name || "Estuche Platino"}
                  className="presentation-preview-thumb presentation-preview-img"
                />
                <span className={`presentation-preview-tag ${(selectedPresentationObj?.price || 0) > 0 ? "extra" : "free"}`}>
                  {(selectedPresentationObj?.price || 0) > 0 ? `+S/. ${selectedPresentationObj.price}` : "Incluido de Cortesía"}
                </span>
              </div>
              <div className="presentation-preview-body presentation-preview-info">
                <div className="presentation-preview-title-row">
                  <i className="bi bi-box-seam" style={{ color: "#c5a059", fontSize: "15px" }}></i>
                  <strong className="presentation-preview-title">{selectedPresentationObj?.name || "Caja Platino"}</strong>
                </div>
                <p className="presentation-preview-desc">
                  {selectedPresentationObj?.description || "Estuche rígido icónico verde esmeralda Platino con interior de gamuza aterciopelada y detalles dorados."}
                </p>
                <button
                  type="button"
                  className="btn-view-preview-main btn-view-box-main"
                  onClick={() => {
                    if (selectedPresentationObj?.image) {
                      setMainImage(getAssetUrl(selectedPresentationObj.image));
                    }
                  }}
                  title="Ver fotografía de la caja en el visor principal"
                >
                  <i className="bi bi-eye"></i>
                  <span>Ver en visor principal</span>
                </button>
              </div>
            </div>
          </div>

          {/* BOTONES NAVEGACIÓN PASO 3 */}
          <div className="wizard-step-trio-actions-clean">
            <button
              type="button"
              className="btn-trio-back btn-wizard-back-outline"
              onClick={() => {
                setCurrentStep(hasGemTypes ? 2 : 1);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <i className="bi bi-arrow-left"></i>
              <span>Volver a Características</span>
            </button>

            <button
              type="button"
              className="btn-trio-summary btn-wizard-summary-pill"
              onClick={() => {
                setModalOpen(true);
              }}
              title="Añadir esta joya a la bolsa y ver resumen de la venta"
            >
              <i className="bi bi-bag-plus"></i>
              <span>AÑADIR AL CARRITO</span>
            </button>

            <button
              type="button"
              className="btn-trio-finalize btn-wizard-finalize-pill"
              onClick={() => setModalOpen(true)}
              title="Revisar el producto antes de finalizar la compra"
            >
              <i className="bi bi-bag-check-fill"></i>
              <span>FINALIZAR COMPRA</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL: RESUMEN DE PERSONALIZACIÓN (EXACTO A FOTO 4)
          ======================================================== */}
      {modalOpen && (
        <div
          className="summary-modal-overlay"
          onClick={() => setModalOpen(false)}
        >
          <div className="summary-modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="summary-modal-close"
              onClick={() => setModalOpen(false)}
              title="Cerrar resumen"
            >
              <i className="bi bi-x-lg"></i>
            </button>

            <span className="summary-modal-tag">RESUMEN DE PERSONALIZACIÓN</span>
            <h3 className="summary-modal-title">
              {productName.toLowerCase().includes("compromiso") || productName.toLowerCase().includes("promesa")
                ? productName
                : `Anillo de compromiso ${metalName.replace(/ Ley \d+/i, "")} | ${productName}`}
            </h3>

            <div className="summary-details-box">
              <div className="summary-detail-row">
                <span className="summary-lbl">Metal:</span>
                <span className="summary-val">{metalName}</span>
              </div>
              <div className="summary-detail-row">
                <span className="summary-lbl">Pedrería:</span>
                <span className="summary-val">
                  {gemName}
                  {isQuoteOnly ? (
                    <span style={{ color: "#0f766e", fontWeight: "700", marginLeft: "6px" }}>(Solo Cotización GIA)</span>
                  ) : selectedGemType?.priceDelta < 0 ? (
                    <span style={{ color: "#d97706", fontWeight: "700", marginLeft: "6px" }}>(-{formatPrice(Math.abs(selectedGemType.priceDelta))})</span>
                  ) : selectedGemType?.priceDelta > 0 ? (
                    <span style={{ color: "#166534", fontWeight: "700", marginLeft: "6px" }}>(+{formatPrice(selectedGemType.priceDelta)})</span>
                  ) : (
                    <span style={{ color: "#64748b", fontWeight: "600", marginLeft: "6px" }}>(Incluida)</span>
                  )}
                </span>
              </div>
              <div className="summary-detail-row">
                <span className="summary-lbl">Talla:</span>
                <span className="summary-val">
                  {selectedSizeDama === "asesor" ? "Asesoramiento de Medida" : `${selectedSizeDama} Nacional`}
                </span>
              </div>
              {sizePriceAdjustment > 0 && (
                <div className="summary-detail-row">
                  <span className="summary-lbl">Adicional por talla:</span>
                  <span className="summary-val">+{formatPrice(sizePriceAdjustment)}</span>
                </div>
              )}
              <div className="summary-detail-row">
                <span className="summary-lbl">Cofre:</span>
                <span className="summary-val">
                  {selectedPresentationObj?.name?.replace(/ \(Recomendado\)/i, "")?.replace(/ \(Incluido de Cortesía\)/i, "") || "Classic"}
                  {cofrePrice > 0 ? (
                    <span style={{ color: "#c5a059", fontWeight: "700", marginLeft: "6px" }}>
                      (+{formatPrice(cofrePrice)})
                    </span>
                  ) : (
                    <span style={{ color: "#166534", fontWeight: "600", marginLeft: "6px", fontSize: "11.5px" }}>
                      (Incluido)
                    </span>
                  )}
                </span>
              </div>
              <div className="summary-detail-row" style={{ marginTop: "4px" }}>
                <span className="summary-lbl">Grabado interno:</span>
                <span className="summary-val" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <span>{hasEngraving ? "Si" : "No"}</span>
                  {hasEngraving && engravingText && (
                    <span className="summary-engraving-pill">{engravingText}</span>
                  )}
                </span>
              </div>

              <div className="summary-divider"></div>

              {/* Desglose de los valores que paga la persona: Anillo y Cofre */}
              <div style={{ display: "flex", flexDirection: "column", gap: "5px", marginBottom: "10px", fontSize: "13px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ color: "#475467" }}>1. Anillo de compromiso ({metalName}):</span>
                  <span style={{ fontWeight: "700", color: "#113B3A" }}>{formatPrice(ringPrice)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ color: "#475467" }}>
                    2. Cofre ({selectedPresentationObj?.name?.replace(/ \(Recomendado\)/i, "")?.replace(/ \(Incluido de Cortesía\)/i, "")}):
                  </span>
                  <span style={{ fontWeight: "700", color: cofrePrice > 0 ? "#c5a059" : "#166534" }}>
                    {cofrePrice > 0 ? `+${formatPrice(cofrePrice)}` : "Incluido (S/. 0)"}
                  </span>
                </div>
              </div>

              <div className="summary-total-row" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px dashed #e5ded2", paddingTop: "8px" }}>
                <span className="summary-total-lbl">{isQuoteOnly ? "Total Base Estimado:" : "Total:"}</span>
                <span className="summary-total-val">
                  {isQuoteOnly
                    ? `${formatPrice(currentMetalPrice + sizePriceAdjustment + cofrePrice)} + Cotización GIA`
                    : formatPrice(totalPrice)}
                </span>
              </div>
            </div>

            <div className="summary-modal-actions" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {isQuoteOnly ? (
                <>
                  <button
                    type="button"
                    onClick={() => setWhatsappSedeModalOpen(true)}
                    className="btn-modal-whatsapp"
                    style={{
                      background: "#0f766e",
                      color: "#ffffff",
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "8px",
                      padding: "13px 20px",
                      borderRadius: "9999px",
                      fontWeight: "800",
                      border: "none",
                      cursor: "pointer",
                      boxShadow: "0 4px 14px rgba(15, 118, 110, 0.3)",
                      fontSize: "13px",
                    }}
                  >
                    <i className="bi bi-whatsapp" style={{ fontSize: "17px" }}></i>
                    <span>SOLICITAR COTIZACIÓN VIA WHATSAPP</span>
                  </button>

                  <div style={{ display: "flex", gap: "10px", width: "100%" }}>
                    <button
                      type="button"
                      onClick={handleModifyFromModal}
                      style={{
                        flex: 1,
                        background: "#ffffff",
                        color: "#475569",
                        border: "1.5px solid #cbd5e1",
                        borderRadius: "9999px",
                        padding: "12px 16px",
                        fontSize: "12.5px",
                        fontWeight: "700",
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "6px",
                        transition: "all 0.2s ease",
                      }}
                      title="Modificar personalización y volver al configurador"
                    >
                      <i className="bi bi-pencil-square"></i>
                      <span>Modificar</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleAddToCartOnly}
                      style={{
                        flex: 1.2,
                        background: "linear-gradient(135deg, #c5a059 0%, #b38e46 100%)", color: "#ffffff", border: "1px solid #d4af37", boxShadow: "0 4px 14px rgba(197, 160, 89, 0.35)",
                        borderRadius: "9999px",
                        padding: "12px 18px",
                        fontSize: "12.5px",
                        fontWeight: "800",
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "6px",
                        boxShadow: "0 3px 12px rgba(15, 42, 36, 0.25)",
                        transition: "all 0.2s ease",
                      }}
                      title="Agregar esta joya al carrito de compras"
                    >
                      <i className="bi bi-bag-plus"></i>
                      <span>Seguir comprando</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ display: "flex", gap: "10px", width: "100%" }}>
                    <button
                      type="button"
                      onClick={handleModifyFromModal}
                      style={{
                        flex: 1,
                        background: "#ffffff",
                        color: "#475569",
                        border: "1.5px solid #cbd5e1",
                        borderRadius: "9999px",
                        padding: "12px 16px",
                        fontSize: "12.5px",
                        fontWeight: "700",
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "6px",
                        transition: "all 0.2s ease",
                      }}
                      title="Modificar personalización y volver al configurador"
                    >
                      <i className="bi bi-pencil-square"></i>
                      <span>Modificar</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleAddToCartOnly}
                      style={{
                        flex: 1.2,
                        background: "linear-gradient(135deg, #c5a059 0%, #b38e46 100%)", border: "1px solid #d4af37", boxShadow: "0 4px 14px rgba(197, 160, 89, 0.35)",
                        color: "#ffffff",
                        border: "none",
                        borderRadius: "9999px",
                        padding: "12px 18px",
                        fontSize: "12.5px",
                        fontWeight: "800",
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "6px",
                        transition: "all 0.2s ease",
                      }}
                      title="Agregar esta joya al carrito de compras"
                    >
                      <i className="bi bi-bag-plus"></i>
                      <span>Seguir comprando</span>
                    </button>
                  </div>

                  <div style={{ display: "flex", gap: "10px", width: "100%" }}>
                    <button
                      type="button"
                      onClick={() => setWhatsappSedeModalOpen(true)}
                      className="btn-modal-whatsapp"
                      style={{ flex: 1, border: "none", cursor: "pointer" }}
                    >
                      <i className="bi bi-whatsapp" style={{ fontSize: "15px" }}></i>
                      <span>PEDIDO WHATSAPP</span>
                    </button>

                    <button
                      type="button"
                      className="btn-modal-finalize"
                      onClick={handleFinalizePurchase}
                      style={{ flex: 1.2 }}
                    >
                      <span>FINALIZAR COMPRA →</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL: SELECCIÓN DE SEDE PARA ATENCIÓN WHATSAPP
          ======================================================== */}
      {whatsappSedeModalOpen && (
        <div
          className="summary-modal-overlay"
          style={{ zIndex: 100000 }}
          onClick={() => setWhatsappSedeModalOpen(false)}
        >
          <div
            className="summary-modal-card"
            style={{ maxWidth: "480px", textAlign: "left", animation: "modalFadeIn 0.25s ease-out" }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="summary-modal-close"
              onClick={() => setWhatsappSedeModalOpen(false)}
              title="Cerrar"
            >
              <i className="bi bi-x-lg"></i>
            </button>

            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
              <div style={{
                width: "38px",
                height: "38px",
                borderRadius: "50%",
                backgroundColor: "#25d366",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "20px",
                flexShrink: 0,
                boxShadow: "0 3px 10px rgba(37,211,102,0.35)"
              }}>
                <i className="bi bi-whatsapp"></i>
              </div>
              <div>
                <span style={{ fontSize: "11px", fontWeight: "700", color: "#c5a059", letterSpacing: "1px", textTransform: "uppercase", display: "block" }}>
                  Atención WhatsApp Oficial
                </span>
                <h3 style={{ margin: 0, fontSize: "17px", fontWeight: "800", color: "#113b3a" }}>
                  ¿Con qué sede deseas comunicarte?
                </h3>
              </div>
            </div>

            <p style={{ fontSize: "12.5px", color: "#64748b", margin: "6px 0 16px 0", lineHeight: "1.4" }}>
              Elige tu boutique de preferencia para coordinar tu pedido y recibir asesoría directa:
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "16px" }}>
              {/* Sede Lima Centro */}
              <a
                href={isQuoteOnly ? getWhatsAppQuoteUrl("lima-centro") : getWhatsAppOrderUrl("lima-centro")}
                target="_blank"
                rel="noreferrer"
                onClick={() => setWhatsappSedeModalOpen(false)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "14px 16px",
                  borderRadius: "14px",
                  border: "1.5px solid #e2e8f0",
                  backgroundColor: "#ffffff",
                  textDecoration: "none",
                  transition: "all 0.2s ease",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.03)"
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = "#16a34a";
                  e.currentTarget.style.backgroundColor = "#f0fdf4";
                  e.currentTarget.style.transform = "translateY(-1px)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = "#e2e8f0";
                  e.currentTarget.style.backgroundColor = "#ffffff";
                  e.currentTarget.style.transform = "none";
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <div style={{
                    width: "42px",
                    height: "42px",
                    borderRadius: "10px",
                    backgroundColor: "#e6f4ea",
                    color: "#166534",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "20px",
                    flexShrink: 0
                  }}>
                    🏛️
                  </div>
                  <div>
                    <div style={{ fontSize: "14px", fontWeight: "800", color: "#113b3a" }}>
                      Sede Lima Centro
                    </div>
                    <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                      Jr. de la Unión 446 (Plaza de Armas)
                    </div>
                    <div style={{ fontSize: "11.5px", fontWeight: "700", color: "#166534", marginTop: "2px" }}>
                      <i className="bi bi-whatsapp"></i> 927 943 262
                    </div>
                  </div>
                </div>

                <span style={{
                  backgroundColor: "#25d366",
                  color: "#ffffff",
                  padding: "8px 14px",
                  borderRadius: "9999px",
                  fontSize: "12px",
                  fontWeight: "700",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  flexShrink: 0
                }}>
                  <span>Contactar</span> <i className="bi bi-arrow-right"></i>
                </span>
              </a>

              {/* Sede Miraflores */}
              <a
                href={isQuoteOnly ? getWhatsAppQuoteUrl("miraflores") : getWhatsAppOrderUrl("miraflores")}
                target="_blank"
                rel="noreferrer"
                onClick={() => setWhatsappSedeModalOpen(false)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "14px 16px",
                  borderRadius: "14px",
                  border: "1.5px solid #e2e8f0",
                  backgroundColor: "#ffffff",
                  textDecoration: "none",
                  transition: "all 0.2s ease",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.03)"
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = "#16a34a";
                  e.currentTarget.style.backgroundColor = "#f0fdf4";
                  e.currentTarget.style.transform = "translateY(-1px)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = "#e2e8f0";
                  e.currentTarget.style.backgroundColor = "#ffffff";
                  e.currentTarget.style.transform = "none";
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <div style={{
                    width: "42px",
                    height: "42px",
                    borderRadius: "10px",
                    backgroundColor: "#e0f2fe",
                    color: "#0369a1",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "20px",
                    flexShrink: 0
                  }}>
                    🌊
                  </div>
                  <div>
                    <div style={{ fontSize: "14px", fontWeight: "800", color: "#113b3a" }}>
                      Sede Miraflores
                    </div>
                    <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                      Av. José Larco 345 (Multicentro)
                    </div>
                    <div style={{ fontSize: "11.5px", fontWeight: "700", color: "#166534", marginTop: "2px" }}>
                      <i className="bi bi-whatsapp"></i> 984 281 116
                    </div>
                  </div>
                </div>

                <span style={{
                  backgroundColor: "#25d366",
                  color: "#ffffff",
                  padding: "8px 14px",
                  borderRadius: "9999px",
                  fontSize: "12px",
                  fontWeight: "700",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  flexShrink: 0
                }}>
                  <span>Contactar</span> <i className="bi bi-arrow-right"></i>
                </span>
              </a>
            </div>

            <button
              type="button"
              onClick={() => setWhatsappSedeModalOpen(false)}
              style={{
                width: "100%",
                padding: "10px",
                background: "#f1f5f9",
                color: "#475569",
                border: "none",
                borderRadius: "9999px",
                fontSize: "12px",
                fontWeight: "700",
                cursor: "pointer",
                transition: "background 0.2s ease"
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "#e2e8f0"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "#f1f5f9"; }}
            >
              Volver al Resumen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
