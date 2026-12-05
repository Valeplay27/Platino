import { useState, useMemo, useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  GEM_SHAPES_DATA,
  GEM_TYPES,
  DIAMOND_COLORS,
  CLARITY_GRADES,
  GEM_COLORS,
  MM_RANGES,
  CARAT_RANGES,
} from "../data/gemstones";
import { DiamondCutIcon } from "../components/GemstoneIcons";
import GemstoneStoneVisual from "../components/GemstoneStoneVisual";
import { useAuth } from "../context/useAuth";
import { getUserFavorites, toggleUserFavorite } from "../services/favoritesService";
import { getStoredGemstones, getGemCertificateUrl, getGemCertificateDisplay, getStoredGemSubcategories } from "../services/gemstonesService";
import { loadRemoteData } from "../services/remoteData";
import "../../styles/gemstones.css";

const normalizeShape = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const formatCutDisplay = (cut) => {
  if (!cut) return "Excelente";
  const s = String(cut);
  if (s.includes("Ideal") || s.startsWith("ID")) return "Ideal";
  if (s.includes("Excellent") || s.includes("Excelente") || s.startsWith("EXC")) return "Excelente";
  if (s.includes("Very Good") || s.startsWith("VG")) return "Muy Bueno";
  if (s.includes("Good") || s.startsWith("G |")) return "Bueno";
  if (s.includes("Fair")) return "Fair";
  if (s.includes("Poor")) return "Poor";
  return s;
};

