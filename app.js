/* A7 Movie Studio. Never put a Supabase service-role key in this file. */
const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";
const MIN_VIDEO_SECONDS = 60;
const configured = !SUPABASE_URL.startsWith("YOUR_") && !SUPABASE_ANON_KEY.startsWith("YOUR_");
const db = configured ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
const $ = (id) => document.getElementById(id);
let currentProfile = null;
let films = [];

function showMessage(id, message, error = false) {
  const node = $(id); node.textContent = message; node.classList.toggle("error", error);
}
function usernameEmail(username) {
  return username.trim().toLowerCase() + "@a7movie.local";
}
function setView(view) {
  ["films", "upload", "settings"].forEach(name => $(name + "-view").classList.toggle("hidden", name !== view));
  document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.view === view));
  $("page-title").textContent = ({films:"Все фильмы",upload:"Добавить фильм",settings:"Настройки"})[view];
}
function showApp(profile) {
  currentProfile = profile;
  $("login-screen").classList.add("hidden");
  $("app-screen").classList.remove("hidden");
  $("current-user").textContent = profile.username;
  document.querySelectorAll(".admin-only").forEach(el => el.classList.toggle("hidden", profile.role !== "admin"));
  setView("films");
  loadFilms();
}
async function loadFilms() {
  const {data, error} = await db.from("films").select("*").order("release_date", {ascending:false, nullsFirst:false}).order("created_at", {ascending:false});
  if (error) { $("film-list").innerHTML = '<div class="empty-state">Не удалось загрузить каталог. Проверь настройки базы данных.</div>'; return; }
  films = data || [];
  $("film-count").textContent = films.length + (films.length === 1 ? " фильм" : " фильмов");
  const rows = await Promise.all(films.map(async film => {
    let posterUrl = "";
    if (film.poster_path) { const result = await db.storage.from("film-assets").createSignedUrl(film.poster_path, 3600); posterUrl = result.data?.signedUrl || ""; }
    return {film, posterUrl};
  }));
  if (!rows.length) { $("film-list").innerHTML = '<div class="empty-state"><span class="empty-icon">▧</span><b>Пока здесь тихо</b><p>Когда появятся фильмы, они будут собраны здесь.</p></div>'; return; }
  $("film-list").innerHTML = rows.map(({film,posterUrl}) => `<article class="film-row"><div class="film-identity">${posterUrl ? `<img class="film-thumb" src="${posterUrl}" alt="">` : '<div class="film-thumb"></div>'}<div class="film-name">${escapeHtml(film.title)}</div></div><div class="film-description">${escapeHtml(film.description || "Описание пока не добавлено.")}</div><div class="film-date">${film.release_date ? new Date(film.release_date+"T00:00:00").toLocaleDateString("ru-RU") : "—"}</div><button class="watch-button" data-watch="${film.id}">▶ Смотреть</button></article>`).join("");
  document.querySelectorAll("[data-watch]").forEach(button => button.addEventListener("click", () => playFilm(button.dataset.watch)));
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
async function playFilm(id) {
  const film = films.find(item => item.id === id); if (!film) return;
  const {data,error} = await db.storage.from("film-assets").createSignedUrl(film.video_path, 3600);
  if (error || !data?.signedUrl) return alert("Не удалось открыть видео. Проверь доступ к хранилищу.");
  $("movie-player").src = data.signedUrl; $("player-title").textContent = film.title; $("player-description").textContent = film.description || "";
  $("player-dialog").showModal(); $("movie-player").play().catch(()=>{});
}
function getVideoDuration(file) {
  return new Promise((resolve,reject) => {
    const video = document.createElement("video"); const url = URL.createObjectURL(file);
    video.preload = "metadata";
    video.onloadedmetadata = () => { const duration = video.duration; URL.revokeObjectURL(url); resolve(duration); };
    video.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Не удалось прочитать длительность видео.")); };
    video.src = url;
  });
}
async function uploadFilm(event) {
  event.preventDefault(); if (currentProfile?.role !== "admin") return;
  const video = $("film-video").files[0], poster = $("film-poster").files[0];
  if (!video) return showMessage("upload-message","Выбери видеофайл.",true);
  showMessage("upload-message","Проверяем длительность видео…");
  try {
    const duration = await getVideoDuration(video);
    if (!Number.isFinite(duration) || duration < MIN_VIDEO_SECONDS) return showMessage("upload-message","Отклонено: видео должно длиться не менее 60 секунд.",true);
    const safeName = video.name.toLowerCase().replace(/[^a-z0-9._-]+/g,"-");
    const id = crypto.randomUUID();
    const videoPath = `videos/${id}-${safeName}`;
    showMessage("upload-message","Загружаем видео…");
    const videoUpload = await db.storage.from("film-assets").upload(videoPath,video,{upsert:false,contentType:video.type || "application/octet-stream"});
    if (videoUpload.error) throw videoUpload.error;
    let posterPath = null;
    if (poster) {
      const ext = poster.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g,"") || "jpg";
      posterPath = `posters/${id}.${ext}`;
      const posterUpload = await db.storage.from("film-assets").upload(posterPath,poster,{upsert:false,contentType:poster.type});
      if (posterUpload.error) { await db.storage.from("film-assets").remove([videoPath]); throw posterUpload.error; }
    }
    const {error} = await db.from("films").insert({id,title:$("film-title").value.trim(),description:$("film-description").value.trim(),release_date:$("film-date").value || null,video_path:videoPath,poster_path:posterPath,duration_seconds:Math.round(duration),created_by:currentProfile.id});
    if (error) { await db.storage.from("film-assets").remove([videoPath,...(posterPath?[posterPath]:[])]); throw error; }
    $("upload-form").reset(); showMessage("upload-message","Фильм добавлен в библиотеку."); await loadFilms();
  } catch (error) { showMessage("upload-message",error.message || "Ошибка загрузки.",true); }
}
async function createUser(event) {
  event.preventDefault(); if (currentProfile?.role !== "admin") return;
  const username = $("new-username").value.trim(), password = $("new-password").value;
  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) return showMessage("user-message","Имя: 3–32 символа, латиница, цифры, точка, дефис или подчёркивание.",true);
  const {data:{session}} = await db.auth.getSession();
  const response = await fetch(SUPABASE_URL + "/functions/v1/admin-create-user",{method:"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json",apikey:SUPABASE_ANON_KEY},body:JSON.stringify({username,password})});
  const result = await response.json().catch(()=>({}));
  if (!response.ok) return showMessage("user-message",result.error || "Не удалось создать аккаунт.",true);
  $("user-form").reset(); showMessage("user-message","Аккаунт "+username+" создан.");
}
async function restoreSession() {
  if (!configured) { showMessage("login-message","Сначала добавь URL и anon key проекта Supabase в app.js.",true); return; }
  const {data:{session}} = await db.auth.getSession();
  if (!session) return;
  const {data,error} = await db.from("profiles").select("id,username,role").eq("id",session.user.id).single();
  if (!error && data) showApp(data); else await db.auth.signOut();
}
$("login-form").addEventListener("submit",async event=>{
  event.preventDefault();
  if (!configured) return showMessage("login-message","Сначала настрой подключение Supabase в app.js.",true);
  const username=$("login-username").value.trim(),password=$("login-password").value;
  showMessage("login-message","Проверяем доступ…");
  const {data,error}=await db.auth.signInWithPassword({email:usernameEmail(username),password});
  if(error) return showMessage("login-message","Неверное имя пользователя или пароль.",true);
  const profile=await db.from("profiles").select("id,username,role").eq("id",data.user.id).single();
  if(profile.error){await db.auth.signOut();return showMessage("login-message","Для аккаунта не настроен профиль. Обратись к администратору.",true);}
  showApp(profile.data);
});
$("logout-button").addEventListener("click",async()=>{await db.auth.signOut();currentProfile=null;$("app-screen").classList.add("hidden");$("login-screen").classList.remove("hidden");$("login-form").reset();});
document.querySelectorAll(".nav-item").forEach(button=>button.addEventListener("click",()=>setView(button.dataset.view)));
$("upload-form").addEventListener("submit",uploadFilm);
$("user-form").addEventListener("submit",createUser);
$("close-player").addEventListener("click",()=>{$("movie-player").pause();$("movie-player").removeAttribute("src");$("player-dialog").close();});
$("player-dialog").addEventListener("click",event=>{if(event.target===$("player-dialog")){$("movie-player").pause();$("movie-player").removeAttribute("src");$("player-dialog").close();}});
$("save-display").addEventListener("click",()=>{document.body.dataset.density=$("density-select").value;document.body.classList.toggle("large-preview",$("large-preview").checked);localStorage.setItem("a7-display",JSON.stringify({density:$("density-select").value,large:$("large-preview").checked}));showMessage("settings-message","Настройки отображения сохранены на этом устройстве.");});
const displayPrefs=JSON.parse(localStorage.getItem("a7-display")||"{}");if(displayPrefs.density)$("density-select").value=displayPrefs.density;if(displayPrefs.large){$("large-preview").checked=true;document.body.classList.add("large-preview");}
restoreSession();
