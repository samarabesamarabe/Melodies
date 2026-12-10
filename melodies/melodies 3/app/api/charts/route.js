import { requireMember, json, fail } from "@/lib/auth";
import { charts } from "@/lib/deezer";

export async function GET() {
  const { error } = await requireMember();
  if (error) return error;
  try {
    return json(await charts());
  } catch {
    return fail("Classements indisponibles.", 502);
  }
}