export default function GemstonesCatalog({ addToCart, cart = [] }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isAdmin, openAuthModal } = useAuth();
  const normalizedUserEmail = String(user?.email || "").trim().toLowerCase();
  const canViewGemPrices = Boolean(
    isAdmin ||
    ["vladimiryt18@gmail.com", "admin.lima@platino.pe", "admin.miraflores@platino.pe"].includes(normalizedUserEmail)
  );

  // Lista dinámica de gemas (sincronizada con el panel de administración)
  const [gemstonesList, setGemstonesList] = useState(() => getStoredGemstones());

  const [gemSubcategories, setGemSubcategories] = useState(() => getStoredGemSubcategories());

  useEffect(() => {
    const handleGemUpdate = () => {
      setGemstonesList(getStoredGemstones());
      setGemSubcategories(getStoredGemSubcategories());
    };
    const handleSubcatUpdate = () => {
      setGemSubcategories(getStoredGemSubcategories());
    };
    window.addEventListener("platino_gemstones_updated", handleGemUpdate);
    window.addEventListener("platino_gem_subcategories_updated", handleSubcatUpdate);
    loadRemoteData("gemstones", null, "platino_gemstones_updated")
      .then(() => {
        setGemstonesList(getStoredGemstones());
        setGemSubcategories(getStoredGemSubcategories());
      })
      .catch(() => {});
    loadRemoteData("gem_subcategories", null, "platino_gem_subcategories_updated")
      .then(() => setGemSubcategories(getStoredGemSubcategories()))
      .catch(() => {});
    return () => {
      window.removeEventListener("platino_gemstones_updated", handleGemUpdate);
      window.removeEventListener("platino_gem_subcategories_updated", handleSubcatUpdate);
    };
  }, []);

  // Estados de filtros
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState("todos");
  const [selectedSubcategory, setSelectedSubcategory] = useState("todas");
  const [selectedShape, setSelectedShape] = useState(() => searchParams.get("forma") || "todas");
  const [selectedDiamondColor, setSelectedDiamondColor] = useState("todos");
  const [selectedGemColor, setSelectedGemColor] = useState("todos");
  const [selectedClarity, setSelectedClarity] = useState("todos");
  const [selectedMmRange, setSelectedMmRange] = useState("todos");
  const [selectedCaratRange, setSelectedCaratRange] = useState("todos");
  const [sortBy, setSortBy] = useState("destacados");
  const [showPhotoBadges, setShowPhotoBadges] = useState(true);
  const toggleShowPhotoBadges = () => setShowPhotoBadges((visible) => !visible);

  // Modal de detalle de gema
  const [detailGem, setDetailGem] = useState(null);
  const [modalQty, setModalQty] = useState(1);
  const [cardQuantities, setCardQuantities] = useState({});
  const [stockNotice, setStockNotice] = useState("");
  const openedGemaIdRef = useRef("");

  // Si se abre el enlace directo ?gemaId=..., abrir automáticamente el detalle de esa gema
  useEffect(() => {
    const gemaIdParam = searchParams.get("gemaId");
    if (!gemaIdParam || openedGemaIdRef.current === gemaIdParam) return;
    const match = gemstonesList.find((g) => String(g.id) === String(gemaIdParam));
    if (match) {
      openedGemaIdRef.current = gemaIdParam;
      setDetailGem(match);
    }
  }, [searchParams, gemstonesList]);

  const getGemQuoteWhatsAppUrl = (gem) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://platinoperu.com";
    const gemLink = `${origin}/catalogo-gemas?gemaId=${encodeURIComponent(gem.id || "")}`;
    const certClean = String(gem.certNumber || "").replace(/\s*\([^\)]*l[aá]ser[^\)]*\)/gi, "").trim();
    const imgSrc = gem.image || "";
    const photoLink =
      imgSrc && !imgSrc.startsWith("data:")
        ? (imgSrc.startsWith("http") ? imgSrc : `${origin}${imgSrc.startsWith("/") ? "" : "/"}${imgSrc}`)
        : "";
    const lines = [
      "Hola GemLab / Platino Perú, me gustaría cotizar esta gema:",
      "",
      `*Gema:* ${gem.name}`,
      gem.shape ? `*Corte / Forma:* ${gem.shape}` : "",
      gem.carat ? `*Peso:* ${gem.carat} ct` : "",
      (gem.color || gem.clarity) ? `*Color / Pureza:* ${gem.color || "-"} / ${gem.clarity || "-"}` : "",
      gem.measurements ? `*Medidas:* ${gem.measurements}` : "",
      certClean ? `*Certificado:* ${gem.certificate ? `${gem.certificate} ` : ""}${certClean}` : "",
      `*Ver gema:* ${gemLink}`,
      photoLink ? `*Foto:* ${photoLink}` : "",
    ].filter((line, idx) => idx === 1 || Boolean(line));
    return `https://wa.me/51929716623?text=${encodeURIComponent(lines.join("\n"))}`;
  };

  const getCardQty = (gemId) => cardQuantities[gemId] || 1;
  const getGemCartKey = (gem) => `gem-${gem.id || gem.certNumber || ""}`;
  const getRemainingStock = (gem) => {
    const stockUnits = Math.max(0, Number(gem.units !== undefined ? gem.units : 1) || 0);
    const cartQty = cart.reduce((total, item) => {
      const itemKey = item.cartItemId || item.id;
      return item.isGemstone && itemKey === getGemCartKey(gem)
        ? total + (Number(item.quantity) || 0)
        : total;
    }, 0);
    return Math.max(0, stockUnits - cartQty);
  };

  const handleCardQtyChange = (gem, nextVal) => {
    const parsed = parseInt(nextVal, 10);
    if (isNaN(parsed) || parsed < 1) {
      setCardQuantities((prev) => ({ ...prev, [gem.id]: 1 }));
      return;
    }
    const maxQty = getRemainingStock(gem);
    setCardQuantities((prev) => ({ ...prev, [gem.id]: Math.min(maxQty || 1, parsed) }));
  };

  useEffect(() => {
    if (detailGem) {
      setModalQty(1);
    }
  }, [detailGem]);

  const getGemImage = (gem) => {
    if (gem.image) return gem.image;
    const shapeMatch = GEM_SHAPES_DATA.find((s) => s.id === normalizeShape(gem.shape));
    if (shapeMatch && shapeMatch.image) return shapeMatch.image;
    return "/images/gem-shapes/redondo.webp";
  };

  const handleAddToCart = (gem, qty = 1) => {
    if (!addToCart) return false;
    const parsedQty = Math.max(1, parseInt(qty, 10) || 1);
    const maxQty = getRemainingStock(gem);
    if (maxQty < 1 || parsedQty > maxQty) {
      setStockNotice(
        maxQty < 1
          ? `Ya no quedan unidades disponibles de ${gem.name}.`
          : `Solo puedes agregar ${maxQty} ${maxQty === 1 ? "unidad" : "unidades"} de ${gem.name} según el stock disponible.`
      );
      return false;
    }

    const unitPrice = Number(gem.price) || 0;
    const isWholesale = gem.wholesaleMinQty && Number(gem.wholesalePrice) > 0 && parsedQty >= Number(gem.wholesaleMinQty);
    const effectivePrice = isWholesale ? Number(gem.wholesalePrice) : unitPrice;

    const cartItem = {
      id: `gem-${gem.id || gem.certNumber || Date.now()}`,
      cartItemId: `gem-${gem.id || gem.certNumber || Date.now()}`,
      name: gem.name,
      price: effectivePrice,
      basePrice: unitPrice,
      stockUnits: Math.max(0, Number(gem.units !== undefined ? gem.units : 1) || 0),
      wholesaleMinQty: gem.wholesaleMinQty ? Number(gem.wholesaleMinQty) : null,
      wholesalePrice: gem.wholesalePrice ? Number(gem.wholesalePrice) : null,
      image: getGemImage(gem),
      quantity: parsedQty,
      category: "gemas",
      isGemstone: true,
      shape: gem.shape,
      carat: gem.carat,
      color: gem.color,
      clarity: gem.clarity,
      certificate: gem.certificate,
      certNumber: gem.certNumber,
      dimensions: gem.dimensions,
    };
    addToCart(cartItem);
    setStockNotice("");
    return true;
  };

  // Estado reactivo de favoritos del usuario
  const [favoriteIds, setFavoriteIds] = useState(() => {
    if (!user?.email) return new Set();
    const favs = getUserFavorites(user.email);
    return new Set(favs.map((f) => String(f.id)));
  });

  useEffect(() => {
    const updateFavs = () => {
      if (user?.email) {
        const favs = getUserFavorites(user.email);
        setFavoriteIds(new Set(favs.map((f) => String(f.id))));
      } else {
        setFavoriteIds(new Set());
      }
    };
    updateFavs();
    window.addEventListener("platino_favorites_updated", updateFavs);
    return () => window.removeEventListener("platino_favorites_updated", updateFavs);
  }, [user]);

  // Sincronizar selectedShape si la URL cambia externamente
  useEffect(() => {
    const urlShape = searchParams.get("forma") || "todas";
    if (urlShape !== selectedShape) {
      setSelectedShape(urlShape);
    }
  }, [searchParams]);

  const handleToggleFavorite = (e, gem) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      if (openAuthModal) openAuthModal("login");
      return;
    }
    toggleUserFavorite(user.email, {
      id: gem.id,
      name: gem.name,
      price: gem.price,
      image: "/images/secret-garden-white.jpg",
      metal: "Gema Certificada",
      metalId: gem.shape,
      category: "Diamantes & Gemas",
      type: "gema",
      subtitle: `${gem.carat} ct · ${gem.cutQuality} · Cert. ${gem.certNumber}`,
    });
  };

  // Actualizar forma en memoria sin recargar ni alterar el scroll de la página
  const handleShapeSelect = (shapeId) => {
    setSelectedShape(shapeId);
    const nextParams = new URLSearchParams(searchParams);
    if (shapeId === "todas") {
      nextParams.delete("forma");
    } else {
      nextParams.set("forma", shapeId);
    }
    setSearchParams(nextParams, { replace: true, preventScrollReset: true });
  };

  // Lista de filtros actualmente activos para remoción rápida
  const activeFilters = useMemo(() => {
    const list = [];
    if (searchQuery.trim()) {
      list.push({ key: "query", label: `"${searchQuery}"`, clear: () => setSearchQuery("") });
    }
    if (selectedType !== "todos") {
      const t = GEM_TYPES.find((x) => x.id === selectedType);
      list.push({
        key: "type",
        label: t ? t.label : selectedType,
        clear: () => {
          setSelectedType("todos");
          setSelectedSubcategory("todas");
        },
      });
    }
    if (selectedSubcategory !== "todas") {
      list.push({
        key: "subcategory",
        label: `Subcategoría: ${selectedSubcategory}`,
        clear: () => setSelectedSubcategory("todas"),
      });
    }
    if (selectedShape !== "todas") {
      const s = GEM_SHAPES_DATA.find((x) => normalizeShape(x.id) === normalizeShape(selectedShape));
      list.push({ key: "shape", label: `Corte ${s ? s.name : selectedShape}`, clear: () => handleShapeSelect("todas") });
    }
    if (selectedDiamondColor !== "todos") {
      list.push({ key: "dColor", label: `Color ${selectedDiamondColor}`, clear: () => setSelectedDiamondColor("todos") });
    }
    if (selectedGemColor !== "todos") {
      const gc = GEM_COLORS.find((x) => x.id === selectedGemColor);
      list.push({ key: "gColor", label: `Tono ${gc ? gc.label : selectedGemColor}`, clear: () => setSelectedGemColor("todos") });
    }
    if (selectedClarity !== "todos") {
      const c = CLARITY_GRADES.find((x) => (typeof x === "string" ? x : x.id) === selectedClarity);
      list.push({ key: "clarity", label: `Pureza ${c ? (c.label || c.id) : selectedClarity}`, clear: () => setSelectedClarity("todos") });
    }
    if (selectedMmRange !== "todos") {
      const r = MM_RANGES.find((x) => x.id === selectedMmRange);
      list.push({ key: "mm", label: r ? r.label : "Tamaño mm", clear: () => setSelectedMmRange("todos") });
    }
    if (selectedCaratRange !== "todos") {
      const r = CARAT_RANGES.find((x) => x.id === selectedCaratRange);
      list.push({ key: "carat", label: r ? r.label : "Rango Carat", clear: () => setSelectedCaratRange("todos") });
    }
    return list;
  }, [
    searchQuery,
    selectedType,
    selectedSubcategory,
    selectedShape,
    selectedDiamondColor,
    selectedGemColor,
    selectedClarity,
    selectedMmRange,
    selectedCaratRange,
  ]);

  // Gemas estrictamente disponibles para clientes (con stock y unidades > 0)
  // Requerimiento: Si se queda en cero unidades, no mostrar en el catálogo (invisibles para clientes)
  const availableGemstones = useMemo(() => {
    return gemstonesList.filter((gem) => {
      const unitsNum = gem.units !== undefined ? Number(gem.units) : 1;
      const hasUnits = !isNaN(unitsNum) ? unitsNum > 0 : true;
      return gem.inStock !== false && hasUnits;
    });
  }, [gemstonesList]);

  // Contadores por forma para los chips (solo gemas disponibles con unidades > 0)
  const shapeCounts = useMemo(() => {
    const counts = {};
    GEM_SHAPES_DATA.forEach((s) => {
      const sNorm = normalizeShape(s.id);
      counts[s.id] = availableGemstones.filter((g) => {
        const gNorm = normalizeShape(g.shape);
        if (sNorm === "trillante") return gNorm === "trillante" || gNorm === "trilliant";
        return gNorm === sNorm;
      }).length;
    });
    return counts;
  }, [availableGemstones]);

  // Filtrado de gemas disponibles para el cliente
  const filteredGemstones = useMemo(() => {
    return availableGemstones.filter((gem) => {
      // 1. Búsqueda por texto (nombre, cert, corte)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = gem.name?.toLowerCase().includes(q);
        const matchCert = gem.certNumber?.toLowerCase().includes(q);
        const matchShape = gem.shape?.toLowerCase().includes(q);
        if (!matchName && !matchCert && !matchShape) return false;
      }

      // 2. Tipo de Gema
      if (selectedType !== "todos") {
        if (selectedType === "gema-color-natural") {
          const isLab = (gem.name || "").toLowerCase().includes("lab") || (gem.name || "").toLowerCase().includes("cultivad");
          if (gem.type !== "gema-color-natural" && (gem.type !== "gema-color" || isLab)) return false;
        } else if (selectedType === "gema-color-lab") {
          const isLab = (gem.name || "").toLowerCase().includes("lab") || (gem.name || "").toLowerCase().includes("cultivad");
          if (gem.type !== "gema-color-lab" && !(gem.type === "gema-color" && isLab)) return false;
        } else if (selectedType === "gema-color") {
          if (!gem.type?.startsWith("gema-color")) return false;
        } else if (gem.type !== selectedType) {
          return false;
        }
      }

      // 2B. Subcategoría de Gema
      if (selectedSubcategory !== "todas") {
        const subNorm = selectedSubcategory.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const gemSubNorm = (gem.subcategory || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const gemNameNorm = (gem.name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (gemSubNorm !== subNorm && !gemNameNorm.includes(subNorm)) return false;
      }

      // 3. Forma / Corte
      if (selectedShape !== "todas") {
        const gemS = normalizeShape(gem.shape);
        const targetS = normalizeShape(selectedShape);
        const isTrilliantMatch = targetS === "trillante" && (gemS === "trillante" || gemS === "trilliant");
        if (gemS !== targetS && !isTrilliantMatch) {
          if (targetS === "otros") {
            const standardIds = ["redondo", "baguette", "cabujon", "corazon", "cojin", "esmeralda", "trilliant", "escudo", "marquesa", "oval", "pera", "princesa", "trillante", "radiante", "asscher"];
            if (standardIds.includes(gemS)) return false;
          } else {
            return false;
          }
        }
      }

      // 4. Color de Diamante
      if (selectedDiamondColor !== "todos") {
        const c = (gem.color || "").toUpperCase().trim();
        if (selectedDiamondColor === "I - J") {
          if (c !== "I" && c !== "J" && c !== "I - J" && c !== "I-J") return false;
        } else if (selectedDiamondColor === "K - Z") {
          const code = c.charCodeAt(0);
          if (code < 75 || code > 90) return false;
        } else if (selectedDiamondColor === "Fancy") {
          if (c !== "FANCY" && !c.includes("FANCY")) return false;
        } else if (c !== selectedDiamondColor.toUpperCase()) {
          return false;
        }
      }

      // 5. Color de Gema
      if (selectedGemColor !== "todos") {
        const gcNorm = (gem.gemColor || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const targetGcNorm = selectedGemColor.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (gcNorm !== targetGcNorm && !gem.name?.toLowerCase().includes(targetGcNorm)) {
          return false;
        }
      }

      // 6. Pureza
      if (selectedClarity !== "todos") {
        const gemClarity = (gem.clarity || "").toLowerCase().trim();
        if (selectedClarity === "FL - IF") {
          if (!gemClarity.includes("fl") && !gemClarity.includes("if")) return false;
        } else if (selectedClarity === "VVS") {
          if (!gemClarity.includes("vvs")) return false;
        } else if (selectedClarity === "VS") {
          if (!gemClarity.includes("vs") || gemClarity.includes("vvs")) return false;
        } else if (selectedClarity === "SI") {
          if (!gemClarity.includes("si") && !gemClarity.includes("slightly")) return false;
        } else if (!gemClarity.includes(selectedClarity.toLowerCase())) {
          return false;
        }
      }

      // 7. Tamaño en mm
      if (selectedMmRange !== "todos") {
        const r = MM_RANGES.find((x) => x.id === selectedMmRange);
        if (r && gem.mm !== undefined) {
          if (gem.mm < r.min || gem.mm > r.max) return false;
        }
      }

      // 8. Rango de Carat
      if (selectedCaratRange !== "todos") {
        const r = CARAT_RANGES.find((x) => x.id === selectedCaratRange);
        if (r && gem.carat !== undefined) {
          if (gem.carat < r.min || gem.carat > r.max) return false;
        }
      }

      return true;
    }).sort((a, b) => {
      if (canViewGemPrices && sortBy === "precio-menor") return a.price - b.price;
      if (canViewGemPrices && sortBy === "precio-mayor") return b.price - a.price;
      if (sortBy === "carat-mayor") return b.carat - a.carat;
      return 0; // destacados / orden por defecto
    });
  }, [
    searchQuery,
    selectedType,
    selectedSubcategory,
    selectedShape,
    selectedDiamondColor,
    selectedGemColor,
    selectedClarity,
    selectedMmRange,
    selectedCaratRange,
    sortBy,
  ]);

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedType("todos");
    setSelectedSubcategory("todas");
    setSelectedShape("todas");
    setSelectedDiamondColor("todos");
    setSelectedGemColor("todos");
    setSelectedClarity("todos");
    setSelectedMmRange("todos");
    setSelectedCaratRange("todos");
    setSortBy("destacados");
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("forma");
    setSearchParams(nextParams, { replace: true, preventScrollReset: true });
  };

  const currentShapeObj = GEM_SHAPES_DATA.find((s) => normalizeShape(s.id) === normalizeShape(selectedShape));
  const detailGemRemainingQty = detailGem ? getRemainingStock(detailGem) : 0;
  const currentModalQty = Math.min(modalQty, detailGemRemainingQty || 1);

  return (
    <div className="gemstones-page">
      {/* Banner Superior Hero */}
      <div className="gemstones-hero">
        <div className="gemstones-hero-content">
          <span className="gemstones-eyebrow">
            <i className="bi bi-gem"></i> GIA & IGI CERTIFICACIÓN INTERNACIONAL · GEMLAB
          </span>
          <h1 className="gemstones-title">
            GemLab
          </h1>
          <p className="gemstones-desc">
            Catálogo exclusivo de Diamantes y Gemas Certificadas. Cada piedra cuenta con certificación gemológica, trazabilidad ética y respaldo oficial en GemLab.
          </p>

          {/* Aviso de apartado exclusivo de gemas */}
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              marginTop: "14px",
              padding: "8px 18px",
              borderRadius: "999px",
              background: "rgba(198, 172, 127, 0.14)",
              border: "1px solid rgba(198, 172, 127, 0.45)",
              color: "#f4e6c8",
              fontSize: "13px",
              fontWeight: "500",
              letterSpacing: "0.02em",
            }}
          >
            <i className="bi bi-info-circle" style={{ color: "#C6AC7F" }}></i>
            <span>Este apartado es exclusivo para la venta y cotización de gemas sueltas (no incluye joyería).</span>
          </div>
        </div>
      </div>

      <div className="gemstones-container">
        {/* Layout en 2 Columnas: Barra lateral de Filtros + Grid de Gemas */}
        <div className="gemstones-layout">
          {/* ========================================================
              COLUMNA IZQUIERDA: FILTROS ESTILO PLATINO (UX MEJORADO)
              ======================================================== */}
          <aside className="gemstones-filters-sidebar">
            <div className="filters-sidebar-header">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <i className="bi bi-sliders" style={{ color: "var(--platino-green-dark)", fontSize: "18px" }}></i>
                <h3 className="filters-sidebar-title">Filtros de Búsqueda</h3>
              </div>
              <button
                type="button"
                onClick={handleResetFilters}
                className="btn-reset-filters"
                title="Restablecer todos los filtros"
              >
                Limpiar Todo
              </button>
            </div>

            {/* 1. Buscar */}
            <div className="filter-group">
              <label className="filter-label">Buscar Gema o Certificado</label>
              <div className="filter-search-box">
                <i className="bi bi-search"></i>
                <input
                  type="text"
                  placeholder="Ej: GIA, Oval, 1.50 ct..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="filter-input-search"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="btn-clear-search"
                  >
                    <i className="bi bi-x"></i>
                  </button>
                )}
              </div>
            </div>

            {/* 2. Selección de Gemas (Tipo) */}
            <div className="filter-group">
              <label className="filter-label">Selección de Gemas</label>
              <select
                value={selectedType}
                onChange={(e) => {
                  setSelectedType(e.target.value);
                  if (e.target.value === "todos") {
                    setSelectedSubcategory("todas");
                  }
                }}
                className="filter-select-modern"
              >
                {GEM_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>

              {selectedType !== "todos" && (
                <div style={{ marginTop: "10px" }}>
                  <label className="filter-label" style={{ fontSize: "11px", marginBottom: "6px" }}>
                    Subcategoría de Gemas (A–Z)
                  </label>
                  <select
                    value={selectedSubcategory}
                    onChange={(e) => setSelectedSubcategory(e.target.value)}
                    className="filter-select-modern"
                  >
                    <option value="todas">Todas las Subcategorías</option>
                    {gemSubcategories.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* 3. Forma / Corte */}
            <div className="filter-group">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                <label className="filter-label" style={{ margin: 0 }}>
                  Forma / Corte
                </label>
                {selectedShape !== "todas" && (
                  <button
                    type="button"
                    onClick={() => handleShapeSelect("todas")}
                    style={{ background: "none", border: "none", color: "#137748", fontSize: "11.5px", fontWeight: "600", cursor: "pointer" }}
                  >
                    Ver todas
                  </button>
                )}
              </div>

              <div className="shape-chips-grid">
                <button
                  type="button"
                  className={`shape-chip ${selectedShape === "todas" ? "active" : ""}`}
                  onClick={() => handleShapeSelect("todas")}
                >
                  <span className="shape-chip-name">Todas</span>
                  <span className="shape-chip-count">{availableGemstones.length}</span>
                </button>

                {GEM_SHAPES_DATA.map((shape) => {
                  const count = shapeCounts[shape.id] || 0;
                  const isActive = normalizeShape(selectedShape) === normalizeShape(shape.id);
                  return (
                    <button
                      key={shape.id}
                      type="button"
                      className={`shape-chip ${isActive ? "active" : ""}`}
                      onClick={() => handleShapeSelect(shape.id)}
                    >
                      <div className="shape-chip-icon">
                        {shape.image ? (
                          <img src={shape.image} alt={shape.name} className="shape-chip-thumb-img" />
                        ) : (
                          <DiamondCutIcon shape={shape.id} size={20} />
                        )}
                      </div>
                      <span className="shape-chip-name">{shape.name}</span>
                      <span className="shape-chip-count">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Escala de Color */}
            <div className="filter-group">
              <label className="filter-label">Escala de Color</label>
              <div className="color-grades-row">
                <button
                  type="button"
                  className={`color-pill ${selectedDiamondColor === "todos" ? "active" : ""}`}
                  onClick={() => setSelectedDiamondColor("todos")}
                >
                  Todos
                </button>
                {DIAMOND_COLORS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    className={`color-pill ${selectedDiamondColor === col ? "active" : ""}`}
                    onClick={() => setSelectedDiamondColor(col)}
                  >
                    {col}
                  </button>
                ))}
              </div>
            </div>

            {/* 5. Color de Gema (Swatches para Gemas de Color) */}
            <div className="filter-group">
              <label className="filter-label">Tonalidad / Color de Gema</label>
              <div className="gem-color-swatches">
                <button
                  type="button"
                  className={`color-swatch-item all-swatch ${selectedGemColor === "todos" ? "active" : ""}`}
                  onClick={() => setSelectedGemColor("todos")}
                  title="Todos los colores y tonos"
                >
                  <span className="swatch-circle all">❖</span>
                  <span className="swatch-name">Todos los Tonos</span>
                </button>

                {GEM_COLORS.map((gc) => {
                  const displayName = gc.id === "incoloro" ? "Incoloro" : gc.label;
                  return (
                    <button
                      key={gc.id}
                      type="button"
                      className={`color-swatch-item ${selectedGemColor === gc.id ? "active" : ""}`}
                      onClick={() => setSelectedGemColor(gc.id)}
                      title={gc.label}
                    >
                      <span
                        className="swatch-circle"
                        style={{ backgroundColor: gc.hex }}
                      />
                      <span className="swatch-name">{displayName}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 6. Pureza (Clarity) */}
            <div className="filter-group">
              <label className="filter-label">Pureza (Clarity)</label>
              <select
                value={selectedClarity}
                onChange={(e) => setSelectedClarity(e.target.value)}
                className="filter-select-modern"
              >
                <option value="todos">- Seleccionar Pureza (Todas) -</option>
                {CLARITY_GRADES.map((cl) => {
                  const val = typeof cl === "string" ? cl : cl.id;
                  const lbl = typeof cl === "string" ? cl : cl.label;
                  return (
                    <option key={val} value={val}>
                      {lbl}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* 7. Tamaño (mm) */}
            <div className="filter-group">
              <label className="filter-label">Tamaño Exterior (mm)</label>
              <select
                value={selectedMmRange}
                onChange={(e) => setSelectedMmRange(e.target.value)}
                className="filter-select-modern"
              >
                {MM_RANGES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            {/* 8. Peso / Carat (ct) */}
            <div className="filter-group">
              <label className="filter-label">Peso / Carat (ct)</label>
              <select
                value={selectedCaratRange}
                onChange={(e) => setSelectedCaratRange(e.target.value)}
                className="filter-select-modern"
              >
                {CARAT_RANGES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Banner de Asesoría Gemológica (Compacto) */}
            <div className="gem-advisor-card">
              <div className="advisor-header-inline">
                <i className="bi bi-award advisor-icon"></i>
                <h4>¿Dudas eligiendo la gema?</h4>
              </div>
              <p>
                Agenda una sesión personalizada con nuestro gemólogo en sede.
              </p>
              <Link to="/agendar-cita" className="btn-advisor-link">
                Agendar Asesoría en Sede <i className="bi bi-arrow-right"></i>
              </Link>
            </div>
          </aside>

          {/* ========================================================
              COLUMNA DERECHA: RESULTADOS DEL CATÁLOGO DE GEMAS
              ======================================================== */}
          <main className="gemstones-results-col">
            {/* Barra superior de resultados */}
            <div className="results-top-bar">
              <div>
                <h2 className="results-count-title">
                  {filteredGemstones.length}{" "}
                  {filteredGemstones.length === 1 ? "Gema Encontrada" : "Gemas Certificadas Disponibles"}
                  {selectedShape !== "todas" && currentShapeObj && (
                    <span className="selected-shape-tag">
                      Corte {currentShapeObj.name}
                    </span>
                  )}
                </h2>
                <p className="results-subtext">
                  Gemas con certificación física oficial GIA, IGI o GEMLAB.
                </p>
              </div>

              {/* Ordenamiento */}
              <div className="results-sort-box" style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={toggleShowPhotoBadges}
                  style={{
                    padding: "6px 14px",
                    borderRadius: "20px",
                    fontSize: "12px",
                    fontWeight: "700",
                    border: showPhotoBadges ? "1.5px solid #113B3A" : "1.5px solid #cbd5e1",
                    background: showPhotoBadges ? "#113B3A" : "#f8fafc",
                    color: showPhotoBadges ? "#ffffff" : "#475569",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    transition: "all 0.2s ease",
                    boxShadow: "0 1px 2px rgba(0,0,0,0.04)"
                  }}
                  title={showPhotoBadges ? "Insignia 'Foto Real' activada. Haz clic para quitarla de todas las gemas." : "Insignia 'Foto Real' desactivada (oculta). Haz clic para mostrarla."}
                >
                  <i className={showPhotoBadges ? "bi bi-camera-fill" : "bi bi-eye-slash"}></i>
                  <span>Insignia &quot;Foto Real&quot;: <strong style={{ color: showPhotoBadges ? "#ffffff" : "#113B3A" }}>{showPhotoBadges ? "Activada" : "Desactivada"}</strong></span>
                </button>

                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <label style={{ margin: 0 }}>Ordenar por:</label>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="results-sort-select"
                  >
                    <option value="destacados">Recomendadas GemLab</option>
                    {canViewGemPrices && (
                      <>
                        <option value="precio-menor">Precio: Menor a Mayor</option>
                        <option value="precio-mayor">Precio: Mayor a Menor</option>
                      </>
                    )}
                    <option value="carat-mayor">Mayor Quilate (Carat)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Fila de Filtros Activos con eliminación rápida sin recarga */}
            {activeFilters.length > 0 && (
              <div className="active-filters-bar">
                <span className="active-filters-title">Filtros activos:</span>
                <div className="active-filters-chips">
                  {activeFilters.map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      className="active-filter-badge"
                      onClick={f.clear}
                      title={`Quitar ${f.label}`}
                    >
                      <span>{f.label}</span>
                      <i className="bi bi-x"></i>
                    </button>
                  ))}
                  <button
                    type="button"
                    className="btn-clear-all-inline"
                    onClick={handleResetFilters}
                  >
                    Limpiar todos
                  </button>
                </div>
              </div>
            )}

            {/* Grid de Gemas */}
            {stockNotice && (
              <div
                role="status"
                style={{
                  marginBottom: "16px",
                  padding: "11px 14px",
                  border: "1px solid #e8c9a0",
                  borderRadius: "8px",
                  background: "#fff8ed",
                  color: "#704616",
                  fontSize: "13px",
                }}
              >
                <i className="bi bi-info-circle" style={{ marginRight: "8px" }}></i>
                {stockNotice}
              </div>
            )}
            {filteredGemstones.length === 0 ? (
              <div className="no-gems-found">
                <i className="bi bi-gem"></i>
                <h3>No se encontraron gemas con estos criterios</h3>
                <p>
                  {activeFilters.length > 1
                    ? `Tienes ${activeFilters.length} filtros combinados activos. Prueba quitando alguno para ver gemas disponibles sin perder tu selección principal:`
                    : "Intenta ampliar los rangos de quilate, pureza o forma para ver más opciones disponibles en stock."}
                </p>

                {/* Accesos directos para quitar filtros individuales en 1 clic */}
                {activeFilters.length > 0 && (
                  <div className="no-gems-quick-adjust">
                    {activeFilters.map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        className="btn-remove-single-filter"
                        onClick={f.clear}
                      >
                        <i className="bi bi-dash-circle"></i>
                        <span>Quitar {f.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="btn-catalog-cta"
                >
                  <i className="bi bi-arrow-counterclockwise"></i>
                  <span>Ver Todas las Gemas Disponibles</span>
                </button>
              </div>
            ) : (
              <div className="gemstones-grid">
                {filteredGemstones.map((gem) => {
                  const isFav = favoriteIds.has(String(gem.id));
                  return (
                    <div key={gem.id} className="gem-card">
                      {/* Badge de Certificación, Stock y Favoritos */}
                      <div className="gem-card-header">
                        <div className="gem-header-left">
                          <span className="cert-pill">
                            <i className="bi bi-patch-check-fill" style={{ color: "#C6AC7F" }}></i>
                            <span>{gem.certificate}</span>
                          </span>
                          <span className="stock-pill">
                            <span className="stock-pulse-dot"></span>
                            <span>{gem.units && gem.units > 1 ? `${gem.units} en Stock` : "En Stock"}</span>
                          </span>
                        </div>

                        <button
                          type="button"
                          className={`gem-favorite-btn ${isFav ? "active" : ""}`}
                          onClick={(e) => handleToggleFavorite(e, gem)}
                          title={isFav ? "Quitar de favoritos" : "Guardar en mis favoritos"}
                          aria-label="Guardar gema en favoritos"
                        >
                          <i className={isFav ? "bi bi-heart-fill" : "bi bi-heart"}></i>
                        </button>
                      </div>

                      {/* Previsualización visual de la gema con facetas y brillos o foto real */}
                      <div
                        className="gem-card-visual-wrapper"
                        onClick={() => setDetailGem(gem)}
                        title="Haz clic para inspeccionar detalles y certificado"
                      >
                        {gem.image ? (
                          <div className="gem-real-photo-preview">
                            <img
                              src={gem.image}
                              alt={gem.name}
                              className="gem-photo-img"
                              loading="lazy"
                            />
                            {showPhotoBadges && gem.isRealPhoto !== false && (
                              <span className="photo-verified-tag">
                                <i className="bi bi-camera-fill"></i> Foto Real
                              </span>
                            )}
                          </div>
                        ) : (
                          <GemstoneStoneVisual
                            shape={gem.shape}
                            color={gem.gemColor}
                            size={155}
                            carat={`${gem.carat} ct`}
                          />
                        )}
                      </div>

                      {/* Información y 4Cs */}
                      <div className="gem-card-info">
                        <div className="gem-card-shape-badge">
                          <span className="gem-shape-icon-mini">
                            <DiamondCutIcon shape={gem.shape} size={14} />
                          </span>
                          <span>Corte {gem.shape.charAt(0).toUpperCase() + gem.shape.slice(1)}</span>
                          <span className="gem-carat-accent">{gem.carat} ct</span>
                        </div>

                        <h3 className="gem-card-title">{gem.name}</h3>

                        {/* Nueva matriz estructurada de especificaciones (Solución al desborde de Medidas) */}
                        <div className="gem-specs-structured">
                          <div className="specs-row-trio">
                            <div className="spec-cell">
                              <span className="spec-label">Color</span>
                              <span className="spec-value">{gem.color}</span>
                            </div>
                            <div className="spec-cell">
                              <span className="spec-label">Pureza</span>
                              <span className="spec-value">{gem.clarity}</span>
                            </div>
                            <div className="spec-cell">
                              <span className="spec-label">Corte</span>
                              <span className="spec-value">{gem.cutQuality}</span>
                            </div>
                          </div>
                          
                          <div className="specs-row-duo">
                            <div className="spec-cell">
                              <span className="spec-label">Peso / Carat</span>
                              <span className="spec-value"><strong>{gem.carat} ct</strong></span>
                            </div>
                            <div className="spec-cell spec-cell-dimensions">
                              <span className="spec-label">Medidas Reales</span>
                              <span className="spec-value" title={gem.dimensions}>{gem.dimensions}</span>
                            </div>
                          </div>
                        </div>

                        <div className="gem-card-cert-row">
                          <span>
                            <i className="bi bi-shield-check" style={{ color: "#C6AC7F", marginRight: "4px" }}></i>
                            Certificado:{" "}
                            {getGemCertificateUrl(gem) ? (
                              <a
                                href={getGemCertificateUrl(gem)}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  color: "#113B3A",
                                  fontWeight: "700",
                                  textDecoration: "underline",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "3px"
                                }}
                                onClick={(e) => e.stopPropagation()}
                                title="Abrir certificado en otra pestaña (target=_blank)"
                              >
                                <strong>{getGemCertificateDisplay(gem)}</strong>
                                <i className="bi bi-box-arrow-up-right" style={{ fontSize: "10px" }}></i>
                              </a>
                            ) : (
                              <strong>{gem.certNumber}</strong>
                            )}
                          </span>
                          <span>
                            <i className="bi bi-geo-alt" style={{ color: "#71857c", marginRight: "3px" }}></i>
                            {gem.origin}
                          </span>
                        </div>

                        {/* Precio y Botones de Acción */}
                        <div className="gem-card-footer">
                          {canViewGemPrices && (
                            <div className="gem-price-box">
                              <span className="price-label">PRECIO GEMA:</span>
                              <span className="gem-price">{gem.priceFormatted}</span>
                            </div>
                          )}

                          {canViewGemPrices && gem.wholesaleMinQty && gem.wholesalePrice !== undefined && gem.wholesalePrice !== null && Number(gem.wholesalePrice) >= 0 && (
                            <div className="gem-wholesale-price-badge" style={{
                              marginTop: "6px",
                              marginBottom: "8px",
                              padding: "4px 8px",
                              background: "#f0f7f3",
                              border: "1px dashed #b7d6c5",
                              borderRadius: "6px",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              fontSize: "11px",
                              color: "#113B3A",
                            }}>
                              <span style={{ fontWeight: "600", display: "flex", alignItems: "center", gap: "4px" }}>
                                <i className="bi bi-tags-fill" style={{ color: "#c5a059", fontSize: "11px" }}></i>
                                A partir de {gem.wholesaleMinQty} unids:
                              </span>
                              <span style={{ fontWeight: "700", color: "#137748" }}>
                                S/. {Number(gem.wholesalePrice).toLocaleString("es-PE")} c/u
                              </span>
                            </div>
                          )}

                          <div className="gem-actions-row">
                            <button
                              type="button"
                              onClick={() => setDetailGem(gem)}
                              className="btn-inspect-gem"
                              title="Ver ficha técnica completa"
                            >
                              <i className="bi bi-eye-fill" style={{ color: "#C6AC7F" }}></i>
                              <span>Detalles</span>
                            </button>

                            <a
                              href={getGemQuoteWhatsAppUrl(gem)}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-book-gem"
                              title="Cotizar esta gema por WhatsApp"
                            >
                              <i className="bi bi-whatsapp" style={{ color: "#C6AC7F" }}></i>
                              <span>Cotizar</span>
                            </a>
                          </div>

                          {canViewGemPrices && addToCart && (() => {
                            const remainingQty = getRemainingStock(gem);
                            const currentCardQty = Math.min(getCardQty(gem.id), remainingQty || 1);
                            return (
                              <div className="gem-card-cart-row" style={{ marginBottom: "8px" }}>
                                <div className="gem-card-qty-stepper">
                                  <button
                                    type="button"
                                    className="btn-card-qty"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCardQtyChange(gem, currentCardQty - 1);
                                    }}
                                    disabled={currentCardQty <= 1}
                                    title="Restar 1 unidad"
                                  >
                                    <i className="bi bi-dash"></i>
                                  </button>
                                  <input
                                    type="number"
                                    min="1"
                                    max={remainingQty || 1}
                                    value={currentCardQty}
                                    disabled={remainingQty < 1}
                                    onChange={(e) => {
                                      e.stopPropagation();
                                      handleCardQtyChange(gem, e.target.value);
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                    className="gem-card-qty-input"
                                    title="Escribe la cantidad de unidades que deseas comprar"
                                  />
                                  <button
                                    type="button"
                                    className="btn-card-qty"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCardQtyChange(gem, currentCardQty + 1);
                                    }}
                                    disabled={currentCardQty >= remainingQty}
                                    title={remainingQty > 0 ? `Stock disponible: ${remainingQty}` : "No quedan unidades disponibles"}
                                  >
                                    <i className="bi bi-plus"></i>
                                  </button>
                                </div>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleAddToCart(gem, currentCardQty);
                                  }}
                                  className="btn-card-add-gem"
                                  disabled={remainingQty < 1}
                                  title={remainingQty > 0
                                    ? `Añadir ${currentCardQty} ${currentCardQty === 1 ? "unidad" : "unidades"} a tu bolsa de compras`
                                    : "Ya agregaste todas las unidades disponibles"}
                                >
                                  <i className="bi bi-bag-plus-fill"></i>
                                  <span>{remainingQty < 1 ? "Stock completo en bolsa" : currentCardQty > 1 ? `Agregar ${currentCardQty} un.` : "Agregar al Carrito"}</span>
                                </button>
                              </div>
                            );
                          })()}
                          {/* Enlace directo a montaje en sortija */}
                          <Link
                            to={`/categoria/anillos-de-compromiso?gema_referencia=${encodeURIComponent(gem.name)}`}
                            className="gem-mount-link"
                          >
                            <i className="bi bi-magic" style={{ color: "#C6AC7F" }}></i>
                            <span>Montar en Sortija Platino Atelier</span>
                            <i className="bi bi-arrow-right-short"></i>
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Secciones de Valor y Asesoría que equilibran la columna y evitan el vacío */}
            <div className="gemstones-bottom-showcase">
              {/* Banner 1: Platino Atelier - Monta tu gema en un anillo */}
              <div className="atelier-ring-banner">
                <div className="atelier-content">
                  <span className="atelier-eyebrow">
                    <i className="bi bi-gem"></i> SERVICIO PLATINO ATELIER
                  </span>
                  <h3>¿Deseas montar esta gema en una sortija única?</h3>
                  <p>
                    Selecciona tu diamante o gema certificada y nuestros maestros orfebres la engastarán a medida en una montura exclusiva de <strong>Oro 18k</strong> (Blanco, Amarillo o Rosa) o <strong>Platino 950</strong>.
                  </p>
                  <div className="atelier-steps">
                    <div className="atelier-step">
                      <span className="step-num">1</span>
                      <span className="step-text">Elige tu Gema Certificada</span>
                    </div>
                    <div className="atelier-step-arrow">→</div>
                    <div className="atelier-step">
                      <span className="step-num">2</span>
                      <span className="step-text">Selecciona tu Montura</span>
                    </div>
                    <div className="atelier-step-arrow">→</div>
                    <div className="atelier-step">
                      <span className="step-num">3</span>
                      <span className="step-text">Grabado Personalizado & Estuche de Lujo</span>
                    </div>
                  </div>
                </div>
                <div className="atelier-actions">
                  <Link to="/categoria/anillos-de-compromiso" className="btn-atelier-primary">
                    <i className="bi bi-ring"></i> Ver Monturas de Sortijas
                  </Link>
                  <a
                    href="https://wa.me/51927943262?text=Hola%20Platino%20Perú,%20deseo%20asesoría%20para%20montar%20una%20gema%20certificada%20en%20una%20sortija"
                    target="_blank"
                    rel="noreferrer"
                    className="btn-atelier-secondary"
                  >
                    <i className="bi bi-whatsapp"></i> Hablar con un Gemólogo
                  </a>
                </div>
              </div>

              {/* Banner 2: Pilares de Garantía y Confianza Platino */}
              <div className="gem-trust-pillars">
                <div className="trust-pillar-card">
                  <div className="trust-pillar-icon">
                    <i className="bi bi-shield-check"></i>
                  </div>
                  <h4>Inscripción Láser en Filetín</h4>
                  <p>
                    Cada diamante lleva micro-grabado su número de certificado GIA o IGI, verificable en 10x bajo microscopio gemológico.
                  </p>
                </div>
                <div className="trust-pillar-card">
                  <div className="trust-pillar-icon">
                    <i className="bi bi-globe-americas"></i>
                  </div>
                  <h4>Trazabilidad Ética 100%</h4>
                  <p>
                    Cumplimos estrictamente el Proceso Kimberley, garantizando gemas libres de conflicto y de origen responsable.
                  </p>
                </div>
                <div className="trust-pillar-card">
                  <div className="trust-pillar-icon">
                    <i className="bi bi-award"></i>
                  </div>
                  <h4>Garantía Platino Care</h4>
                  <p>
                    Limpieza por ultrasonido, inspección anual de garras y pulido de cortesía incluido en cada joya confeccionada.
                  </p>
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>

      {/* ========================================================
          MODAL: FICHA TÉCNICA Y CERTIFICADO DE LA GEMA
          ======================================================== */}
      {detailGem && (
        <div
          className="gem-modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetailGem(null);
          }}
        >
          <div className="gem-modal-card" role="dialog" aria-modal="true">
            <button
              className="gem-modal-close"
              onClick={() => setDetailGem(null)}
              aria-label="Cerrar modal"
            >
              <i className="bi bi-x-lg"></i>
            </button>

            <div className="gem-modal-body">
              {/* Lado Izquierdo: Visualizador de la Gema */}
              <div className="gem-modal-visual-side">
                <div className="gem-modal-visual-bg">
                  {detailGem.image ? (
                    <div className="gem-modal-real-photo">
                      <img
                        src={detailGem.image}
                        alt={detailGem.name}
                        className="gem-modal-photo-img"
                      />
                      {showPhotoBadges && detailGem.isRealPhoto !== false && (
                        <span className="photo-verified-tag">
                          <i className="bi bi-camera-fill"></i> Fotografía Real
                        </span>
                      )}
                    </div>
                  ) : (
                    <GemstoneStoneVisual
                      shape={detailGem.shape}
                      color={detailGem.gemColor}
                      size={220}
                      carat={`${detailGem.carat} ct`}
                    />
                  )}
                </div>

                {getGemCertificateUrl(detailGem) ? (
                  <a
                    href={getGemCertificateUrl(detailGem)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="gem-cert-badge-box"
                    style={{
                      textDecoration: "none",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "12px"
                    }}
                    title="Abrir certificado oficial en otra pestaña (target=_blank)"
                  >
                    <i className="bi bi-shield-fill-check"></i>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: "700", fontSize: "14px", display: "flex", alignItems: "center", gap: "6px" }}>
                        <span>Certificado Oficial {detailGem.certificate}</span>
                        <i className="bi bi-box-arrow-up-right" style={{ fontSize: "12px" }}></i>
                      </div>
                      <div style={{ fontSize: "12px", color: "rgba(255,255,255,0.9)", marginTop: "2px" }}>
                        Nº <u style={{ fontWeight: "700" }}>{getGemCertificateDisplay(detailGem)}</u>
                      </div>
                    </div>
                  </a>
                ) : (
                  <div className="gem-cert-badge-box">
                    <i className="bi bi-shield-fill-check"></i>
                    <div>
                      <div style={{ fontWeight: "700", fontSize: "14px" }}>
                        Certificado Oficial {detailGem.certificate}
                      </div>
                      <div style={{ fontSize: "12px", color: "rgba(255,255,255,0.85)" }}>
                        Nº {String(detailGem.certNumber || "").replace(/\s*\([^\)]*l[aá]ser[^\)]*\)/gi, "").trim()}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Lado Derecho: Especificaciones Completas */}
              <div className="gem-modal-info-side">
                <span className="gem-modal-badge">
                  {detailGem.type === "gema-color"
                    ? ((detailGem.origin || "").toLowerCase().includes("lab")
                        ? "Gemas de Color Lab Grown"
                        : "Gemas de Color Naturales")
                    : GEM_TYPES.find((t) => t.id === detailGem.type)?.label || "Gema Preciosa Natural"}
                </span>

                <h2 className="gem-modal-title">{detailGem.name}</h2>
                {canViewGemPrices && <div className="gem-modal-price">{detailGem.priceFormatted}</div>}
                {canViewGemPrices && detailGem.wholesaleMinQty && detailGem.wholesalePrice !== undefined && detailGem.wholesalePrice !== null && (
                  <div style={{
                    margin: "-4px 0 16px 0",
                    padding: "6px 12px",
                    background: "#f0f7f3",
                    border: "1px dashed #b7d6c5",
                    borderRadius: "8px",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    fontSize: "12.5px",
                    color: "#113B3A"
                  }}>
                    <i className="bi bi-tags-fill" style={{ color: "#c5a059" }}></i>
                    <span>
                      Precio especial por volumen: A partir de <strong>{detailGem.wholesaleMinQty} unidades</strong> a <strong style={{ color: "#137748" }}>S/. {Number(detailGem.wholesalePrice).toLocaleString("es-PE")} c/u</strong>
                    </span>
                  </div>
                )}

                <div className="gem-specs-table">
                  <div className="spec-row">
                    <span className="spec-lbl">Forma / Corte:</span>
                    <span className="spec-data" style={{ textTransform: "capitalize" }}>
                      {detailGem.shape}
                    </span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-lbl">Peso en Quilates:</span>
                    <span className="spec-data">{detailGem.carat} ct</span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-lbl">Grado de Color:</span>
                    <span className="spec-data">{detailGem.color} ({detailGem.gemColorLabel})</span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-lbl">Grado de Pureza:</span>
                    <span className="spec-data">{detailGem.clarity}</span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-lbl">Calidad de Corte:</span>
                    <span className="spec-data">{detailGem.cutQuality}</span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-lbl">Pulido / Simetría:</span>
                    <span className="spec-data">{detailGem.polish} / {detailGem.symmetry}</span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-lbl">Dimensiones Reales:</span>
                    <span className="spec-data">{detailGem.dimensions}</span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-lbl">Tabla / Profundidad:</span>
                    <span className="spec-data">{detailGem.table} / {detailGem.depth}</span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-lbl">Fluorescencia:</span>
                    <span className="spec-data">{detailGem.fluorescence}</span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-lbl">Origen Ético:</span>
                    <span className="spec-data">{detailGem.origin}</span>
                  </div>
                </div>

                {/* Selector de cantidad y Agregar al Carrito */}
                {canViewGemPrices && addToCart && (
                  <div className="gem-modal-cart-box">
                    {detailGem.wholesaleMinQty && Number(detailGem.wholesalePrice) > 0 && (
                      <div className="gem-modal-wholesale-notice">
                        <i className="bi bi-tags-fill"></i>
                        {currentModalQty >= Number(detailGem.wholesaleMinQty) ? (
                          <span>¡Precio mayorista aplicado! (S/. {Number(detailGem.wholesalePrice).toLocaleString("es-PE")} c/u)</span>
                        ) : (
                          <span>Lleva {detailGem.wholesaleMinQty} o más por solo <strong>S/. {Number(detailGem.wholesalePrice).toLocaleString("es-PE")} c/u</strong></span>
                        )}
                      </div>
                    )}
                    <div className="gem-modal-cart-row">
                      <div className="gem-qty-stepper">
                        <button
                          type="button"
                          className="gem-qty-btn"
                          onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                          disabled={currentModalQty <= 1}
                          title="Restar 1"
                        >
                          <i className="bi bi-dash"></i>
                        </button>
                        <input
                          type="number"
                          min="1"
                          max={detailGemRemainingQty || 1}
                          value={currentModalQty}
                          disabled={detailGemRemainingQty < 1}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            if (isNaN(val) || val < 1) {
                              setModalQty(1);
                            } else {
                              setModalQty(Math.min(detailGemRemainingQty || 1, val));
                            }
                          }}
                          className="gem-qty-input"
                          title="Escribe la cantidad de unidades que deseas comprar"
                        />
                        <button
                          type="button"
                          className="gem-qty-btn"
                          onClick={() => setModalQty((q) => Math.min(detailGemRemainingQty, q + 1))}
                          disabled={currentModalQty >= detailGemRemainingQty}
                          title={`Stock disponible: ${detailGemRemainingQty}`}
                        >
                          <i className="bi bi-plus"></i>
                        </button>
                      </div>

                      <button
                        type="button"
                        className="btn-modal-add-cart"
                        onClick={() => {
                          const added = handleAddToCart(detailGem, currentModalQty);
                          if (!added) return;
                          setDetailGem(null);
                        }}
                        disabled={detailGemRemainingQty < 1}
                      >
                        <i className="bi bi-bag-plus-fill"></i>
                        <span>
                          Agregar a la Bolsa • S/. {(
                            (detailGem.wholesaleMinQty && Number(detailGem.wholesalePrice) > 0 && currentModalQty >= Number(detailGem.wholesaleMinQty)
                              ? Number(detailGem.wholesalePrice)
                              : Number(detailGem.price) || 0) * currentModalQty
                          ).toLocaleString("es-PE")}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Acciones */}
                <div className="gem-modal-actions">
                  <Link
                    to={`/agendar-cita?tipo=gemologo&gema=${encodeURIComponent(detailGem.name)}&cert=${detailGem.certNumber}`}
                    className="btn-modal-book"
                    onClick={() => setDetailGem(null)}
                  >
                    <i className="bi bi-calendar-check"></i> Agendar Cita con Gemólogo
                  </Link>

                  <a
                    href={getGemQuoteWhatsAppUrl(detailGem)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-modal-wa"
                  >
                    <i className="bi bi-whatsapp"></i> Cotizar por WhatsApp
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
