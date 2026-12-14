export type ServiceCategoryId = "care" | "nails" | "salon" | "mens" | "wellness";

export type CatalogService = {
  name: string;
  categoryId: ServiceCategoryId;
  icon: string;
  baseHourlyRate: number;
  estimatedMinutes: number;
  tags: string[];
  addOns?: string[];
  description: string;
};

export const SERVICE_CATEGORIES: { id: ServiceCategoryId; name: string; shortName: string; icon: string; tags: string[] }[] = [
  { id: "care", name: "Care Services", shortName: "Care", icon: "heart", tags: ["care", "elder", "elderly"] },
  { id: "nails", name: "Nail Care & Hand/Foot Grooming", shortName: "Nail Care", icon: "hand-paper", tags: ["nail", "hand", "foot"] },
  { id: "salon", name: "Women's Salon & Beauty at Home", shortName: "Women's Salon", icon: "spa", tags: ["salon", "beauty", "women"] },
  { id: "mens", name: "Men's Grooming & Barber", shortName: "Men's Grooming", icon: "cut", tags: ["men", "grooming", "barber"] },
  { id: "wellness", name: "Relaxation & Assisted Care", shortName: "Wellness", icon: "leaf", tags: ["relaxation", "wellness"] },
];

const SERVICE_ICON_BY_NAME: Record<string, string> = {
  Caretaking: "heart", Grooming: "hand-holding-heart", Cleaning: "broom",
  Physiotherapy: "walking", Nursing: "briefcase-medical", Companionship: "user-friends",
  "Classic Manicure": "hand-paper", "Spa Manicure": "spa",
  "Classic Pedicure": "shoe-prints", "Spa Pedicure": "bath",
  "Gel Polish & Nail Extensions": "paint-brush", "Men's Hand & Foot Detailing": "hands",
  "Eyebrow Threading & Waxing": "eye", "Facials & Skin Cleanup": "smile",
  "De-Tan & Glow Packs": "sun", "Hair Wash/Blow-Dry & Styling": "wind",
  "Hair Spa": "tint", "Event/Party Makeup & Draping": "palette",
  "Haircut & Styling": "cut", "Beard Trim & Shaping": "user-tie",
  "Hot-Towel Shave": "shower", "Grooming Combos": "layer-group",
  "Head/Neck/Shoulder Massage": "leaf", "Gentle Assisted Senior Grooming": "hands-helping",
};

