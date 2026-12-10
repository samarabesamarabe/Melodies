import { sql } from "@/lib/db";
import { requireMember, isAdminKey, json } from "@/lib/auth";
import { profileOut } from "@/lib/profile";

// Tous les membres acceptés, pour la recherche d'amis.
export async function GET() {
  const { user, error } = await requireMember();
  if (error) return error;
  const rows = await sql`
    select u.pseudo, u.pseudo_key, u.bio, u.avatar is not null as has_av, u.avatar_v, u.approved,
      exists (select 1 from follows f where f.follower_id = ${user.id} and f.followee_id = u.id) as following,
      exists (select 1 from follows f where f.follower_id = u.id and f.followee_id = ${user.id}) as follows_me
    from users u
    where u.id <> ${user.id}
    order by lower(u.pseudo)`;
  return json({
    members: rows
      .filter((u) => u.approved || isAdminKey(u.pseudo_key))
      .map((u) => ({ ...profileOut({ ...u, avatar: u.has_av, top4: [] }), following: u.following, followsMe: u.follows_me })),
  });
}
