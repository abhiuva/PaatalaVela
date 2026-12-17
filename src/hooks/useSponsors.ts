"use client";

import { useEffect, useState } from "react";
import type { PublicSponsorCampaign } from "@/lib/sponsorship/types";

export function useSponsors(enabled = true) {
  const [campaigns, setCampaigns] = useState<PublicSponsorCampaign[]>([]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetch("/api/sponsors/active")
      .then((response) => (response.ok ? response.json() : { campaigns: [] }))
      .then((body: { campaigns?: PublicSponsorCampaign[] }) => {
        if (!cancelled) {
          setCampaigns(body.campaigns ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCampaigns([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return campaigns;
}
