import { queryOptions } from "@tanstack/react-query";
import { getShopData } from "./booking.functions";

export const shopQueryOptions = queryOptions({
  queryKey: ["shop"],
  queryFn: () => getShopData(),
  staleTime: 5 * 60 * 1000,
});

export type ShopData = Awaited<ReturnType<typeof getShopData>>;
export type Service = ShopData["services"][number];
export type Barber = ShopData["barbers"][number];
export type OpeningHour = ShopData["hours"][number];
