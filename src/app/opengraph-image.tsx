import { ImageResponse } from "next/og";

export const alt = "AgendaFlow — Plataforma Corporativa de Agendamento Multi-tenant";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#090d16",
          color: "#f8fafc",
          padding: "72px 84px",
          fontFamily: "sans-serif",
        }}
      >
        {/* Top bar: Brand mark + edition label */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "14px",
                backgroundColor: "#f8fafc",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: "6px",
                padding: "12px",
              }}
            >
              <div style={{ display: "flex", gap: "4px" }}>
                <div style={{ width: "12px", height: "6px", borderRadius: "2px", backgroundColor: "#0f172a" }} />
                <div style={{ width: "16px", height: "6px", borderRadius: "2px", backgroundColor: "#047857" }} />
              </div>
              <div style={{ display: "flex", gap: "4px" }}>
                <div style={{ width: "20px", height: "6px", borderRadius: "2px", backgroundColor: "#0f172a" }} />
                <div style={{ width: "8px", height: "6px", borderRadius: "2px", backgroundColor: "#94a3b8" }} />
              </div>
              <div style={{ display: "flex", gap: "4px" }}>
                <div style={{ width: "8px", height: "6px", borderRadius: "2px", backgroundColor: "#94a3b8" }} />
                <div style={{ width: "20px", height: "6px", borderRadius: "2px", backgroundColor: "#0f172a" }} />
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "28px", fontWeight: 700, letterSpacing: "-0.03em" }}>
                AgendaFlow
              </span>
              <span
                style={{
                  fontSize: "13px",
                  letterSpacing: "0.18em",
                  textTransform: "uppercase",
                  color: "#94a3b8",
                }}
              >
                Scheduling OS
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              border: "1px solid #1f2937",
              borderRadius: "999px",
              padding: "8px 18px",
              fontSize: "15px",
              color: "#cbd5e1",
            }}
          >
            Multi-tenant · LGPD · ISO 27001
          </div>
        </div>

        {/* Editorial Headline */}
        <div style={{ display: "flex", flexDirection: "column", maxWidth: "920px" }}>
          <div
            style={{
              fontSize: "62px",
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: "-0.035em",
              color: "#f8fafc",
            }}
          >
            Agendamento corporativo com precisão bancária.
          </div>
          <div
            style={{
              marginTop: "22px",
              fontSize: "24px",
              lineHeight: 1.45,
              color: "#cbd5e1",
            }}
          >
            Isolamento RLS no PostgreSQL, zero double-booking (GiST), marca
            White-Label com contraste WCAG AA e conformidade LGPD nativa.
          </div>
        </div>

        {/* Bottom Swiss divider */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid #1f2937",
            paddingTop: "24px",
            fontSize: "16px",
            color: "#94a3b8",
          }}
        >
          <span>agendamento-saas-eight.vercel.app</span>
          <span style={{ color: "#34d399", fontWeight: 600 }}>
            0% Double-Booking · 100% RLS
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