export const SERVICE_CATALOG: CatalogService[] = ([
  { name: "Caretaking", categoryId: "care", icon: "heart", baseHourlyRate: 350, estimatedMinutes: 60, tags: ["elderly care", "daily living", "assistance"], description: "Daily care and companionship" },
  { name: "Grooming", categoryId: "care", icon: "sparkles", baseHourlyRate: 350, estimatedMinutes: 60, tags: ["personal care", "assisted grooming"], description: "Personal grooming assistance" },
  { name: "Cleaning", categoryId: "care", icon: "home", baseHourlyRate: 300, estimatedMinutes: 60, tags: ["household", "home support"], description: "Household cleaning support" },
  { name: "Physiotherapy", categoryId: "care", icon: "accessibility", baseHourlyRate: 500, estimatedMinutes: 60, tags: ["mobility", "exercise"], description: "Mobility and physiotherapy support" },
  { name: "Nursing", categoryId: "care", icon: "medkit", baseHourlyRate: 550, estimatedMinutes: 60, tags: ["health", "medical", "elderly care"], description: "Nursing and health support" },
  { name: "Companionship", categoryId: "care", icon: "people", baseHourlyRate: 300, estimatedMinutes: 60, tags: ["companion", "conversation", "elderly care"], description: "Company and social support at home" },
  { name: "Classic Manicure", categoryId: "nails", icon: "hand-left", baseHourlyRate: 400, estimatedMinutes: 45, tags: ["manicure", "nail", "hand"], addOns: ["Polish removal", "Nail art"], description: "Nail shaping, cuticle care and polish" },
  { name: "Spa Manicure", categoryId: "nails", icon: "hand-left", baseHourlyRate: 550, estimatedMinutes: 60, tags: ["manicure", "spa", "hand"], addOns: ["Paraffin treatment", "Nail art"], description: "Manicure with exfoliation and hand massage" },
  { name: "Classic Pedicure", categoryId: "nails", icon: "footsteps", baseHourlyRate: 450, estimatedMinutes: 50, tags: ["pedicure", "nail", "foot"], addOns: ["Polish removal", "Callus care"], description: "Foot soak, nail shaping and polish" },
  { name: "Spa Pedicure", categoryId: "nails", icon: "footsteps", baseHourlyRate: 650, estimatedMinutes: 70, tags: ["pedicure", "spa", "foot"], addOns: ["Callus care", "Paraffin treatment"], description: "Pedicure with exfoliation and foot massage" },
  { name: "Gel Polish & Nail Extensions", categoryId: "nails", icon: "color-palette", baseHourlyRate: 800, estimatedMinutes: 90, tags: ["gel", "polish", "extensions", "nail"], addOns: ["Extension removal", "Nail art"], description: "Long wear polish or nail extensions" },
  { name: "Men's Hand & Foot Detailing", categoryId: "nails", icon: "hand-left", baseHourlyRate: 500, estimatedMinutes: 60, tags: ["men", "grooming", "manicure", "pedicure"], addOns: ["Callus care"], description: "Hand and foot grooming for men" },
  { name: "Eyebrow Threading & Waxing", categoryId: "salon", icon: "eye", baseHourlyRate: 350, estimatedMinutes: 30, tags: ["threading", "waxing", "brows"], addOns: ["Upper lip threading", "Full face waxing"], description: "Brow shaping and facial hair removal" },
  { name: "Facials & Skin Cleanup", categoryId: "salon", icon: "happy", baseHourlyRate: 700, estimatedMinutes: 60, tags: ["facial", "skin", "cleanup"], addOns: ["Face mask", "Steam"], description: "Facial cleansing and skin care" },
  { name: "De-Tan & Glow Packs", categoryId: "salon", icon: "sunny", baseHourlyRate: 600, estimatedMinutes: 45, tags: ["detan", "glow", "skin"], addOns: ["Neck treatment"], description: "Skin brightening and de-tan care" },
  { name: "Hair Wash/Blow-Dry & Styling", categoryId: "salon", icon: "brush", baseHourlyRate: 650, estimatedMinutes: 60, tags: ["hair", "blow dry", "styling"], addOns: ["Hair serum", "Heat styling"], description: "Hair wash, blow dry and styling" },
  { name: "Hair Spa", categoryId: "salon", icon: "water", baseHourlyRate: 800, estimatedMinutes: 75, tags: ["hair", "spa", "scalp"], addOns: ["Scalp massage"], description: "Conditioning hair and scalp treatment" },
  { name: "Event/Party Makeup & Draping", categoryId: "salon", icon: "color-palette", baseHourlyRate: 1200, estimatedMinutes: 120, tags: ["makeup", "event", "party", "draping"], addOns: ["Lashes", "Hair styling"], description: "Occasion makeup and outfit draping" },
  { name: "Haircut & Styling", categoryId: "mens", icon: "cut", baseHourlyRate: 450, estimatedMinutes: 45, tags: ["haircut", "barber", "hair"], addOns: ["Hair wash"], description: "Men's haircut and styling" },
  { name: "Beard Trim & Shaping", categoryId: "mens", icon: "cut", baseHourlyRate: 350, estimatedMinutes: 30, tags: ["beard", "trim", "barber"], addOns: ["Beard oil"], description: "Beard trimming and shaping" },
  { name: "Hot-Towel Shave", categoryId: "mens", icon: "water", baseHourlyRate: 400, estimatedMinutes: 40, tags: ["shave", "barber", "hot towel"], addOns: ["Aftershave treatment"], description: "Traditional hot towel shave" },
  { name: "Grooming Combos", categoryId: "mens", icon: "cut", baseHourlyRate: 650, estimatedMinutes: 75, tags: ["haircut", "beard", "shave", "grooming"], addOns: ["Hair wash", "Face cleanup"], description: "Combined haircut, beard and shave services" },
  { name: "Head/Neck/Shoulder Massage", categoryId: "wellness", icon: "leaf", baseHourlyRate: 600, estimatedMinutes: 45, tags: ["massage", "relaxation", "head", "neck", "shoulder"], addOns: ["Aromatherapy"], description: "Focused relaxation massage" },
  { name: "Gentle Assisted Senior Grooming", categoryId: "wellness", icon: "heart", baseHourlyRate: 500, estimatedMinutes: 60, tags: ["senior", "elderly", "assisted", "grooming"], addOns: ["Hair wash", "Nail care"], description: "Gentle grooming with mobility support" },
] as CatalogService[]).map((service) => ({ ...service, icon: SERVICE_ICON_BY_NAME[service.name] ?? service.icon }));

export const getCatalogService = (name: string) => SERVICE_CATALOG.find((service) => service.name === name);
export const getServiceCategory = (id: ServiceCategoryId) => SERVICE_CATEGORIES.find((category) => category.id === id)!;

export function normalizeServiceCategoryId(categoryId: string): string {
  const key = categoryId.trim().toLowerCase().replace(/[^a-z]/g, "");
  if (["men", "mens", "male", "barber"].includes(key)) return "mens";
  if (["women", "womens", "salon", "beauty"].includes(key)) return "salon";
  if (["nail", "nails", "nailcare"].includes(key)) return "nails";
  if (["care", "careservices"].includes(key)) return "care";
  if (["wellness", "relaxation"].includes(key)) return "wellness";
  return categoryId;
}

export function getServicesForShelfTab<T extends { name: string; categoryId: string }>(services: T[], tab: string): T[] {
  if (tab === "all") return services;
  return services.filter((service) => {
    const categoryId = normalizeServiceCategoryId(service.categoryId);
    if (tab === "mens") return categoryId === "mens" || Boolean(getCatalogService(service.name)?.tags.includes("men"));
    if (tab === "care-others") return ["care", "nails", "wellness"].includes(categoryId);
    return categoryId === tab;
  });
}

export function matchesProviderSearch(provider: { name: string; bio?: string | null; skills?: string[]; services: string[] }, query: string, categoryId?: ServiceCategoryId) {
  const offered = provider.services.map(getCatalogService).filter((service): service is CatalogService => Boolean(service));
  if (categoryId && !offered.some((service) => service.categoryId === categoryId)) return false;
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return true;
  const terms = [provider.name, provider.bio, ...(provider.skills || []), ...provider.services];
  for (const service of offered) {
    const category = getServiceCategory(service.categoryId);
    terms.push(service.description, ...service.tags, category.name, category.shortName, ...category.tags);
  }
  return terms.some((term) => term?.toLocaleLowerCase().includes(needle));
}
