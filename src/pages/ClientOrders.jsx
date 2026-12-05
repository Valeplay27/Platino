import { useState, useEffect, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import {
  getOrdersByClientEmail,
  updateOrderStatus,
  advanceOrderStep,
  stepBackOrderStep,
  getOrderStageInfo,
  CLIENT_ORDER_STAGES,
  getClientStageInfo,
  getClientProgressPercentage,
  hasPendingOrderMutations,
} from "../services/ordersService";
import {
  getPlatinoCareClientByDni, lookupPlatinoCareClientByDni,
} from "../services/platinoCareService";
import { getUserFavorites, removeFromFavorites } from "../services/favoritesService";
import { formatPrice } from "../data/products";
import { isItemGemstone } from "../services/gemstonesService";
import { loadRemoteData } from "../services/remoteData";
import ClientProfileTab from "../components/ClientProfileTab";
import "../../styles/orders.css";

export default function ClientOrders({ addToCart }) {
  const { user, openAuthModal } = useAuth();
  const [searchParams] = useSearchParams();
  const isNewlyCreated = searchParams.get("nuevo") === "1";
  const tabParam = searchParams.get("tab");

  // Modal de Detallado Completo
  const [detailModalOrder, setDetailModalOrder] = useState(null);
  const [toastMessage, setToastMessage] = useState("");

  const getInitialOrders = useCallback(() => {
    if (user && user.email) {
      return getOrdersByClientEmail(user.email);
    }
    return [];
  }, [user]);

  const [orders, setOrders] = useState(getInitialOrders);
  const [activeTab, setActiveTab] = useState(() =>
    tabParam === "perfil"
      ? "perfil"
      : tabParam === "favoritos"
      ? "favoritos"
      : tabParam === "care"
      ? "care"
      : "activos"
  ); // 'activos' | 'historial' | 'favoritos' | 'care' | 'perfil' | 'todos'
  const [searchCode, setSearchCode] = useState("");

  useEffect(() => {
    if (tabParam === "perfil") setActiveTab("perfil");
    else if (tabParam === "favoritos") setActiveTab("favoritos");
    else if (tabParam === "care") setActiveTab("care");
    else if (!tabParam && activeTab === "perfil") setActiveTab("activos");
  }, [tabParam]);

  // Estado de Joyas Favoritas del Cliente
  const [favorites, setFavorites] = useState(() => (user ? getUserFavorites(user.email) : []));

  // Estado de Consulta / Validación Platino Care por DNI (sin DNI precargado)
  const [careSearchDni, setCareSearchDni] = useState("");
  const [searchedClientRecord, setSearchedClientRecord] = useState(null);
  const [hasSearchedCare, setHasSearchedCare] = useState(false);
  const [searchedDniValue, setSearchedDniValue] = useState("");

  useEffect(() => {
    if (user?.email) {
      setFavorites(getUserFavorites(user.email));
    } else {
      setFavorites([]);
    }
    const handleFavUpdate = () => {
      if (user?.email) setFavorites(getUserFavorites(user.email));
    };
    window.addEventListener("platino_favorites_updated", handleFavUpdate);
    return () => window.removeEventListener("platino_favorites_updated", handleFavUpdate);
  }, [user?.email]);

  const handleRemoveFavorite = (productId, productName) => {
    if (!user) return;
    removeFromFavorites(user.email, productId);
    setToastMessage(`✓ «${productName}» se retiró de tus favoritos.`);
    setTimeout(() => setToastMessage(""), 4000);
  };

  const handleAddToCartFavorite = (item) => {
    if (typeof addToCart === "function") {
      addToCart(item);
      setToastMessage(`✓ «${item.name}» se agregó a tu bolsa de compras.`);
      setTimeout(() => setToastMessage(""), 4000);
    }
  };

  useEffect(() => {
    setOrders(getInitialOrders());
    const handleUpdate = () => setOrders(getInitialOrders());
    window.addEventListener("orders_updated", handleUpdate);
    
    let active = true;
    if (user?.email) {
      loadRemoteData("orders", [])
        .then(() => {
          if (!active || hasPendingOrderMutations()) return;
          setOrders(getOrdersByClientEmail(user.email));
        })
        .catch((error) => {
          console.warn("Could not refresh client orders:", error);
        });
    }

    return () => {
      active = false;
      window.removeEventListener("orders_updated", handleUpdate);
    };
  }, [getInitialOrders, user?.email]);

  // Dar el siguiente paso en el proceso (4 fases cliente: Recibido -> En Proceso -> Listo para Entrega -> Entregado)
  const handleAdvanceStep = (orderId) => {
    const currentOrder = orders.find((o) => o.id === orderId);
    if (!currentOrder) return;
    let nextStageId = "diseno_taller";
    if (currentOrder.stage === "cancelado" || currentOrder.stage === "entregado") return;
    if (currentOrder.stage === "pago_pendiente") {
      nextStageId = "recibido";
    } else if (currentOrder.stage === "recibido") {
      nextStageId = "diseno_taller";
    } else if (["diseno_taller", "engaste_pulido", "control_calidad"].includes(currentOrder.stage)) {
      nextStageId = "listo_envio";
    } else if (currentOrder.stage === "listo_envio") {
      nextStageId = "entregado";
    }
    updateOrderStatus(orderId, nextStageId);
    const clientInfo = getClientStageInfo(nextStageId);
    setToastMessage(`✓ ¡Paso avanzado! Ahora el pedido está en: "${clientInfo.label}".`);
    setTimeout(() => setToastMessage(""), 5000);
  };

  // Retroceder un paso en el proceso
  const handleStepBack = (orderId) => {
    const currentOrder = orders.find((o) => o.id === orderId);
    if (!currentOrder) return;
    let prevStageId = "recibido";
    if (currentOrder.stage === "cancelado" || currentOrder.stage === "pago_pendiente") return;
    if (currentOrder.stage === "recibido") {
      prevStageId = "pago_pendiente";
    } else if (currentOrder.stage === "entregado") {
      prevStageId = "listo_envio";
    } else if (currentOrder.stage === "listo_envio") {
      prevStageId = "diseno_taller";
    } else if (["diseno_taller", "engaste_pulido", "control_calidad"].includes(currentOrder.stage)) {
      prevStageId = "recibido";
    }
    updateOrderStatus(orderId, prevStageId);
    const clientInfo = getClientStageInfo(prevStageId);
    setToastMessage(`✓ Se regresó a la fase de: "${clientInfo.label}".`);
    setTimeout(() => setToastMessage(""), 4000);
  };

  // Saltar directamente a una fase haciendo clic en el stepper
  const handleJumpToStep = (orderId, targetStageId) => {
    updateOrderStatus(orderId, targetStageId);
    const clientInfo = getClientStageInfo(targetStageId);
    setToastMessage(`✓ Fase actualizada a: "${clientInfo.label}".`);
    setTimeout(() => setToastMessage(""), 4000);
  };

  // Obtener texto descriptivo del botón de siguiente paso según la etapa actual
  const getNextActionLabel = (stageId) => {
    switch (stageId) {
      case "pago_pendiente":
        return "Confirmar Pago & Pasar a Pedido Confirmado";
      case "recibido":
        return "Avanzar a En Proceso de Fabricación";
      case "diseno_taller":
      case "engaste_pulido":
      case "control_calidad":
        return "Completar Fabricación & Pasar a Listo para Entrega";
      case "listo_envio":
        return "Confirmar Recepción / Marcar Pedido Entregado";
      case "entregado":
        return "Joya Entregada (Garantía Platino Care Activa)";
      default:
        return "Avanzar al Siguiente Paso";
    }
  };

  // Funciones de consulta y validación Platino Care por DNI (vinculado al pago de compra)
  const handleSearchCare = async (e) => {
    e?.preventDefault();
    const cleanDni = careSearchDni.trim();
    if (!cleanDni) return;
    setSearchedDniValue(cleanDni);
    setHasSearchedCare(true);
    const found = await lookupPlatinoCareClientByDni(cleanDni);
    setSearchedClientRecord(found);
  };

  const handleClearCareSearch = () => {
    setCareSearchDni("");
    setSearchedDniValue("");
    setSearchedClientRecord(null);
    setHasSearchedCare(false);
  };

  useEffect(() => {
    const syncCareRecord = () => {
      if (searchedDniValue) {
        setSearchedClientRecord(getPlatinoCareClientByDni(searchedDniValue));
      }
    };
    window.addEventListener("platino_care_clients_updated", syncCareRecord);
    return () => window.removeEventListener("platino_care_clients_updated", syncCareRecord);
  }, [searchedDniValue]);

  // Filtrar pedidos
  const activeOrders = orders.filter((o) => o.stage !== "entregado" && o.stage !== "cancelado");
  const pastOrders = orders.filter((o) => o.stage === "entregado" || o.stage === "cancelado");

  let displayedOrders = orders;
  if (activeTab === "activos") {
    displayedOrders = activeOrders;
  } else if (activeTab === "historial") {
    displayedOrders = pastOrders;
  }

  if (searchCode.trim()) {
    const q = searchCode.trim().toLowerCase();
    displayedOrders = displayedOrders.filter(
      (o) =>
        o.id.toLowerCase().includes(q) ||
        o.clientName?.toLowerCase().includes(q) ||
        o.items.some((i) => i.name.toLowerCase().includes(q))
    );
  }

  // Calcular porcentaje de llenado de la barra según las 4 fases visibles del cliente
  const getProgressPercentage = (stageId) => {
    return getClientProgressPercentage(stageId);
  };

  return (
    <div className="orders-page">
      <div className="orders-container">
        {/* Toast Notificación flotante de avance */}
        {toastMessage && (
          <div
            style={{
              position: "fixed",
              bottom: "30px",
              right: "30px",
              background: "#0f2a24",
              color: "#ffffff",
              padding: "14px 22px",
              borderRadius: "10px",
              boxShadow: "0 10px 30px rgba(0,0,0,0.3)",
              zIndex: 10000,
              display: "flex",
              alignItems: "center",
              gap: "10px",
              fontSize: "14px",
              fontWeight: "600",
              border: "1px solid #c5a059",
              animation: "fadeIn 0.3s ease",
            }}
          >
            <i className="bi bi-patch-check-fill" style={{ color: "#c5a059", fontSize: "18px" }}></i>
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Banner de recién creado desde Checkout */}
        {isNewlyCreated && (
          <div
            style={{
              background: "#dcfce7",
              border: "1px solid #86efac",
              color: "#166534",
              padding: "16px 20px",
              borderRadius: "12px",
              marginBottom: "24px",
              display: "flex",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <i className="bi bi-check-circle-fill" style={{ fontSize: "22px" }}></i>
            <div>
              <strong style={{ display: "block", fontSize: "15px" }}>
                ¡Felicitaciones! Tu orden ha sido ingresada al taller de Platino Perú
              </strong>
              <span style={{ fontSize: "13px" }}>
                Nuestros maestros orfebres han recibido tu solicitud. Puedes revisar el detallado y seguir o simular cada avance a continuación.
              </span>
            </div>
          </div>
        )}

        {/* Encabezado Principal */}
        <section className="orders-hero">
          <div className="orders-hero-eyebrow">
            <i className="bi bi-gem"></i> Portal Exclusivo de Clientes Platino
          </div>
          <h1 className="orders-hero-title">
            {user ? `Hola, ${user.name}` : "Seguimiento de Pedidos y Fabricación"}
          </h1>
          <p className="orders-hero-subtitle">
            Visualiza el detallado completo de tu pedido y supervisa o avanza cada fase del proceso artesanal: desde el modelado CAD 3D y la fundición, hasta el engaste y la certificación gemológica.
          </p>

          <div className="orders-hero-badges">
            <span className="orders-hero-badge">
              <i className="bi bi-shield-check"></i> Garantía Platino Care Activa
            </span>
            <span className="orders-hero-badge">
              <i className="bi bi-clock-history"></i> Actualizaciones en Vivo desde el Taller
            </span>
            {user && (
              <span className="orders-hero-badge">
                <i className="bi bi-person-check"></i> {user.email}
              </span>
            )}
          </div>
        </section>

        {/* Pestañas de Navegación y Búsqueda */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px", marginBottom: "20px" }}>
          <div className="orders-tabs-nav" style={{ marginBottom: 0 }}>
            <button
              className={`orders-tab-item ${activeTab === "perfil" ? "active" : ""}`}
              onClick={() => setActiveTab("perfil")}
            >
              <i className="bi bi-person-lines-fill" style={{ color: "#c5a059" }}></i> Mi Perfil y Direcciones
            </button>

            <button
              className={`orders-tab-item ${activeTab === "activos" ? "active" : ""}`}
              onClick={() => setActiveTab("activos")}
            >
              <i className="bi bi-hammer"></i> En Fabricación
              <span className="orders-tab-count">{activeOrders.length}</span>
            </button>

            <button
              className={`orders-tab-item ${activeTab === "historial" ? "active" : ""}`}
              onClick={() => setActiveTab("historial")}
            >
              <i className="bi bi-check2-circle"></i> Pedidos Anteriores
              <span className="orders-tab-count">{pastOrders.length}</span>
            </button>

            <button
              className={`orders-tab-item ${activeTab === "favoritos" ? "active" : ""}`}
              onClick={() => setActiveTab("favoritos")}
            >
              <i className="bi bi-heart-fill" style={{ color: "#e11d48" }}></i> Mis Favoritos
              <span
                className="orders-tab-count"
                style={{
                  background: activeTab === "favoritos" ? "#0f2a24" : "#fee2e2",
                  color: activeTab === "favoritos" ? "#ffffff" : "#e11d48",
                  fontWeight: "700",
                }}
              >
                {favorites.length}
              </span>
            </button>

            <button
              className={`orders-tab-item ${activeTab === "todos" ? "active" : ""}`}
              onClick={() => setActiveTab("todos")}
            >
              <i className="bi bi-collection"></i> Todos ({orders.length})
            </button>

            <button
              className={`orders-tab-item ${activeTab === "care" ? "active" : ""}`}
              onClick={() => setActiveTab("care")}
            >
              <i className="bi bi-shield-check" style={{ color: "#15803d" }}></i> Garantía Platino Care (DNI)
            </button>
          </div>

          <div style={{ position: "relative", minWidth: "260px" }}>
            <input
              type="text"
              placeholder="Buscar por código (ej. PLT-2026)..."
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
              style={{
                padding: "8px 12px 8px 34px",
                borderRadius: "8px",
                border: "1px solid #dcd7ce",
                fontSize: "13px",
                width: "100%",
                background: "#ffffff",
                boxSizing: "border-box",
              }}
            />
            <i
              className="bi bi-search"
              style={{
                position: "absolute",
                left: "12px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "#8c9791",
                fontSize: "12px",
              }}
            ></i>
          </div>
        </div>

        {/* Sección de Favoritos del Perfil o Listado de Pedidos */}
        {activeTab === "favoritos" ? (
          <div>
            {!user ? (
              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid #e7e3dc",
                  borderRadius: "14px",
                  padding: "50px 24px",
                  textAlign: "center",
                }}
              >
                <i className="bi bi-person-lock" style={{ fontSize: "42px", color: "var(--platino-gold)", marginBottom: "14px", display: "block" }}></i>
                <h3 style={{ fontFamily: "var(--font-serif)", color: "#0f2a24", margin: "0 0 8px" }}>
                  Inicia sesión para ver tus Favoritos
                </h3>
                <p style={{ color: "#68776f", fontSize: "14px", maxWidth: "480px", margin: "0 auto 20px" }}>
                  Para guardar y acceder a tus joyas favoritas desde cualquier dispositivo, inicia sesión o regístrate con tu correo.
                </p>
                <div style={{ display: "flex", gap: "10px", justifyContent: "center" }}>
                  <button
                    type="button"
                    className="btn-order-action"
                    onClick={() => openAuthModal("login")}
                    style={{ background: "#0f2a24", color: "#ffffff", padding: "10px 22px" }}
                  >
                    <i className="bi bi-box-arrow-in-right"></i> Iniciar Sesión
                  </button>
                  <button
                    type="button"
                    className="btn-order-action"
                    onClick={() => openAuthModal("register")}
                    style={{ background: "#c5a059", color: "#1a221f", padding: "10px 22px", fontWeight: "700" }}
                  >
                    <i className="bi bi-person-plus"></i> Crear Cuenta
                  </button>
                </div>
              </div>
            ) : favorites.length === 0 ? (
              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid #e7e3dc",
                  borderRadius: "14px",
                  padding: "60px 24px",
                  textAlign: "center",
                }}
              >
                <i className="bi bi-heart" style={{ fontSize: "42px", color: "#e11d48", marginBottom: "14px", display: "block" }}></i>
                <h3 style={{ fontFamily: "var(--font-serif)", color: "#0f2a24", margin: "0 0 8px" }}>
                  Aún no tienes joyas guardadas como favoritas
                </h3>
                <p style={{ color: "#68776f", fontSize: "14px", maxWidth: "480px", margin: "0 auto 20px" }}>
                  Explora nuestro catálogo y haz clic en el botón de estrella o corazón para guardar tus piezas predilectas en tu perfil.
                </p>
                <Link
                  to="/catalogo"
                  className="btn-order-action"
                  style={{ background: "#0f2a24", color: "#ffffff", padding: "10px 24px" }}
                >
                  <i className="bi bi-gem"></i> Explorar Catálogo de Joyas
                </Link>
              </div>
            ) : (
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px" }}>
                  <span style={{ fontSize: "13.5px", color: "#506057", fontWeight: "600" }}>
                    Tienes {favorites.length} {favorites.length === 1 ? "joya guardada" : "joyas guardadas"} en tu lista de deseos
                  </span>
                  <Link to="/catalogo" style={{ fontSize: "13px", color: "var(--platino-green-dark)", fontWeight: "600", textDecoration: "underline" }}>
                    + Seguir explorando catálogo
                  </Link>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                    gap: "20px",
                  }}
                >
                  {favorites.map((fav) => (
                    <div
                      key={fav.id}
                      style={{
                        background: "#ffffff",
                        border: "1px solid #ebe5da",
                        borderRadius: "14px",
                        overflow: "hidden",
                        display: "flex",
                        flexDirection: "column",
                        boxShadow: "0 4px 15px rgba(0,0,0,0.03)",
                        position: "relative",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleRemoveFavorite(fav.id, fav.name)}
                        title="Quitar de favoritos"
                        style={{
                          position: "absolute",
                          top: "10px",
                          right: "10px",
                          width: "32px",
                          height: "32px",
                          borderRadius: "50%",
                          background: "rgba(255,255,255,0.9)",
                          border: "1px solid #ebe5da",
                          color: "#e11d48",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          zIndex: 2,
                        }}
                      >
                        <i className="bi bi-heart-fill"></i>
                      </button>

                      <Link to={`/producto/${fav.id}`} style={{ display: "block", aspectRatio: "1/1", background: "#fbfaf8", padding: "14px" }}>
                        <img
                          src={fav.image || "/images/secret-garden-white.jpg"}
                          alt={fav.name}
                          style={{ width: "100%", height: "100%", objectFit: "contain" }}
                          onError={(e) => {
                            e.currentTarget.src = "/images/secret-garden-white.jpg";
                          }}
                        />
                      </Link>

                      <div style={{ padding: "16px", display: "flex", flexDirection: "column", flex: 1 }}>
                        <span style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--platino-gold)", letterSpacing: "0.08em" }}>
                          {fav.metal || fav.category || "Joyería Fina"}
                        </span>
                        <h4 style={{ fontFamily: "var(--font-serif)", fontSize: "17px", color: "#0f2a24", margin: "4px 0 6px" }}>
                          <Link to={`/producto/${fav.id}`} style={{ color: "inherit", textDecoration: "none" }}>
                            {fav.name}
                          </Link>
                        </h4>
                        <div style={{ marginTop: "auto", paddingTop: "10px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong style={{ fontSize: "16px", color: "#0f2a24" }}>{formatPrice(fav.price)}</strong>
                        </div>
                        <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
                          <Link
                            to={`/producto/${fav.id}`}
                            className="btn-order-action"
                            style={{ flex: 1, textAlign: "center", background: "#0f2a24", color: "#ffffff", padding: "8px 10px", fontSize: "12px", textDecoration: "none" }}
                          >
                            Ver Joya
                          </Link>
                          {addToCart && (
                            <button
                              type="button"
                              className="btn-order-action"
                              onClick={() => handleAddToCartFavorite(fav)}
                              style={{ background: "#f4f1eb", color: "#0f2a24", borderColor: "#ddd", padding: "8px 12px", fontSize: "12px" }}
                              title="Añadir a la bolsa"
                            >
                              <i className="bi bi-bag-plus"></i>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : activeTab === "perfil" ? (
          <ClientProfileTab />
        ) : activeTab === "care" ? (
          <div className="orders-care-tab-content">
            {/* Header Platino Care */}
            <div style={{
              background: "linear-gradient(135deg, #0f2a24 0%, #174238 100%)",
              borderRadius: "14px",
              padding: "32px 28px",
              color: "#ffffff",
              marginBottom: "24px",
              boxShadow: "0 10px 25px rgba(15, 42, 36, 0.15)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "20px"
            }}>
              <div style={{ maxWidth: "660px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                  <span style={{ background: "rgba(197, 160, 89, 0.2)", color: "#c5a059", border: "1px solid rgba(197, 160, 89, 0.4)", padding: "3px 12px", borderRadius: "12px", fontSize: "11px", fontWeight: "700", letterSpacing: "0.08em" }}>
                    RESPALDO OFICIAL PLATINO PERÚ
                  </span>
                </div>
                <h2 style={{ fontFamily: "var(--font-serif)", fontSize: "24px", margin: "0 0 8px", color: "#ffffff" }}>
                  Consulta y Validación de Cobertura Platino Care
                </h2>
                <p style={{ margin: 0, fontSize: "13.5px", color: "#cfded6", lineHeight: "1.5" }}>
                  Ingresa tu número de DNI para verificar si cuentas con una compra validada y comprobar el estado activo de tu garantía <strong>Platino Care Cortesía</strong> o <strong>Platino Care +</strong>.
                </p>
              </div>

              {/* Buscador de DNI sin valor precargado */}
              <form onSubmit={handleSearchCare} style={{ display: "flex", gap: "8px", background: "rgba(255, 255, 255, 0.1)", padding: "8px", borderRadius: "10px", border: "1px solid rgba(255, 255, 255, 0.2)" }}>
                <input
                  type="text"
                  maxLength={12}
                  placeholder="Ej. 71234567"
                  value={careSearchDni}
                  onChange={(e) => setCareSearchDni(e.target.value)}
                  style={{
                    padding: "10px 14px",
                    borderRadius: "6px",
                    border: "none",
                    outline: "none",
                    fontSize: "13.5px",
                    minWidth: "210px",
                    background: "#ffffff",
                    color: "#0f2a24",
                    fontWeight: "600"
                  }}
                />
                <button
                  type="submit"
                  style={{
                    background: "#c5a059",
                    color: "#0f2a24",
                    border: "none",
                    borderRadius: "6px",
                    padding: "10px 18px",
                    fontWeight: "700",
                    fontSize: "13px",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px"
                  }}
                >
                  <i className="bi bi-search"></i> Consultar
                </button>
              </form>
            </div>

            {/* Estado 1: Aún no se ha realizado una consulta de DNI */}
            {!hasSearchedCare ? (
              <div style={{
                background: "#ffffff",
                border: "1.5px solid #dcd7ce",
                borderRadius: "14px",
                padding: "36px 32px",
                marginBottom: "24px",
                boxShadow: "0 4px 15px rgba(0,0,0,0.03)",
                textAlign: "center"
              }}>
                <div style={{
                  width: "64px",
                  height: "64px",
                  borderRadius: "50%",
                  background: "rgba(197, 160, 89, 0.14)",
                  color: "#0f2a24",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "28px",
                  margin: "0 auto 16px"
                }}>
                  <i className="bi bi-shield-lock"></i>
                </div>
                <h3 style={{ fontFamily: "var(--font-serif)", fontSize: "22px", color: "#0f2a24", margin: "0 0 8px" }}>
                  Verificación Oficial de Afiliación Platino Care
                </h3>
                <p style={{ color: "#5d6d65", fontSize: "14px", maxWidth: "600px", margin: "0 auto 24px", lineHeight: "1.6" }}>
                  Escribe tu número de documento en el buscador superior (<strong>Ej. 71234567</strong>) y presiona <strong>Consultar</strong>. El sistema validará tu compra y confirmará si tu pago ya fue verificado para activar tus beneficios de taller.
                </p>

                <div style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                  gap: "16px",
                  maxWidth: "820px",
                  margin: "0 auto",
                  textAlign: "left"
                }}>
                  <div style={{ background: "#fbf9f6", border: "1px solid #eae5db", borderRadius: "10px", padding: "16px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px", color: "#0f2a24", fontWeight: "700", fontSize: "13.5px" }}>
                      <i className="bi bi-1-circle-fill" style={{ color: "#c5a059" }}></i> Compra Vinculada a tu DNI
                    </div>
                    <p style={{ margin: 0, fontSize: "12.5px", color: "#647069", lineHeight: "1.5" }}>
                      Al adquirir tu joya en Platino Perú, tu DNI queda asociado al plan elegido (Cortesía S/. 0 o Platino Care + S/. 90).
                    </p>
                  </div>
                  <div style={{ background: "#fbf9f6", border: "1px solid #eae5db", borderRadius: "10px", padding: "16px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px", color: "#0f2a24", fontWeight: "700", fontSize: "13.5px" }}>
                      <i className="bi bi-2-circle-fill" style={{ color: "#c5a059" }}></i> Validación de Pago
                    </div>
                    <p style={{ margin: 0, fontSize: "12.5px", color: "#647069", lineHeight: "1.5" }}>
                      Una vez que Administración valida el pago de tu pedido, tu membresía pasa a estado <strong>Activo</strong>.
                    </p>
                  </div>
                  <div style={{ background: "#fbf9f6", border: "1px solid #eae5db", borderRadius: "10px", padding: "16px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px", color: "#0f2a24", fontWeight: "700", fontSize: "13.5px" }}>
                      <i className="bi bi-3-circle-fill" style={{ color: "#c5a059" }}></i> Cronograma y Beneficios
                    </div>
                    <p style={{ margin: 0, fontSize: "12.5px", color: "#647069", lineHeight: "1.5" }}>
                      Consulta aquí tus fechas de entallado gratuito, limpiezas por ultrasonido y mantenimientos programados.
                    </p>
                  </div>
                </div>
              </div>
            ) : searchedClientRecord ? (
              /* Estado 2 y 3: DNI encontrado en el padrón Platino Care */
              <div style={{
                background: "#ffffff",
                border: "1.5px solid #dcd7ce",
                borderRadius: "14px",
                padding: "28px",
                marginBottom: "24px",
                boxShadow: "0 4px 15px rgba(0,0,0,0.04)"
              }}>
                {/* Cabecera del plan */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", borderBottom: "1px solid #eeebe3", paddingBottom: "16px", marginBottom: "20px" }}>
                  <div>
                    <span style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.08em", color: "#7a8781" }}>
                      Verificación de Cobertura por DNI #{searchedClientRecord.dni}
                    </span>
                    <h3 style={{ margin: "4px 0 0", color: "#0f2a24", fontFamily: "var(--font-serif)", fontSize: "22px" }}>
                      {searchedClientRecord.planType === "plus" ? "Platino Care + (Plan Premium)" : "Platino Care Cortesía (Plan Gratuito)"}
                    </h3>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                    {searchedClientRecord.paymentConfirmed && searchedClientRecord.canEnjoyBenefits && searchedClientRecord.status !== "pendiente_pago" && searchedClientRecord.status !== "rechazado" ? (
                      <span style={{ background: "#ecfdf5", color: "#15803d", border: "1.5px solid #86efac", padding: "6px 14px", borderRadius: "20px", fontSize: "12.5px", fontWeight: "700", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        <i className="bi bi-patch-check-fill"></i> Pago Validado — Cliente Platino Care Activo
                      </span>
                    ) : searchedClientRecord.status === "rechazado" ? (
                      <span style={{ background: "#fef2f2", color: "#b91c1c", border: "1.5px solid #fecaca", padding: "6px 14px", borderRadius: "20px", fontSize: "12.5px", fontWeight: "700", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        <i className="bi bi-x-octagon-fill"></i> Validación de Pago Observada
                      </span>
                    ) : (
                      <span style={{ background: "#fffbeb", color: "#b45309", border: "1.5px solid #fde68a", padding: "6px 14px", borderRadius: "20px", fontSize: "12.5px", fontWeight: "700", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        <i className="bi bi-clock-history"></i> Pago en Validación — Pendiente de Activación
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={handleClearCareSearch}
                      style={{
                        background: "#f4f1ea",
                        color: "#33423b",
                        border: "1px solid #dcd7ce",
                        padding: "6px 12px",
                        borderRadius: "8px",
                        fontSize: "12px",
                        fontWeight: "600",
                        cursor: "pointer"
                      }}
                    >
                      Limpiar consulta
                    </button>
                  </div>
                </div>

                {/* Banner de Estado según validación del pago */}
                {(!searchedClientRecord.paymentConfirmed || !searchedClientRecord.canEnjoyBenefits || searchedClientRecord.status === "pendiente_pago") && searchedClientRecord.status !== "rechazado" && (
                  <div style={{ background: "#fefce8", border: "1.5px solid #fde047", borderRadius: "10px", padding: "16px 20px", marginBottom: "22px" }}>
                    <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
                      <i className="bi bi-hourglass-split" style={{ fontSize: "22px", color: "#ca8a04", marginTop: "2px" }}></i>
                      <div>
                        <strong style={{ fontSize: "14px", color: "#854d0e" }}>
                          Validación de Pago en Curso para Activar Platino Care
                        </strong>
                        <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#713f12", lineHeight: "1.5" }}>
                          Tu DNI registra una solicitud vinculada al pedido <strong>#{searchedClientRecord.orderId || "En proceso"}</strong> ({searchedClientRecord.paymentMethod || "Medio de pago"}). En cuanto Administración verifique y confirme el pago correspondiente, tu afiliación a <strong>{searchedClientRecord.planType === "plus" ? "Platino Care +" : "Platino Care"}</strong> quedará activa para disfrutar de todos los beneficios.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {searchedClientRecord.paymentConfirmed && searchedClientRecord.canEnjoyBenefits && searchedClientRecord.status !== "pendiente_pago" && searchedClientRecord.status !== "rechazado" && (
                  <div style={{ background: "#f0fdf4", border: "1.5px solid #86efac", borderRadius: "10px", padding: "16px 20px", marginBottom: "22px" }}>
                    <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
                      <i className="bi bi-shield-fill-check" style={{ fontSize: "22px", color: "#16a34a", marginTop: "2px" }}></i>
                      <div>
                        <strong style={{ fontSize: "14px", color: "#166534" }}>
                          ¡Afiliación Confirmada! Eres Cliente Oficial Platino Care
                        </strong>
                        <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#14532d", lineHeight: "1.5" }}>
                          Compra y pago verificados en el sistema ({searchedClientRecord.approvedBy || "Administración Platino Perú"}). Tu joya <strong>{searchedClientRecord.productName}</strong> cuenta con respaldo oficial y beneficios activos en taller.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Ficha de datos del cliente */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px", background: "#fbf9f6", padding: "18px 20px", borderRadius: "10px", border: "1px solid #eae5db", marginBottom: "22px" }}>
                  <div>
                    <label style={{ fontSize: "11px", textTransform: "uppercase", color: "#7a8781", fontWeight: "700" }}>Titular de la Garantía</label>
                    <div style={{ fontSize: "14px", fontWeight: "700", color: "#0f2a24", marginTop: "2px" }}>{searchedClientRecord.clientName}</div>
                  </div>
                  <div>
                    <label style={{ fontSize: "11px", textTransform: "uppercase", color: "#7a8781", fontWeight: "700" }}>DNI Verificado</label>
                    <div style={{ fontSize: "14px", fontWeight: "700", color: "#0f2a24", marginTop: "2px" }}>{searchedClientRecord.dni}</div>
                  </div>
                  <div>
                    <label style={{ fontSize: "11px", textTransform: "uppercase", color: "#7a8781", fontWeight: "700" }}>Orden de Compra</label>
                    <div style={{ fontSize: "14px", fontWeight: "700", color: "#0f2a24", marginTop: "2px" }}>#{searchedClientRecord.orderId || "PLT-2026"}</div>
                  </div>
                  <div>
                    <label style={{ fontSize: "11px", textTransform: "uppercase", color: "#7a8781", fontWeight: "700" }}>Joya Amparada</label>
                    <div style={{ fontSize: "14px", fontWeight: "700", color: "#0f2a24", marginTop: "2px" }}>
                      {searchedClientRecord.productName} ({searchedClientRecord.productMetal})
                    </div>
                  </div>
                </div>

                {/* Cronograma de Fechas y Beneficios de Taller */}
                <div style={{ marginBottom: "22px" }}>
                  <h4 style={{ margin: "0 0 12px", color: "#0f2a24", fontSize: "14.5px", fontWeight: "700", display: "flex", alignItems: "center", gap: "8px" }}>
                    <i className="bi bi-calendar-check" style={{ color: "#c5a059" }}></i> Registro de Fechas y Atenciones en Taller
                  </h4>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "12px" }}>
                    <div style={{ padding: "12px 14px", borderRadius: "10px", border: "1px solid #e7e3dc", background: "#fcfbf9" }}>
                      <div style={{ fontSize: "11px", fontWeight: "700", color: "#7a8781", textTransform: "uppercase" }}>
                        Fecha de Activación / Registro
                      </div>
                      <div style={{ fontSize: "13.5px", fontWeight: "700", color: "#0f2a24", marginTop: "4px" }}>
                        <i className="bi bi-calendar-event" style={{ color: "#15803d", marginRight: "6px" }}></i>
                        {searchedClientRecord.fechaValidacionGratuidad || searchedClientRecord.fechaRegistro || "Registrado"}
                      </div>
                    </div>

                    {searchedClientRecord.fechaCaducidad && (
                      <div style={{ padding: "12px 14px", borderRadius: "10px", border: "1px solid #e7e3dc", background: "#fcfbf9" }}>
                        <div style={{ fontSize: "11px", fontWeight: "700", color: "#7a8781", textTransform: "uppercase" }}>
                          Fecha de Caducidad
                        </div>
                        <div style={{ fontSize: "13.5px", fontWeight: "700", color: "#b45309", marginTop: "4px" }}>
                          <i className="bi bi-calendar-x" style={{ color: "#b45309", marginRight: "6px" }}></i>
                          {searchedClientRecord.fechaCaducidad}
                        </div>
                      </div>
                    )}

                    <div style={{ padding: "12px 14px", borderRadius: "10px", border: "1px solid #e7e3dc", background: "#fcfbf9" }}>
                      <div style={{ fontSize: "11px", fontWeight: "700", color: "#7a8781", textTransform: "uppercase" }}>
                        1 Entallado Gratuito
                      </div>
                      <div style={{ fontSize: "13.5px", fontWeight: "700", color: searchedClientRecord.entalladoStatus === "realizado" ? "#15803d" : "#b45309", marginTop: "4px" }}>
                        <i className={`bi ${searchedClientRecord.entalladoStatus === "realizado" ? "bi-check2-circle" : "bi-clock"}`} style={{ marginRight: "6px" }}></i>
                        {searchedClientRecord.entalladoStatus === "realizado"
                          ? `Realizado (${searchedClientRecord.fechaEntallado || "En taller"})`
                          : "Disponible (Dentro de 90 días)"}
                      </div>
                      {searchedClientRecord.entalladoStatus !== "realizado" && (
                        <div style={{ fontSize: "11.5px", color: "#647069", marginTop: "3px", fontWeight: "600" }}>
                          Previa evaluación del modelo
                        </div>
                      )}
                      {searchedClientRecord.entalladoDetalle && (
                        <div style={{ fontSize: "11.5px", color: "#647069", marginTop: "2px" }}>
                          {searchedClientRecord.entalladoDetalle}
                        </div>
                      )}
                    </div>

                    <div style={{ padding: "12px 14px", borderRadius: "10px", border: "1px solid #e7e3dc", background: "#fcfbf9" }}>
                      <div style={{ fontSize: "11px", fontWeight: "700", color: "#7a8781", textTransform: "uppercase" }}>
                        Última Limpieza Ultrasónica
                      </div>
                      <div style={{ fontSize: "13.5px", fontWeight: "700", color: "#0f2a24", marginTop: "4px" }}>
                        <i className="bi bi-stars" style={{ color: "#c5a059", marginRight: "6px" }}></i>
                        {searchedClientRecord.fechaLimpieza || "Aún sin programar"}
                      </div>
                    </div>

                    <div style={{ padding: "12px 14px", borderRadius: "10px", border: "1px solid #e7e3dc", background: "#fcfbf9" }}>
                      <div style={{ fontSize: "11px", fontWeight: "700", color: "#7a8781", textTransform: "uppercase" }}>
                        Próximo Mantenimiento
                      </div>
                      <div style={{ fontSize: "13.5px", fontWeight: "700", color: "#0f2a24", marginTop: "4px" }}>
                        <i className="bi bi-calendar2-heart" style={{ color: "#0f2a24", marginRight: "6px" }}></i>
                        {searchedClientRecord.fechaProximoMantenimiento || "Cada 1 año"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Lista de beneficios amparados */}
                <div>
                  <h4 style={{ margin: "0 0 12px", color: "#0f2a24", fontSize: "15px", fontWeight: "700" }}>
                    Beneficios y Coberturas de tu Plan:
                  </h4>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "10px" }}>
                    {searchedClientRecord.planType === "plus" ? (
                      <>
                        <div style={{ display: "flex", gap: "10px", padding: "10px 14px", background: "#fcfbf9", borderRadius: "8px", border: "1px solid #e7e3dc" }}>
                          <i className="bi bi-gem" style={{ color: "#c5a059", fontSize: "16px" }}></i>
                          <span style={{ fontSize: "13px", color: "#32433c" }}>Reposición gratuita de micro-gemas caídas por uso normal (hasta 0.10 ct)</span>
                        </div>
                        <div style={{ display: "flex", gap: "10px", padding: "10px 14px", background: "#fcfbf9", borderRadius: "8px", border: "1px solid #e7e3dc" }}>
                          <i className="bi bi-stars" style={{ color: "#c5a059", fontSize: "16px" }}></i>
                          <span style={{ fontSize: "13px", color: "#32433c" }}>Pulido ultrasónico y abrillantado profesional ilimitado al año</span>
                        </div>
                        <div style={{ display: "flex", gap: "10px", padding: "10px 14px", background: "#fcfbf9", borderRadius: "8px", border: "1px solid #e7e3dc" }}>
                          <i className="bi bi-droplet-half" style={{ color: "#c5a059", fontSize: "16px" }}></i>
                          <span style={{ fontSize: "13px", color: "#32433c" }}>1 Baño de Rodio o re-acabado de oro blanco al año</span>
                        </div>
                        <div style={{ display: "flex", gap: "10px", padding: "10px 14px", background: "#fcfbf9", borderRadius: "8px", border: "1px solid #e7e3dc" }}>
                          <i className="bi bi-lightning-charge" style={{ color: "#c5a059", fontSize: "16px" }}></i>
                          <span style={{ fontSize: "13px", color: "#32433c" }}>Ajuste prioritario de garras y engaste express en 24h</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div style={{ display: "flex", gap: "10px", padding: "10px 14px", background: "#fcfbf9", borderRadius: "8px", border: "1px solid #e7e3dc" }}>
                          <i className="bi bi-shield-check" style={{ color: "#15803d", fontSize: "16px" }}></i>
                          <span style={{ fontSize: "13px", color: "#32433c" }}>Garantía de por vida de pureza y ley del Oro 18K y Plata 950</span>
                        </div>
                        <div style={{ display: "flex", gap: "10px", padding: "10px 14px", background: "#fcfbf9", borderRadius: "8px", border: "1px solid #e7e3dc" }}>
                          <i className="bi bi-arrows-angle-expand" style={{ color: "#15803d", fontSize: "16px" }}></i>
                          <span style={{ fontSize: "13px", color: "#32433c" }}>
                            El servicio de entallado está sujeto a la evaluación del diseño de cada pieza. Consulte previamente en tienda si su joya es apta para este servicio, ya que no todos los modelos permiten modificaciones.
                          </span>
                        </div>
                        <div style={{ display: "flex", gap: "10px", padding: "10px 14px", background: "#fcfbf9", borderRadius: "8px", border: "1px solid #e7e3dc" }}>
                          <i className="bi bi-gem" style={{ color: "#15803d", fontSize: "16px" }}></i>
                          <span style={{ fontSize: "13px", color: "#32433c" }}>Limpieza por ultrasonido y ajuste periódico de garras en taller</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* Estado 4: DNI consultado pero no registra una compra / pago validado en Platino Care */
              <div style={{
                background: "#ffffff",
                border: "1.5px solid #dcd7ce",
                borderRadius: "14px",
                padding: "38px 32px",
                textAlign: "center",
                maxWidth: "640px",
                margin: "0 auto 24px",
                boxShadow: "0 4px 15px rgba(0,0,0,0.03)"
              }}>
                <div style={{
                  width: "60px",
                  height: "60px",
                  borderRadius: "50%",
                  background: "#fef3c7",
                  color: "#b45309",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "26px",
                  margin: "0 auto 14px"
                }}>
                  <i className="bi bi-shield-exclamation"></i>
                </div>
                <h3 style={{ fontFamily: "var(--font-serif)", color: "#0f2a24", margin: "0 0 8px", fontSize: "21px" }}>
                  DNI Sin Cobertura Activa en Platino Care
                </h3>
                <p style={{ color: "#5d6d65", fontSize: "13.5px", margin: "0 auto 18px", lineHeight: "1.6", maxWidth: "520px" }}>
                  No se encontró una compra validada ni una afiliación activa a <strong>Platino Care</strong> para el DNI <strong>{searchedDniValue}</strong>.
                </p>

                <div style={{
                  background: "#fbf9f6",
                  border: "1px solid #eae5db",
                  borderRadius: "10px",
                  padding: "16px 20px",
                  textAlign: "left",
                  marginBottom: "22px",
                  fontSize: "13px",
                  color: "#4a5450",
                  lineHeight: "1.5"
                }}>
                  <strong style={{ color: "#0f2a24", display: "block", marginBottom: "4px" }}>
                    <i className="bi bi-info-circle-fill" style={{ color: "#c5a059", marginRight: "6px" }}></i>
                    ¿Cómo se activa la cobertura Platino Care?
                  </strong>
                  La garantía <strong>Platino Care</strong> (tanto el Plan de Cortesía como el Plan Premium Platino Care +) se habilita automáticamente a tu número de DNI una vez que realizas la compra de tu joya y nuestro equipo confirma el pago correspondiente.
                </div>

                <div style={{ display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={handleClearCareSearch}
                    style={{
                      background: "#f4f1ea",
                      color: "#0f2a24",
                      border: "1px solid #dcd7ce",
                      padding: "10px 20px",
                      borderRadius: "8px",
                      fontWeight: "700",
                      fontSize: "13px",
                      cursor: "pointer"
                    }}
                  >
                    <i className="bi bi-arrow-counterclockwise"></i> Consultar otro DNI
                  </button>
                  <Link
                    to="/catalogo"
                    style={{
                      background: "#0f2a24",
                      color: "#ffffff",
                      textDecoration: "none",
                      padding: "10px 22px",
                      borderRadius: "8px",
                      fontWeight: "700",
                      fontSize: "13px",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px"
                    }}
                  >
                    <i className="bi bi-gem"></i> Ver Catálogo de Joyas
                  </Link>
                </div>
              </div>
            )}
          </div>
        ) : displayedOrders.length === 0 ? (
          <div
            style={{
              background: "#ffffff",
              border: "1px solid #e7e3dc",
              borderRadius: "14px",
              padding: "60px 24px",
              textAlign: "center",
            }}
          >
            <i className="bi bi-bag-x" style={{ fontSize: "42px", color: "#a0aba5", marginBottom: "14px", display: "block" }}></i>
            <h3 style={{ fontFamily: "var(--font-serif)", color: "#0f2a24", margin: "0 0 8px" }}>
              No se encontraron pedidos en esta sección
            </h3>
            <p style={{ color: "#68776f", fontSize: "14px", maxWidth: "450px", margin: "0 auto 20px" }}>
              {searchCode
                ? `No hay órdenes que coincidan con "${searchCode}".`
                : "Aún no registras pedidos en tu cuenta. Explora nuestro catálogo y elige tus joyas favoritas."}
            </p>
            <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
              <Link to="/catalogo" className="btn-order-action" style={{ background: "#0f2a24", color: "#ffffff", padding: "10px 22px" }}>
                <i className="bi bi-gem"></i> Explorar Catálogo de Joyas
              </Link>
            </div>
          </div>
        ) : (
          displayedOrders.map((order) => {
            const clientStageInfo = getClientStageInfo(order.stage);
            const clientFlowStages = CLIENT_ORDER_STAGES.filter((s) => s.id !== "cancelado");
            const clientStepNum = Math.max(1, clientFlowStages.findIndex((s) => s.id === clientStageInfo.id) + 1);
            const progressPct = getProgressPercentage(order.stage);
            const isCompleted = order.stage === "entregado";
            const isCancelled = order.stage === "cancelado";

            return (
              <article key={order.id} className="order-card">
                {/* Cabecera del Pedido */}
                <div className="order-card-header">
                  <div className="order-id-group">
                    <span className="order-code-title">
                      <i className="bi bi-upc-scan" style={{ marginRight: "6px", color: "#c5a059" }}></i>
                      {order.id}
                    </span>
                    <span className="order-date-text">
                      Realizado el {order.date}
                    </span>
                    <span style={{ fontSize: "12px", color: "#8c9791" }}>
                      • Cliente: <strong>{order.clientName}</strong>
                    </span>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span className={`order-status-badge ${clientStageInfo.badgeClass}`}>
                      <i className={`bi ${clientStageInfo.icon}`}></i>
                      Paso {clientStepNum} de 4: {clientStageInfo.label}
                    </span>

                    <button
                      type="button"
                      onClick={() => setDetailModalOrder(order)}
                      className="btn-order-action"
                      style={{ background: "#0f2a24", color: "#ffffff", fontWeight: "600", borderColor: "#0f2a24" }}
                      title="Ver el detallado completo con fotos en alta resolución, metal y gemas"
                    >
                      <i className="bi bi-search"></i> Ver Detallado
                    </button>
                  </div>
                </div>

                {/* Línea de Tiempo / Stepper del Pedido */}
                {isCancelled ? (
                  <div className="order-stepper-box">
                    <div
                      style={{
                        background: "#fef2f2",
                        border: "1px solid #fecaca",
                        borderRadius: "10px",
                        padding: "14px 16px",
                        display: "flex",
                        gap: "12px",
                        alignItems: "flex-start",
                        color: "#991b1b",
                      }}
                    >
                      <i className="bi bi-x-octagon-fill" style={{ fontSize: "20px" }}></i>
                      <div>
                        <h5 style={{ margin: "0 0 4px", fontSize: "15px", fontWeight: "700" }}>Pedido Cancelado</h5>
                        <p style={{ margin: 0, fontSize: "13px" }}>
                          <strong>Motivo:</strong> {order.cancellationReason || "No especificado"}
                          {order.cancellationDetail ? ` — ${order.cancellationDetail}` : ""}
                        </p>
                        {order.cancelledAt && (
                          <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#b91c1c" }}>Fecha de cancelación: {order.cancelledAt}</p>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                <div className="order-stepper-box">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                    <div className="order-stepper-title" style={{ margin: 0 }}>
                      <i className="bi bi-bezier2"></i> Proceso de Fabricación
                    </div>
                    <span style={{ fontSize: "12px", color: "#8c9791" }}>
                      Avance: <strong>{progressPct}%</strong>
                    </span>
                  </div>

                  <div className="order-stepper">
                    <div className="order-stepper-line-bg"></div>
                    <div
                      className="order-stepper-line-fill"
                      style={{ width: `${progressPct}%` }}
                    ></div>

                    {clientFlowStages.map((s, sIdx) => {
                      const nodeNum = sIdx + 1;
                      const isStepDone = nodeNum < clientStepNum;
                      const isCurrent = nodeNum === clientStepNum;

                      return (
                        <div
                          key={s.id}
                          className={`stepper-node ${user?.role === "admin" ? "clickable" : ""} ${
                            isStepDone ? "completed" : ""
                          } ${isCurrent ? "current" : ""}`}
                          onClick={user?.role === "admin" ? () => handleJumpToStep(order.id, s.internalStages[0]) : undefined}
                          title={`Paso ${nodeNum} de ${clientFlowStages.length}: ${s.label}`}
                        >
                          <div className="stepper-circle">
                            {isStepDone ? (
                              <i className="bi bi-check-lg"></i>
                            ) : (
                              <span>{nodeNum}</span>
                            )}
                          </div>
                          <span className="stepper-label">{s.shortLabel}</span>
                        </div>
                      );
                    })}
                  </div>

                  {/* CONTROL DE AVANCE DEL PASO (4 Fases) */}
                  <div className="order-step-advance-box">
                    <div className="order-step-advance-info">
                      <div
                        style={{
                          width: "36px",
                          height: "36px",
                          borderRadius: "50%",
                          background: "#0f2a24",
                          color: "#ffffff",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "16px",
                        }}
                      >
                        <i className={`bi ${clientStageInfo.icon}`}></i>
                      </div>
                      <div>
                        <h5>
                          Fase Actual: Paso {clientStepNum} de {clientFlowStages.length} — {clientStageInfo.label}
                        </h5>
                        <p>{clientStageInfo.description}</p>
                        {["diseno_taller", "engaste_pulido", "control_calidad"].includes(order.stage) && (
                          <div style={{ marginTop: "4px", fontSize: "12px", color: "#8c6b2d", fontWeight: "600" }}>
                            <i className="bi bi-tools" style={{ marginRight: "4px" }}></i>
                            Sub-etapa en taller: {getOrderStageInfo(order.stage).label}
                          </div>
                        )}
                      </div>
                    </div>

                    {user?.role === "admin" && <div className="order-step-advance-actions">
                      {clientStepNum > 1 && (
                        <button
                          type="button"
                          className="btn-step-back"
                          onClick={() => handleStepBack(order.id)}
                          title="Retroceder a la fase anterior"
                        >
                          <i className="bi bi-arrow-left"></i> Paso Anterior
                        </button>
                      )}

                      {!isCompleted ? (
                        <button
                          type="button"
                          className="btn-advance-step"
                          onClick={() => handleAdvanceStep(order.id)}
                          title="Aprobar y dar el siguiente paso en la fabricación"
                        >
                          <i className="bi bi-play-fill" style={{ fontSize: "16px" }}></i>
                          <span>{getNextActionLabel(order.stage)}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-advance-step"
                          onClick={() => handleJumpToStep(order.id, "pago_pendiente")}
                          style={{ background: "#15803d" }}
                          title="Reiniciar a Paso 1 para seguir probando la secuencia"
                        >
                          <i className="bi bi-arrow-repeat"></i>
                          <span>Probar ciclo nuevamente desde Paso 1</span>
                        </button>
                      )}
                    </div>}
                  </div>

                  {/* Nota oficial del Taller / Administrador */}
                  {order.adminNotes && (
                    <div className="order-workshop-note">
                      <i className="bi bi-shield-fill-check order-workshop-note-icon"></i>
                      <div className="order-workshop-note-content">
                        <h5>Actualización del Maestro Joyero & Taller</h5>
                        <p>{order.adminNotes}</p>
                      </div>
                    </div>
                  )}
                </div>
                )}

                {/* Productos incluidos en la orden */}
                <div className="order-card-body">
                  <div className="order-items-grid">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="order-item-row">
                        <div
                          className="order-item-img-wrapper"
                          style={{ cursor: "pointer" }}
                          onClick={() => setDetailModalOrder(order)}
                          title="Clic para ver detallado en alta resolución"
                        >
                          <img
                            src={item.image || "/images/secret-garden-white.jpg"}
                            alt={item.name}
                            onError={(e) => {
                              e.currentTarget.src = "/images/secret-garden-white.jpg";
                            }}
                          />
                        </div>

                        <div className="order-item-info">
                          <h4
                            className="order-item-name"
                            style={{ cursor: "pointer" }}
                            onClick={() => setDetailModalOrder(order)}
                          >
                            {item.name}
                          </h4>
                          {(() => {
                            const isGem = isItemGemstone(item);

                            return (
                              <>
                                <div className="order-item-tags">
                                  {isGem ? (
                                    <>
                                      <span className="order-item-tag" style={{ background: "#ecfdf5", color: "#065f46", fontWeight: "700" }}>
                                        <i className="bi bi-gem" style={{ marginRight: "4px" }}></i>
                                        Gema Certificada
                                      </span>
                                      {item.carat && (
                                        <span className="order-item-tag" style={{ background: "#f8fafc", color: "#334155", fontWeight: "600" }}>
                                          {item.carat} ct
                                        </span>
                                      )}
                                      {item.shape && (
                                        <span className="order-item-tag" style={{ background: "#f8fafc", color: "#334155" }}>
                                          Corte {item.shape}
                                        </span>
                                      )}
                                      {item.certificate && (
                                        <span className="order-item-tag" style={{ background: "#fef3c7", color: "#92400e" }}>
                                          Cert: {item.certificate} {item.certNumber ? `#${item.certNumber}` : ""}
                                        </span>
                                      )}
                                    </>
                                  ) : (
                                    <>
                                      {item.metal && (
                                        <span className="order-item-tag" style={{ background: "#fef3c7", color: "#92400e" }}>
                                          <i className="bi bi-palette2" style={{ marginRight: "4px" }}></i>
                                          {item.metal}
                                        </span>
                                      )}
                                      {item.size && (
                                        <span className="order-item-tag">
                                          <i className="bi bi-rulers" style={{ marginRight: "4px" }}></i>
                                          Talla: {item.size}
                                        </span>
                                      )}
                                      {item.engraving && (
                                        <span className="order-item-tag" style={{ background: "#fef3c7", color: "#92400e", fontWeight: "600" }}>
                                          <i className="bi bi-pen-fill" style={{ marginRight: "4px" }}></i>
                                          Grabado: «{item.engraving}»
                                        </span>
                                      )}
                                      {(item.needsSizeAdvice || (typeof item.size === "string" && item.size.toLowerCase().includes("asesor"))) && (
                                        <span className="order-item-tag" style={{ background: "#eff6ff", color: "#1d4ed8", fontWeight: "600" }}>
                                          <i className="bi bi-info-circle-fill" style={{ marginRight: "4px" }}></i>
                                          Asesoría de Medida Solicitada
                                        </span>
                                      )}
                                    </>
                                  )}
                                  <span className="order-item-tag">
                                    Cantidad: {item.quantity || 1}
                                  </span>
                                </div>
                                {!isGem && item.gemstone && (
                                  <p className="order-item-gem">
                                    <i className="bi bi-gem" style={{ color: "#c5a059", marginRight: "5px" }}></i>
                                    {item.gemstone}
                                  </p>
                                )}
                              </>
                            );
                          })()}
                        </div>

                        <div className="order-item-price-col">
                          <p className="order-item-price">
                            {formatPrice(item.price * (item.quantity || 1))}
                          </p>
                          <span className="order-item-qty">{order.paymentStatus}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Pie del Pedido con Botón de Ver Detallado y Contacto */}
                <div className="order-card-footer">
                  <div className="order-footer-details">
                    <div className="order-footer-item">
                      <i className="bi bi-truck" style={{ color: "#0f2a24" }}></i>
                      <span>
                        {order.deliveryType === "recojo_sede"
                          ? `Retiro: ${order.sedeRecojo}`
                          : `Envío: ${order.shippingAddress || "Dirección de domicilio registrada"}`}
                      </span>
                    </div>

                    <div className="order-footer-item">
                      <i className="bi bi-calendar-event" style={{ color: "#0f2a24" }}></i>
                      <span>
                        Entrega estimada: <strong>{order.estimatedCompletion || "Por programar"}</strong>
                        {order.estimatedDeliveryTime && (
                          <span style={{ marginLeft: "4px", color: "#0f2a24", fontWeight: "700" }}>
                            a las {order.estimatedDeliveryTime}
                          </span>
                        )}
                        {order.deliveryDays && (
                          <span style={{ marginLeft: "6px", fontSize: "11px", fontWeight: "700", color: order.deliveryDays === 7 ? "#b45309" : "#15803d" }}>
                            ({order.deliveryDays === 7 ? "7 días - Taller" : "2 días - Exprés"})
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="order-footer-actions">
                    <button
                      type="button"
                      onClick={() => setDetailModalOrder(order)}
                      className="btn-order-action"
                      style={{ background: "#ffffff", borderColor: "#0f2a24", color: "#0f2a24", fontWeight: "600" }}
                    >
                      <i className="bi bi-card-checklist"></i> Ver Detallado Completo
                    </button>

                    <a
                      href={`https://wa.me/51927943262?text=Hola%20Platino%20Perú,%20quisiera%20consultar%20sobre%20mi%20pedido%20${order.id}%20en%20fase%20de%20${encodeURIComponent(clientStageInfo.label)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-order-action whatsapp"
                    >
                      <i className="bi bi-whatsapp"></i> WhatsApp Taller
                    </a>
                  </div>
                </div>
              </article>
            );
          })
        )}

        {/* ========================================================
            MODAL DE DETALLADO COMPLETO DE LA JOYA Y PEDIDO
            ======================================================== */}
        {detailModalOrder && (
          <div
            className="order-detail-modal-overlay"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDetailModalOrder(null);
            }}
          >
            <div className="order-detail-modal" role="dialog" aria-modal="true">
              <div className="order-detail-modal-header">
                <button
                  type="button"
                  className="order-detail-modal-close"
                  onClick={() => setDetailModalOrder(null)}
                  aria-label="Cerrar ventana"
                >
                  <i className="bi bi-x-lg"></i>
                </button>
                <span style={{ fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.15em", color: "#d4af37", fontWeight: "700" }}>
                  Ficha Técnica & Certificación
                </span>
                <h2 style={{ fontFamily: "var(--font-serif)", fontSize: "24px", margin: "6px 0 4px" }}>
                  Detallado de Orden #{detailModalOrder.id}
                </h2>
                <p style={{ margin: 0, fontSize: "13px", color: "#c8dfd7" }}>
                  Registrada el {detailModalOrder.date} para {detailModalOrder.clientName}
                </p>
              </div>

              <div style={{ padding: "26px" }}>
                {/* Visualización de la Joya y Fotografía en Alta Resolución */}
                {detailModalOrder.items.map((item, idx) => (
                  <div key={idx} style={{ marginBottom: "26px" }}>
                    <div style={{ display: "flex", gap: "22px", flexWrap: "wrap", alignItems: "flex-start", marginBottom: "20px" }}>
                      <div
                        style={{
                          width: "160px",
                          height: "160px",
                          borderRadius: "12px",
                          overflow: "hidden",
                          border: "1px solid #e5dfd4",
                          background: "#faf8f5",
                          flexShrink: 0,
                        }}
                      >
                        <img
                          src={item.image || "/images/secret-garden-white.jpg"}
                          alt={item.name}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                          onError={(e) => {
                            e.currentTarget.src = "/images/secret-garden-white.jpg";
                          }}
                        />
                      </div>

                      <div style={{ flex: 1, minWidth: "240px" }}>
                        <h3 style={{ fontFamily: "var(--font-serif)", fontSize: "22px", color: "#0f2a24", margin: "0 0 6px" }}>
                          {item.name}
                        </h3>
                        {(() => {
                          const isGem = isItemGemstone(item);

                          if (isGem) {
                            return (
                              <>
                                <p style={{ fontSize: "13.5px", color: "#68776f", margin: "0 0 12px" }}>
                                  Gema fina certificada con reporte gemológico oficial de autenticidad y características.
                                </p>
                                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "14px" }}>
                                  <span style={{ background: "#ecfdf5", color: "#065f46", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "700" }}>
                                    <i className="bi bi-gem"></i> Gema Preciosa
                                  </span>
                                  {item.carat && (
                                    <span style={{ background: "#f8fafc", color: "#334155", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "600" }}>
                                      {item.carat} ct
                                    </span>
                                  )}
                                  {item.shape && (
                                    <span style={{ background: "#f8fafc", color: "#334155", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "600" }}>
                                      Corte {item.shape}
                                    </span>
                                  )}
                                  <span style={{ background: "#fdf8ee", color: "#b45309", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "600" }}>
                                    Certificado Gemológico Oficial
                                  </span>
                                </div>
                              </>
                            );
                          }

                          return (
                            <>
                              <p style={{ fontSize: "13.5px", color: "#68776f", margin: "0 0 12px" }}>
                                Pieza de alta orfebrería realizada bajo pedido en taller de maestros joyeros.
                              </p>
                              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "14px" }}>
                                <span style={{ background: "#e8f3ee", color: "#0f2a24", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "700" }}>
                                  {item.metal || "Metal Fino"}
                                </span>
                                <span style={{ background: "#f5f2eb", color: "#4d5953", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "600" }}>
                                  Talla: {item.size || "12"}
                                </span>
                                {item.engraving && (
                                  <span style={{ background: "#fef3c7", color: "#92400e", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "700" }}>
                                    <i className="bi bi-pen-fill" style={{ marginRight: "4px" }}></i> Grabado: «{item.engraving}»
                                  </span>
                                )}
                                {(item.needsSizeAdvice || (typeof item.size === "string" && item.size.toLowerCase().includes("asesor"))) && (
                                  <span style={{ background: "#eff6ff", color: "#1d4ed8", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "700" }}>
                                    <i className="bi bi-info-circle-fill" style={{ marginRight: "4px" }}></i> Asesoría de Medida
                                  </span>
                                )}
                                <span style={{ background: "#fdf8ee", color: "#b45309", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "600" }}>
                                  Certificado Platino Incluido
                                </span>
                              </div>
                            </>
                          );
                        })()}

                        <div style={{ fontSize: "20px", fontWeight: "700", color: "#0f2a24" }}>
                          {formatPrice(item.price * (item.quantity || 1))}
                        </div>
                      </div>
                    </div>

                    {/* Especificaciones Técnicas */}
                    <div className="order-detail-spec-grid">
                      {(() => {
                        const isGem = isItemGemstone(item);

                        if (isGem) {
                          return (
                            <>
                              <div className="order-detail-spec-item">
                                <label>Tipo de Artículo</label>
                                <span style={{ color: "#166534", fontWeight: "700" }}>Gema Preciosa Certificada</span>
                              </div>
                              <div className="order-detail-spec-item">
                                <label>Quilataje / Medida</label>
                                <span>{item.carat ? `${item.carat} ct` : (item.name || "Gema Seleccionada")}</span>
                              </div>
                              <div className="order-detail-spec-item">
                                <label>Corte / Talla</label>
                                <span>{item.shape ? `Corte ${item.shape}` : "Corte Excelente"}</span>
                              </div>
                              <div className="order-detail-spec-item">
                                <label>Certificación Gemológica</label>
                                <span style={{ color: "#92400e", fontWeight: "700" }}>
                                  {item.certificate ? `${item.certificate} ${item.certNumber ? `#${item.certNumber}` : ""}` : "Certificado Oficial GemLab"}
                                </span>
                              </div>
                              <div className="order-detail-spec-item">
                                <label>Modalidad de Compra</label>
                                <span>Gema Suelta (Inversión / Colección)</span>
                              </div>
                            </>
                          );
                        }

                        return (
                          <>
                            <div className="order-detail-spec-item">
                              <label>Aleación / Metal</label>
                              <span>{item.metal || "Oro 18K / Platino 950"}</span>
                            </div>
                            <div className="order-detail-spec-item">
                              <label>Medida Exacta</label>
                              <span>{item.size || "Talla Estándar"}</span>
                            </div>
                            <div className="order-detail-spec-item">
                              <label>Gema Central / Diamante</label>
                              <span>{item.gemstone || "Diamante Natural GIA"}</span>
                            </div>
                            <div className="order-detail-spec-item">
                              <label>Grabado Personalizado</label>
                              <span style={{ color: item.engraving ? "#b45309" : "inherit", fontWeight: item.engraving ? "700" : "normal" }}>
                                {item.engraving ? `«${item.engraving}»` : "No solicitado"}
                              </span>
                            </div>
                            <div className="order-detail-spec-item">
                              <label>Asesoría de Medida</label>
                              <span>
                                {item.needsSizeAdvice || (typeof item.size === "string" && item.size.toLowerCase().includes("asesor"))
                                  ? "Sí (Kit anillero / WhatsApp / Boutique)"
                                  : "Medida confirmada"}
                              </span>
                            </div>
                          </>
                        );
                      })()}

                      <div className="order-detail-spec-item">
                        <label>Tiempo Estimado Taller</label>
                        <span style={{ fontWeight: "700", color: (detailModalOrder.deliveryDays === 7 || item.deliveryDays === 7) ? "#b45309" : "#15803d" }}>
                          {(detailModalOrder.deliveryDays === 7 || item.deliveryDays === 7) ? "7 días hábiles (Ajuste Taller)" : "2 días hábiles (Exprés)"}
                        </span>
                      </div>
                      <div className="order-detail-spec-item">
                        <label>Entrega Programada</label>
                        <span style={{ fontWeight: "700", color: "#166534" }}>
                          {detailModalOrder.estimatedCompletion || "En coordinación"}
                          {detailModalOrder.estimatedDeliveryTime ? ` (${detailModalOrder.estimatedDeliveryTime})` : ""}
                        </span>
                      </div>
                      <div className="order-detail-spec-item">
                        <label>Acabado Superficial</label>
                        <span>Pulido Artesanal Espejo</span>
                      </div>
                      <div className="order-detail-spec-item">
                        <label>Garantía de Por Vida</label>
                        <span>Platino Care Incluida</span>
                      </div>
                      <div className="order-detail-spec-item">
                        <label>Estado de Pago</label>
                        <span style={{ color: "#15803d" }}>{detailModalOrder.paymentStatus}</span>
                      </div>
                      <div className="order-detail-spec-item">
                        <label>Medio de Pago</label>
                        <span style={{ fontWeight: 600, color: "#0f2a24" }}>{detailModalOrder.paymentMethod || "BCP"}</span>
                      </div>
                    </div>
                  </div>
                ))}

                {/* Control de Avance directo dentro del Modal */}
                <div
                  style={{
                    background: "#fdfbf7",
                    border: "1.5px solid #d8cdba",
                    borderRadius: "12px",
                    padding: "18px 20px",
                    marginBottom: "20px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "10px" }}>
                    <div>
                      <span style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.08em", color: "#7a8781" }}>
                        Control de Avance del Pedido
                      </span>
                      <h4 style={{ margin: "2px 0 0", color: "#0f2a24", fontSize: "16px" }}>
                        Fase: {getClientStageInfo(detailModalOrder.stage).label}{detailModalOrder.stage === "cancelado" ? "" : ` (Paso ${getClientStageInfo(detailModalOrder.stage).stepNumber + 1} de 5)`}
                      </h4>
                    </div>

                    {user?.role === "admin" && <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        type="button"
                        className="btn-step-back"
                        onClick={() => {
                          handleStepBack(detailModalOrder.id);
                          setDetailModalOrder({
                            ...detailModalOrder,
                            stage: stepBackOrderStep(detailModalOrder.id).id,
                          });
                        }}
                      >
                        <i className="bi bi-arrow-left"></i> Paso Anterior
                      </button>

                      <button
                        type="button"
                        className="btn-advance-step"
                        onClick={() => {
                          const next = advanceOrderStep(detailModalOrder.id);
                          setDetailModalOrder({
                            ...detailModalOrder,
                            stage: next.id,
                          });
                        }}
                      >
                        <i className="bi bi-play-fill"></i> Siguiente Paso
                      </button>
                    </div>}
                  </div>

                  <p style={{ margin: 0, fontSize: "13px", color: "#54635d" }}>
                    <strong>Nota actual del taller:</strong> {detailModalOrder.adminNotes || "En proceso según calendario."}
                  </p>
                </div>

                {/* Historial de Hitos (Timeline) */}
                {Array.isArray(detailModalOrder.timeline) && detailModalOrder.timeline.length > 0 && (
                  <div style={{ marginTop: "20px" }}>
                    <h5 style={{ fontSize: "13px", textTransform: "uppercase", letterSpacing: "0.08em", color: "#7a8781", marginBottom: "12px" }}>
                      <i className="bi bi-clock-history"></i> Historial de Avance de Fabricación
                    </h5>
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      {detailModalOrder.timeline.map((t, tIdx) => (
                        <div
                          key={tIdx}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: "12px",
                            padding: "8px 12px",
                            background: "#faf8f5",
                            borderRadius: "6px",
                            fontSize: "12.5px",
                          }}
                        >
                          <span style={{ fontWeight: "700", color: "#0f2a24", minWidth: "120px" }}>
                            {t.date}
                          </span>
                          <span style={{ color: "#3e4d46" }}>{t.note}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Botones de acción del Modal */}
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "24px", paddingTop: "18px", borderTop: "1px solid #eee8df" }}>
                  <button
                    type="button"
                    className="btn-order-action"
                    onClick={() => setDetailModalOrder(null)}
                  >
                    Cerrar Detallado
                  </button>

                  <a
                    href={`https://wa.me/51927943262?text=Hola%20Platino%20Perú,%20estoy%20viendo%20el%20detallado%20de%20mi%20pedido%20${detailModalOrder.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-order-action whatsapp"
                  >
                    <i className="bi bi-whatsapp"></i> Hablar con Asesor
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
