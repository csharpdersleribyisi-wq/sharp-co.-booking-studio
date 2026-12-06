import marco from "@/assets/barber-marco.jpg";
import elias from "@/assets/barber-elias.jpg";
import jonas from "@/assets/barber-jonas.jpg";

const photos: Record<string, string> = { marco, elias, jonas };

export function barberPhoto(slug: string): string | undefined {
  return photos[slug];
}
