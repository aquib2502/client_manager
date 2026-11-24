"use client";

import { useEffect, useState } from "react";
import { getHealthLabel, type HealthLabel } from "../lib/health";

export default function Home() {
  const [label, setLabel] = useState<HealthLabel | "Checking...">("Checking...");

  useEffect(() => {
    getHealthLabel().then(setLabel);
  }, []);

  const color = label === "Connected" ? "#16a34a" : label === "Checking..." ? "#64748b" : "#dc2626";

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <section
        style={{
          width: "100%",
          maxWidth: 360,
          background: "white",
          borderRadius: 16,
          padding: 24,
          textAlign: "center",
          boxShadow: "0 1px 6px rgba(0,0,0,.08)",
        }}
      >
        <h1 style={{ margin: 0, color: "#1f2a5a" }}>Client Manager</h1>
        <p style={{ color, fontWeight: 700, fontSize: 20 }}>{label}</p>
      </section>
    </main>
  );
}
