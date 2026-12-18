import type { DeliveryZone } from "./types";

// Delivery zones remain frontend-only for now (no Phase 3 DB integration).
// Product and category catalog data is loaded from Supabase in read-only mode.

export const SEED_ZONES: DeliveryZone[] = [
  { id: "z-cairo", governorateEn: "Cairo", governorateAr: "���쩡", standardFee: 60, expressFee: 110, etaEn: "2-4 days", etaAr: "2-4 ���", active: true },
  { id: "z-giza", governorateEn: "Giza", governorateAr: "��瑱", standardFee: 60, expressFee: 110, etaEn: "2-4 days", etaAr: "2-4 ���", active: true },
  { id: "z-alex", governorateEn: "Alexandria", governorateAr: "�靫�맩�", standardFee: 70, expressFee: 130, etaEn: "3-5 days", etaAr: "3-5 ���", active: true },
  { id: "z-other", governorateEn: "Other", governorateAr: "����", standardFee: 80, expressFee: 150, etaEn: "3-6 days", etaAr: "3-6 ���", active: true },
];
