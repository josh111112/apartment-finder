import { z } from "zod";

export const HistoricalListingSchema = z.object({
  id: z.string().min(1),
  address: z.string().min(1),
  streetLine: z.string().min(1),
  zipCode: z.string().min(5),
  side: z.enum(["west", "east"]),
  propertyType: z.enum(["duplex", "townhome", "house", "flat", "condo", "other"]),
  beds: z.number().min(0).nullable(),
  baths: z.number().min(0).nullable(),
  sqft: z.number().positive().nullable(),
  price: z.number().positive(),
  listedDate: z.string(), // YYYY-MM-DD
  removedDate: z.string().nullable(), // YYYY-MM-DD
  listedYear: z.number().int(),
  listedMonth: z.string().regex(/^\d{4}-\d{2}$/),
  daysOnMarket: z.number().int().nonnegative().nullable(),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
});

export const MonthlyMarketStatSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  zipCode: z.string().min(5),
  averageRent: z.number().nullable(),
  medianRent: z.number().nullable(),
  minRent: z.number().nullable(),
  maxRent: z.number().nullable(),
  totalListings: z.number().int().nonnegative().nullable(),
  newListings: z.number().int().nonnegative().nullable(),
  averageDaysOnMarket: z.number().nullable(),
});

export const HistoricalDataFileSchema = z.object({
  generatedAt: z.string().datetime(),
  source: z.literal("rentcast"),
  targetYears: z.array(z.number().int()).min(1),
  zipCodes: z.array(z.string()),
  apiCallsUsed: z.number().int().nonnegative().default(0),
  listings: z.array(HistoricalListingSchema),
  marketStats: z.array(MonthlyMarketStatSchema),
});

export type HistoricalListing = z.infer<typeof HistoricalListingSchema>;
export type MonthlyMarketStat = z.infer<typeof MonthlyMarketStatSchema>;
export type HistoricalDataFile = z.infer<typeof HistoricalDataFileSchema>;
