/* ============================================================
   VentureGo — reference / taxonomy data (NOT demo content)
   Shared dropdown values so free-text fields match (per guide),
   plus real Munich districts used to drop event/availability
   pins at a sensible coordinate. Exposed as window.REF.
   ============================================================ */
(function () {
  window.REF = {
    INDUSTRIES: ["Industrial AI", "Climate Tech", "Fintech", "HealthTech", "Mobility", "Robotics", "SaaS", "DeepTech", "Biotech", "Quantum", "Cybersecurity", "Logistics", "PropTech", "Energy", "SpaceTech"],
    STAGES: ["idea", "pre-seed", "seed", "series-a", "growth"],
    SKILLS: ["Python", "Go", "Rust", "React", "TypeScript", "ML", "Computer Vision", "NLP", "Robotics", "Product", "UX/UI", "Growth", "Sales", "BizDev", "Hardware", "Embedded", "Cloud", "DevOps", "Data Eng", "Finance", "Operations", "Marketing", "Solidity", "Mobile"],
    EXPERTISE: ["Go-to-market strategy", "Fundraising & pitch", "Hardware scaling", "Hiring & team building", "B2B sales", "Product-market fit", "Regulatory & GTM", "Brand & positioning"],
    SERVICE_TYPES: ["legal", "tax", "design", "recruiting", "cloud", "marketing"],
    STAGE_FOCUS: ["pre-seed", "seed", "pre-seed/seed", "seed/series-a", "series-a"],
    // real Munich district centroids — for placing event pins
    HUBS: [
      { n: "Altstadt", lat: 48.1374, lng: 11.5755 },
      { n: "Maxvorstadt", lat: 48.1496, lng: 11.5680 },
      { n: "Schwabing", lat: 48.1657, lng: 11.5868 },
      { n: "Garching (TUM)", lat: 48.2649, lng: 11.6713 },
      { n: "Werksviertel", lat: 48.1268, lng: 11.6045 },
      { n: "Urban Colab", lat: 48.1561, lng: 11.5495 },
      { n: "Sendling", lat: 48.1156, lng: 11.5453 },
      { n: "Bogenhausen", lat: 48.1530, lng: 11.6210 },
      { n: "Neuhausen", lat: 48.1545, lng: 11.5360 },
      { n: "Ostbahnhof", lat: 48.1271, lng: 11.6010 },
    ],
    MUNICH: { lat: 48.1374, lng: 11.5755, zoom: 12.4 },
  };
})();
