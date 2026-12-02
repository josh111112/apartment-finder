import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { DATA_PATHS, REPO_ROOT, writeJsonFile } from "../src/lib/io.js";
import {
  HistoricalDataFileSchema,
  type HistoricalListing,
  type MonthlyMarketStat,
} from "../src/schemas/historical.js";

const TARGET_ZIPS = ["49504", "49503", "49506"] as const;
const CANDIDATE_YEARS = [2026, 2025] as const;
const TARGET_MONTH_NUMS = ["01", "02", "03", "04", "05", "06", "07"] as const;

const TARGET_MONTHS = new Set<string>(
  CANDIDATE_YEARS.flatMap((year) =>
    TARGET_MONTH_NUMS.map((mm) => `${year}-${mm}`)
  )
);

const MAX_PAGES_PER_ZIP = 2; // Cap at 1,000 inactive listings/ZIP to stay well inside 50/mo free tier

interface RentCastListing {
  id?: string;
  formattedAddress?: string;
  addressLine1?: string;
  zipCode?: string;
  propertyType?: string;
  bedrooms?: number;
  bathrooms?: number;
  squareFootage?: number;
  price?: number;
  listedDate?: string;
  removedDate?: string;
  daysOnMarket?: number;
  latitude?: number;
  longitude?: number;
  history?: Record<
    string,
    {
      event?: string;
      price?: number;
      listedDate?: string;
      removedDate?: string;
      daysOnMarket?: number;
    }
  >;
}

interface RentCastMarketResponse {
  zipCode?: string;
  rentalData?: {
    history?: Record<
      string,
      {
        averageRent?: number;
        medianRent?: number;
        minRent?: number;
        maxRent?: number;
        totalListings?: number;
        newListings?: number;
        averageDaysOnMarket?: number;
      }
    >;
  };
}

