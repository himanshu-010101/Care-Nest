import { SERVICE_CATALOG } from "@/lib/serviceCatalog";
import type { useSupabase } from "@/hooks/useSupabase";

export type OfferedService = { service_id: number; name: string; hourly_rate: number; rating_avg: number; rating_count: number };

export async function loadOfferedServices(supabase: ReturnType<typeof useSupabase>, caretakerId: string): Promise<OfferedService[]> {
  const { data, error } = await supabase.from("caretaker_services")
    .select("service_id, hourly_rate").eq("caretaker_id", caretakerId);
  if (error) throw error;
  if (!data?.length) return [];
  const serviceIds = data.map((row) => row.service_id);
  const { data: ratedNames, error: ratingsError } = await supabase.from("services").select("id, name, rating_avg, rating_count").in("id", serviceIds);
  const { data: fallbackNames, error: fallbackError } = ratingsError
    ? await supabase.from("services").select("id, name").in("id", serviceIds)
    : { data: null, error: null };
  if (fallbackError) throw fallbackError;
  const names = ratedNames || fallbackNames;
  return data.map((row) => {
    const name = names?.find((service) => service.id === row.service_id)?.name || "";
    return {
    service_id: Number(row.service_id),
    name,
    hourly_rate: Number(row.hourly_rate || SERVICE_CATALOG.find((item) => item.name === name)?.baseHourlyRate || 0),
    rating_avg: Number(ratedNames?.find((service) => service.id === row.service_id)?.rating_avg || 0),
    rating_count: Number(ratedNames?.find((service) => service.id === row.service_id)?.rating_count || 0),
  }; }).filter((row) => row.name && row.hourly_rate > 0);
}

export function selectedHourlyRate(services: OfferedService[], names: string[]): number {
  return names.reduce((sum, name) => sum + (services.find((item) => item.name === name)?.hourly_rate || 0), 0);
}
