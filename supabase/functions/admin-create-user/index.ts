import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return json({ error: "Требуется авторизация." }, 401);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const adminClient = createClient(url, serviceKey, { auth: { persistSession: false } });
  const token = authHeader.slice("Bearer ".length);
  const { data: userData, error: userError } = await adminClient.auth.getUser(token);
  if (userError || !userData.user) return json({ error: "Сессия недействительна." }, 401);

  const { data: profile } = await adminClient.from("profiles").select("role").eq("id", userData.user.id).single();
  if (profile?.role !== "admin") return json({ error: "Только администратор может создавать аккаунты." }, 403);

  let body: { username?: string; password?: string };
  try { body = await req.json(); } catch { return json({ error: "Некорректный запрос." }, 400); }
  const username = (body.username || "").trim();
  const password = body.password || "";
  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) return json({ error: "Недопустимое имя пользователя." }, 400);
  if (password.length < 10) return json({ error: "Пароль должен содержать минимум 10 символов." }, 400);

  const email = username.toLowerCase() + "@a7movie.local";
  const { data, error } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username },
  });
  if (error) return json({ error: error.message.includes("already been registered") ? "Такое имя уже существует." : "Не удалось создать аккаунт." }, 400);
  return json({ success: true, username: data.user.user_metadata.username });
});
