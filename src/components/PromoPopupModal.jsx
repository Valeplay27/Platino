import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getPromoPopupConfig } from "../services/homeImagesService";
import { getAssetUrl } from "../utils/assetHelper";

const DISMISS_STORAGE_KEY = "platino_promo_popup_dismissed_v1";

export default function PromoPopupModal({ previewConfig = null, onClosePreview = null }) {
  const isPreview = Boolean(previewConfig);
  const location = useLocation();
  const navigate = useNavigate();

  const [config, setConfig] = useState(() => previewConfig || getPromoPopupConfig());
  const [visible, setVisible] = useState(isPreview);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isPreview) {
      setConfig(previewConfig);
      setVisible(true);
      return;
    }

    const syncConfig = () => {
      setConfig(getPromoPopupConfig());
    };
    window.addEventListener("promo_popup_updated", syncConfig);
    return () => window.removeEventListener("promo_popup_updated", syncConfig);
  }, [isPreview, previewConfig]);

  const isAdminRoute =
    location.pathname.startsWith("/admin") || location.pathname.startsWith("/dashboard");

  useEffect(() => {
    if (isPreview) return;
    if (!config?.active || isAdminRoute) {
      setVisible(false);
      return;
    }
    if (!config.title && !config.description && !config.image) {
      setVisible(false);
      return;
    }

    const versionKey = config.updatedAt || `${config.title}|${config.couponCode}`;
    try {
      if (sessionStorage.getItem(DISMISS_STORAGE_KEY) === versionKey) {
        return;
      }
    } catch {
      // ignore storage errors
    }

    const delayMs = Math.max(0, Number(config.delaySeconds ?? 2) || 0) * 1000;
    const timer = setTimeout(() => {
      setVisible(true);
    }, delayMs);

    return () => clearTimeout(timer);
  }, [isPreview, config, isAdminRoute]);

  const handleClose = () => {
    setVisible(false);
    if (isPreview && onClosePreview) {
      onClosePreview();
      return;
    }
    try {
      const versionKey = config.updatedAt || `${config.title}|${config.couponCode}`;
      sessionStorage.setItem(DISMISS_STORAGE_KEY, versionKey);
    } catch {
      // ignore storage errors
    }
  };

  const handleCopyCoupon = () => {
    if (!config?.couponCode) return;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(config.couponCode).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  const handleCtaClick = () => {
    const link = (config?.ctaLink || "").trim();
    handleClose();
    if (!link) return;
    if (/^https?:\/\//i.test(link)) {
      window.open(link, "_blank", "noopener,noreferrer");
    } else {
      navigate(link.startsWith("/") ? link : `/${link}`);
    }
  };

  if (!visible || !config) return null;

  const resolvedImage = config.image
    ? /^https?:\/\/|^data:/i.test(config.image)
      ? config.image
      : getAssetUrl(config.image)
    : "";

  return (
    <div
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label={config.title || "Promoción Platino Perú"}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10050,
        background: "rgba(9, 24, 19, 0.72)",
        backdropFilter: "blur(5px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "18px",
        animation: "fadeIn 0.25s ease",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "relative",
          width: "100%",
          maxWidth: resolvedImage ? "520px" : "460px",
          background: "#ffffff",
          borderRadius: "16px",
          overflow: "hidden",
          boxShadow: "0 24px 60px rgba(0, 0, 0, 0.35)",
          border: "1px solid rgba(198, 172, 127, 0.45)",
        }}
      >
        {/* Botón cerrar */}
        <button
          type="button"
          onClick={handleClose}
          aria-label="Cerrar promoción"
          style={{
            position: "absolute",
            top: "12px",
            right: "12px",
            zIndex: 3,
            width: "34px",
            height: "34px",
            borderRadius: "50%",
            border: "1px solid rgba(255,255,255,0.45)",
            background: "rgba(11, 40, 32, 0.78)",
            color: "#ffffff",
            fontSize: "16px",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <i className="bi bi-x-lg"></i>
        </button>

        {/* Imagen opcional */}
        {resolvedImage && (
          <div
            style={{
              width: "100%",
              maxHeight: "240px",
              overflow: "hidden",
              background: "#0d2920",
            }}
          >
            <img
              src={resolvedImage}
              alt={config.title || "Promoción"}
              style={{
                width: "100%",
                height: "240px",
                objectFit: "cover",
                display: "block",
              }}
            />
          </div>
        )}

        {/* Contenido */}
        <div
          style={{
            padding: "28px 28px 26px",
            textAlign: "center",
            background: "linear-gradient(180deg, #ffffff 0%, #faf8f3 100%)",
          }}
        >
          {config.badge && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "5px 14px",
                borderRadius: "999px",
                background: "rgba(198, 172, 127, 0.16)",
                border: "1px solid rgba(198, 172, 127, 0.55)",
                color: "#8a6829",
                fontSize: "11px",
                fontWeight: "700",
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                marginBottom: "12px",
              }}
            >
              <i className="bi bi-stars"></i>
              {config.badge}
            </span>
          )}

          {config.title && (
            <h2
              style={{
                margin: "0 0 10px",
                fontSize: "24px",
                lineHeight: "1.25",
                color: "#0e3025",
                fontFamily: "var(--font-serif, Georgia, serif)",
                fontWeight: "600",
              }}
            >
              {config.title}
            </h2>
          )}

          {config.description && (
            <p
              style={{
                margin: "0 0 18px",
                fontSize: "14px",
                lineHeight: "1.6",
                color: "#4d5d55",
              }}
            >
              {config.description}
            </p>
          )}

          {config.couponCode && (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "10px",
                padding: "10px 16px",
                marginBottom: "20px",
                borderRadius: "10px",
                background: "#eef6f1",
                border: "1.5px dashed #137748",
              }}
            >
              <span
                style={{
                  fontSize: "15px",
                  fontWeight: "800",
                  letterSpacing: "0.08em",
                  color: "#0e3f2d",
                }}
              >
                {config.couponCode}
              </span>
              <button
                type="button"
                onClick={handleCopyCoupon}
                style={{
                  padding: "5px 11px",
                  borderRadius: "6px",
                  border: "none",
                  background: copied ? "#137748" : "#0e3f2d",
                  color: "#ffffff",
                  fontSize: "12px",
                  fontWeight: "600",
                  cursor: "pointer",
                }}
              >
                {copied ? "✓ Copiado" : "Copiar"}
              </button>
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {config.ctaText && (
              <button
                type="button"
                onClick={handleCtaClick}
                style={{
                  width: "100%",
                  padding: "13px 20px",
                  borderRadius: "10px",
                  border: "none",
                  background: "linear-gradient(135deg, #0e3f2d 0%, #16543d 100%)",
                  color: "#ffffff",
                  fontSize: "14px",
                  fontWeight: "700",
                  letterSpacing: "0.04em",
                  textTransform: "uppercase",
                  cursor: "pointer",
                  boxShadow: "0 6px 18px rgba(14, 63, 45, 0.25)",
                }}
              >
                {config.ctaText}
              </button>
            )}

            <button
              type="button"
              onClick={handleClose}
              style={{
                background: "transparent",
                border: "none",
                color: "#77857e",
                fontSize: "12.5px",
                cursor: "pointer",
                padding: "4px",
              }}
            >
              No, gracias
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