function loadApiKey(): string {
  if (process.env.RENTCAST_API_KEY?.trim()) {
    return process.env.RENTCAST_API_KEY.trim();
  }
  const envLocalPath = path.join(REPO_ROOT, ".env.local");
  if (existsSync(envLocalPath)) {
    const content = readFileSync(envLocalPath, "utf8");
    const match = content.match(/^RENTCAST_API_KEY=(.+)$/m);
    if (match?.[1]?.trim()) {
      return match[1].trim().replace(/^["']|["']$/g, "");
    }
  }
  throw new Error(
    "RENTCAST_API_KEY not found in environment or .env.local."
  );
}

function mapPropertyType(
  raw: string | undefined
): HistoricalListing["propertyType"] | null {
  const lower = (raw ?? "").toLowerCase();
  if (lower === "apartment") return null;
  if (lower.includes("single")) return "house";
  if (lower.includes("townhouse") || lower.includes("townhome")) return "townhome";
  if (lower.includes("multi")) return "duplex";
  if (lower.includes("condo")) return "condo";
  return "other";
}

function toIsoDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const m = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function fetchJson<T>(url: string, apiKey: string): Promise<T> {
  const res = await fetch(url, {
    headers: {
      "X-Api-Key": apiKey,
      Accept: "application/json",
    },
  });
  const body = await res.json();
  if (!res.ok) {
    const detail =
      typeof body === "object" && body !== null && "message" in body
        ? String((body as { message: unknown }).message)
        : JSON.stringify(body);
    throw new Error(`RentCast HTTP ${res.status}: ${detail}`);
  }
  return body as T;
}

async function main(): Promise<void> {
  const apiKey = loadApiKey();
  let apiCallsUsed = 0;

  const listingsByKey = new Map<string, HistoricalListing>();
  const marketStats: MonthlyMarketStat[] = [];

  for (const zip of TARGET_ZIPS) {
    const side: "west" | "east" = zip === "49504" ? "west" : "east";

    // 1. Pull inactive (historical) rental listings for this ZIP (up to 2 pages of 500)
    for (let page = 0; page < MAX_PAGES_PER_ZIP; page++) {
      const offset = page * 500;
      const listingsUrl = `https://api.rentcast.io/v1/listings/rental/long-term?zipCode=${zip}&status=Inactive&limit=500&offset=${offset}`;
      console.log(`Fetching inactive rentals for ${zip} (offset ${offset})...`);
      const rawListings = await fetchJson<RentCastListing[]>(listingsUrl, apiKey);
      apiCallsUsed++;
      console.log(`  -> Received ${rawListings.length} inactive listings for ${zip} (offset ${offset})`);

      for (const item of rawListings) {
        const propType = mapPropertyType(item.propertyType);
        if (!propType) continue; // skip Apartment complexes
        if (!item.price || item.price <= 0) continue;

        const candidates: Array<{
          listedDate: string;
          removedDate: string | null;
          price: number;
          daysOnMarket: number | null;
        }> = [];

        const topListed = toIsoDate(item.listedDate);
        if (topListed) {
          candidates.push({
            listedDate: topListed,
            removedDate: toIsoDate(item.removedDate),
            price: item.price,
            daysOnMarket:
              typeof item.daysOnMarket === "number" && item.daysOnMarket >= 0
                ? Math.round(item.daysOnMarket)
                : null,
          });
        }

        if (item.history && typeof item.history === "object") {
          for (const h of Object.values(item.history)) {
            const hl = toIsoDate(h.listedDate);
            if (hl && hl !== topListed && h.price && h.price > 0) {
              candidates.push({
                listedDate: hl,
                removedDate: toIsoDate(h.removedDate),
                price: h.price,
                daysOnMarket:
                  typeof h.daysOnMarket === "number" && h.daysOnMarket >= 0
                    ? Math.round(h.daysOnMarket)
                    : null,
              });
            }
          }
        }

        for (const c of candidates) {
          const listedMonth = c.listedDate.slice(0, 7);
          if (!TARGET_MONTHS.has(listedMonth)) continue;

          const address = item.formattedAddress ?? item.addressLine1 ?? "";
          if (!address) continue;
          const streetLine = item.addressLine1 ?? address.split(",")[0].trim();
          const dedupeKey = `${slugify(streetLine)}-${listedMonth}`;
          if (listingsByKey.has(dedupeKey)) continue;

          listingsByKey.set(dedupeKey, {
            id: dedupeKey,
            address,
            streetLine,
            zipCode: item.zipCode ?? zip,
            side,
            propertyType: propType,
            beds: typeof item.bedrooms === "number" ? item.bedrooms : null,
            baths: typeof item.bathrooms === "number" ? item.bathrooms : null,
            sqft:
              typeof item.squareFootage === "number" && item.squareFootage > 0
                ? Math.round(item.squareFootage)
                : null,
            price: Math.round(c.price),
            listedDate: c.listedDate,
            removedDate: c.removedDate,
            listedYear: Number(listedMonth.slice(0, 4)),
            listedMonth,
            daysOnMarket: c.daysOnMarket,
            latitude: typeof item.latitude === "number" ? item.latitude : null,
            longitude: typeof item.longitude === "number" ? item.longitude : null,
          });
        }
      }

      if (rawListings.length < 500) break;
    }

    // 2. Pull 36 months of rental market trends (covers 2024–2026)
    const marketUrl = `https://api.rentcast.io/v1/markets?zipCode=${zip}&dataType=Rental&historyRange=36`;
    console.log(`Fetching 36-month market history for ${zip}...`);
    const marketRes = await fetchJson<RentCastMarketResponse>(marketUrl, apiKey);
    apiCallsUsed++;

    const historyObj = marketRes.rentalData?.history ?? {};
    for (const [monthKey, stat] of Object.entries(historyObj)) {
      if (!TARGET_MONTHS.has(monthKey)) continue;
      marketStats.push({
        month: monthKey,
        zipCode: zip,
        averageRent: stat.averageRent ?? null,
        medianRent: stat.medianRent ?? null,
        minRent: stat.minRent ?? null,
        maxRent: stat.maxRent ?? null,
        totalListings: stat.totalListings ?? null,
        newListings: stat.newListings ?? null,
        averageDaysOnMarket: stat.averageDaysOnMarket ?? null,
      });
    }
  }

  const listings = Array.from(listingsByKey.values()).sort(
    (a, b) => b.listedDate.localeCompare(a.listedDate) || a.price - b.price
  );
  marketStats.sort(
    (a, b) => b.month.localeCompare(a.month) || a.zipCode.localeCompare(b.zipCode)
  );

  const matchedYears = Array.from(
    new Set([
      ...listings.map((l) => l.listedYear),
      ...marketStats.map((s) => Number(s.month.slice(0, 4))),
    ])
  ).sort((a, b) => b - a);
  const targetYears =
    matchedYears.length > 0 ? matchedYears : [2026, 2025];

  const payload = HistoricalDataFileSchema.parse({
    generatedAt: new Date().toISOString(),
    source: "rentcast",
    targetYears,
    zipCodes: [...TARGET_ZIPS],
    apiCallsUsed,
    listings,
    marketStats,
  });

  await writeJsonFile(DATA_PATHS.historical, payload);
  const byYear: Record<number, number> = {};
  for (const l of listings) byYear[l.listedYear] = (byYear[l.listedYear] ?? 0) + 1;
  console.log(
    `Saved ${listings.length} historical Jan–Jul listings (${JSON.stringify(byYear)}) and ${marketStats.length} monthly stats to data/historical.json (${apiCallsUsed} RentCast API calls used).`
  );
}

main().catch((err) => {
  console.error("Historical fetch failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
