import { Image, type ImageRef } from "expo-image";

// Metro needs literal require paths so every bundled illustration is discoverable.
const illustrationsByFilename: Record<string, number> = {
  "Beard Trim & Shaping": require("../../assets/images/Beard Trim & Shaping.png"),
  Caretaking: require("../../assets/images/Caretaking.png"),
  "Classic Manicure": require("../../assets/images/Classic Manicure.png"),
  "Classic Pedicure": require("../../assets/images/Classic Pedicure.png"),
  Cleaning: require("../../assets/images/Cleaning.png"),
  Companionship: require("../../assets/images/Companionship.png"),
  "De-Tan & Glow Packs": require("../../assets/images/De-Tan & Glow Packs.png"),
  "Event-Party Makeup & Draping": require("../../assets/images/Event-Party Makeup & Draping.png"),
  "Eyebrow Threading & Waxing": require("../../assets/images/Eyebrow Threading & Waxing.png"),
  "Facials & Skin Cleanup": require("../../assets/images/Facials & Skin Cleanup.png"),
  "Gel Polish & Nail Extensions": require("../../assets/images/Gel Polish & Nail Extensions.png"),
  "Gentle Assisted Senior Grooming": require("../../assets/images/Gentle Assisted Senior Grooming.png"),
  "Grooming Combos": require("../../assets/images/Grooming Combos.png"),
  Grooming: require("../../assets/images/Grooming.png"),
  "Hair Spa": require("../../assets/images/Hair Spa.png"),
  "Hair Wash-Blow-Dry & Styling": require("../../assets/images/Hair Wash-Blow-Dry & Styling.png"),
  "Haircut & Styling": require("../../assets/images/Haircut & Styling.png"),
  "Head-Neck-Shoulder Massage": require("../../assets/images/Head-Neck-Shoulder Massage.png"),
  "Hot-Towel Shave": require("../../assets/images/Hot-Towel Shave.png"),
  "Men's Hand & Foot Detailing": require("../../assets/images/Men's Hand & Foot Detailing.png"),
  Nursing: require("../../assets/images/Nursing.png"),
  Physiotherapy: require("../../assets/images/Physiotherapy.png"),
  "Spa Manicure": require("../../assets/images/Spa Manicure.png"),
  "Spa Pedicure": require("../../assets/images/Spa Pedicure.png"),
};

const normalizeName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const illustrationsByNormalizedName = Object.fromEntries(
  Object.entries(illustrationsByFilename).map(([filename, source]) => [normalizeName(filename), source]),
) as Record<string, number>;

export function getServiceIllustration(serviceName: string): number | undefined {
  return illustrationsByFilename[serviceName] ?? illustrationsByNormalizedName[normalizeName(serviceName)];
}

const decodedIllustrations = new Map<number, ImageRef>();
const pendingDecodes = new Map<number, Promise<ImageRef>>();

export function getDecodedServiceIllustration(source: number): ImageRef | undefined {
  return decodedIllustrations.get(source);
}

export function decodeServiceIllustration(source: number): Promise<ImageRef> {
  const decoded = decodedIllustrations.get(source);
  if (decoded) return Promise.resolve(decoded);
  const pending = pendingDecodes.get(source);
  if (pending) return pending;
  const request = Image.loadAsync(source, { maxWidth: 320, maxHeight: 320 })
    .then((image) => {
      decodedIllustrations.set(source, image);
      return image;
    })
    .finally(() => pendingDecodes.delete(source));
  pendingDecodes.set(source, request);
  return request;
}
