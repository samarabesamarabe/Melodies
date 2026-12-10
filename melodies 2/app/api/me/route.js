import { currentUser, json } from "@/lib/auth";

export async function GET() {
  const u = await currentUser();
  return json({
    user: u ? { pseudo: u.pseudo, key: u.key, approved: u.approved, admin: u.admin } : null,
    contact: process.env.CONTACT_EMAIL || "",
  });
}
